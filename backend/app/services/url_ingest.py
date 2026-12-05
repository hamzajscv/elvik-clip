"""Safe URL validation and download with SSRF protections.

Rules: http(s) only, no credentials, no localhost/private/loopback/link-local/
multicast/reserved targets (including IPv6 and cloud metadata), no redirects into
private space, bounded bytes and time, and a clear unsupported-platform message.
"""
from __future__ import annotations

import ipaddress
import socket
from pathlib import Path
from urllib.parse import urlparse, urlunparse

import httpx

from ..config import settings

UNSUPPORTED_HOSTS = (
    "youtube.com", "youtu.be", "vimeo.com", "tiktok.com", "instagram.com",
    "facebook.com", "twitter.com", "x.com", "dailymotion.com", "twitch.tv",
    "pinterest.com", "reddit.com", "linkedin.com",
)
ALLOWED_CONTENT_TYPES = (
    "video/", "audio/", "application/octet-stream", "binary/octet-stream",
    "application/mp4", "application/x-matroska",
)


class URLIngestError(ValueError):
    pass


def _host_matches(host: str, domain: str) -> bool:
    host = host.lower().rstrip(".")
    return host == domain or host.endswith("." + domain)


def _check_ip(ip_text: str) -> None:
    try:
        ip = ipaddress.ip_address(ip_text.strip("[]"))
    except ValueError:
        raise URLIngestError("Could not resolve the URL host to a valid IP address")
    if (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
        or getattr(ip, "is_site_local", False)
    ):
        raise URLIngestError("URLs pointing to localhost, private, or reserved networks are not allowed")


def validate_url(raw_url: str) -> str:
    """Validate and normalize a user-supplied URL. Returns the safe URL."""
    if not isinstance(raw_url, str) or not raw_url.strip():
        raise URLIngestError("A video URL is required")
    url = raw_url.strip()
    if len(url) > 2048:
        raise URLIngestError("URL is too long")
    try:
        parsed = urlparse(url)
    except ValueError:
        raise URLIngestError("Malformed URL")
    if parsed.scheme.lower() not in ("http", "https"):
        raise URLIngestError("Only http:// and https:// video URLs are supported")
    if parsed.username or parsed.password:
        raise URLIngestError("URLs containing credentials are not allowed")
    host = (parsed.hostname or "").lower().rstrip(".")
    if not host:
        raise URLIngestError("URL has no host")
    if _host_matches(host, "localhost") or host in ("metadata.google.internal", "metadata"):
        raise URLIngestError("Local and cloud-metadata destinations are not allowed")
    port = parsed.port or (443 if parsed.scheme.lower() == "https" else 80)
    if port not in (80, 443, 8080, 8443):
        raise URLIngestError("Only standard web ports (80, 443, 8080, 8443) are allowed")
    for domain in UNSUPPORTED_HOSTS:
        if _host_matches(host, domain):
            raise URLIngestError(
                f"Direct downloading from {domain} is not supported. If you have permission, "
                "download the video and use Upload instead."
            )
    try:
        infos = socket.getaddrinfo(host, port, proto=socket.IPPROTO_TCP)
    except socket.gaierror:
        raise URLIngestError("Could not resolve the URL host (DNS failure)")
    if not infos:
        raise URLIngestError("Could not resolve the URL host")
    for info in infos:
        _check_ip(info[4][0])
    netloc = host if port in (80, 443) and port == (443 if parsed.scheme.lower() == "https" else 80) else f"{host}:{port}"
    return urlunparse((parsed.scheme.lower(), netloc, parsed.path, parsed.params, parsed.query, ""))


def download_to_file(url: str, destination: Path, max_bytes: int | None = None) -> dict:
    """Stream a validated URL to disk. Returns response metadata."""
    max_bytes = max_bytes or settings.max_download_mb * 1024 * 1024
    current = validate_url(url)
    last_info: dict = {}
    for hop in range(4):
        with httpx.stream(
            "GET", current, follow_redirects=False, timeout=httpx.Timeout(30.0, read=60.0),
            headers={"User-Agent": "ELVIK-CLP/1.0 (+video-clipping)"},
        ) as response:
            if response.status_code in (301, 302, 303, 307, 308):
                location = response.headers.get("location")
                if not location:
                    raise URLIngestError("Redirect without a target")
                nxt = httpx.URL(current).join(location)
                current = validate_url(str(nxt))
                continue
            if response.status_code != 200:
                raise URLIngestError(f"Source returned HTTP {response.status_code}")
            content_type = response.headers.get("content-type", "").split(";")[0].strip().lower()
            if content_type and not any(content_type.startswith(x) for x in ALLOWED_CONTENT_TYPES):
                raise URLIngestError(f"Unsupported content type '{content_type}'. Expected a direct video file.")
            declared = response.headers.get("content-length")
            if declared and declared.isdigit() and int(declared) > max_bytes:
                raise URLIngestError(
                    f"Remote file exceeds the {settings.max_download_mb} MB free-tier download limit"
                )
            destination.parent.mkdir(parents=True, exist_ok=True)
            written = 0
            with destination.open("wb") as f:
                for chunk in response.iter_bytes(chunk_size=65536):
                    written += len(chunk)
                    if written > max_bytes:
                        raise URLIngestError(
                            f"Remote file exceeds the {settings.max_download_mb} MB free-tier download limit"
                        )
                    f.write(chunk)
            if written == 0:
                raise URLIngestError("Remote file is empty")
            last_info = {"final_url": current, "content_type": content_type, "bytes": written}
            return last_info
    raise URLIngestError("Too many redirects")
