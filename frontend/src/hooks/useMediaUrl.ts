import { useEffect, useState } from 'react'
import { fetchMediaBlob } from '../lib/api'

/** Turns an authenticated API path into a revocable object URL for <video>. */
export function useMediaUrl(path: string | null | undefined) {
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(Boolean(path))

  useEffect(() => {
    if (!path) {
      setUrl(null)
      setError(null)
      setLoading(false)
      return
    }
    let active = true
    let objectUrl: string | null = null
    setLoading(true)
    setError(null)
    fetchMediaBlob(path)
      .then((blob) => {
        if (!active) return
        objectUrl = URL.createObjectURL(blob)
        setUrl(objectUrl)
      })
      .catch((cause: unknown) => {
        if (!active) return
        setError(cause instanceof Error ? cause.message : 'Could not load media.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [path])

  return { url, error, loading }
}
