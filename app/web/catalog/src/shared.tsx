import { useEffect, useRef, useState } from 'react'
import type { MouseEvent, RefObject } from 'react'

const TIMEOUT_MS = 10_000

export type Follow = (event: MouseEvent<HTMLAnchorElement>, losesControl?: boolean) => void

// A new object for every request, so an older response can never pass for the current one.
// `visit` counts navigations: "Try again" repeats a request without one.
export type Request = { path: string; search: string; visit: number }

/** Runs a request that fails after 10 seconds. Returns the effect cleanup, which drops the answer. */
export function load<T>(run: (signal: AbortSignal) => Promise<T>, done: (value: T | null) => void) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  let stale = false
  run(controller.signal)
    .catch(() => null)
    .then((value) => {
      clearTimeout(timer)
      if (!stale) done(controller.signal.aborted ? null : value)
    })
  return () => {
    stale = true
    clearTimeout(timer)
    controller.abort()
  }
}

/** Names the page, and focuses its heading after a load if the control in use has disappeared. */
export function useHeading(title: string, loading: boolean, focusRef: RefObject<boolean>) {
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    document.title = `${title}, Gatefold`
  }, [title])

  useEffect(() => {
    if (loading || !focusRef.current) return
    focusRef.current = false
    // Only focus that was lost with its control: the visitor may have moved on during the load.
    if (document.activeElement === document.body) heading.current?.focus()
  }, [loading, focusRef])

  return heading
}

export function Wordmark({ follow }: { follow: Follow }) {
  return (
    <a className="wordmark" href="/products" onClick={(event) => follow(event, false)}>
      Gatefold
    </a>
  )
}

export function Picture({ src, alt }: { src: string; alt: string }) {
  const [broken, setBroken] = useState(false)
  return broken ? (
    <span className="picture">No picture</span>
  ) : (
    <img className="picture" src={src} alt={alt} onError={() => setBroken(true)} />
  )
}
