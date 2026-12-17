/** ofetch 1.x ignores its timeout option when an external signal is provided.
 * Own both the abort and deadline; bound even transports that ignore cancellation.
 */
export async function withSessionDeadline<T>(
  lifetime: AbortSignal,
  operation: (signal: AbortSignal) => Promise<T>,
  milliseconds = 8000,
): Promise<T> {
  const request = new AbortController()
  let cancel!: () => void
  const cancelled = new Promise<never>((_, reject) => {
    cancel = () => {
      request.abort()
      reject(new Error('Session request cancelled'))
    }
  })
  const timer = setTimeout(cancel, milliseconds)
  lifetime.addEventListener('abort', cancel, { once: true })
  if (lifetime.aborted) cancel()
  try {
    return await Promise.race([
      Promise.resolve().then(() => operation(request.signal)),
      cancelled,
    ])
  } finally {
    clearTimeout(timer)
    lifetime.removeEventListener('abort', cancel)
  }
}
