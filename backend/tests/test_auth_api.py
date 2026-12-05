"""Real authentication API tests."""
from __future__ import annotations

import uuid


def test_register_login_me_logout(client):
    email = f"auth-{uuid.uuid4().hex[:10]}@example.com"
    r = client.post("/api/auth/register", json={
        "email": email, "password": "correct-horse-42", "name": "Ada",
    })
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["user"]["email"] == email
    assert body["token_type"] == "bearer"
    assert body["access_token"]

    # duplicate registration
    assert client.post("/api/auth/register", json={
        "email": email, "password": "correct-horse-42",
    }).status_code == 409

    # bad password / bad email shape
    assert client.post("/api/auth/login", json={
        "email": email, "password": "wrong-password",
    }).status_code == 401
    assert client.post("/api/auth/register", json={
        "email": "not-an-email", "password": "short",
    }).status_code == 422

    token = body["access_token"]
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 200
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": "Bearer garbage"}).status_code == 401

    good = client.post("/api/auth/login", json={"email": email, "password": "correct-horse-42"})
    assert good.status_code == 200
    assert good.json()["user"]["name"] == "Ada"
    assert client.post("/api/auth/logout", headers={
        "Authorization": f"Bearer {good.json()['access_token']}"
    }).status_code == 200


def test_password_hashes_are_salted_and_not_plaintext():
    from app.security import hash_password, verify_password

    a = hash_password("same-password")
    b = hash_password("same-password")
    assert a != b
    assert "same-password" not in a
    assert verify_password("same-password", a)
    assert not verify_password("different", a)
    assert not verify_password("same-password", "garbage")
