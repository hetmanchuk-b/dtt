// One deployable process: bound password hashing concurrency and anonymous attempts.
let windowStart = 0
let attempts = 0
let active = 0

export function acquireLoginSlot(now = Date.now()) {
  if (now - windowStart >= 60000) {
    windowStart = now
    attempts = 0
  }
  if (attempts >= 20 || active >= 2) return null
  attempts++
  active++
  let released = false
  return () => {
    if (released) return
    released = true
    active--
  }
}
