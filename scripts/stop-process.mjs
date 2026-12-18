import { once } from 'node:events'

/** Stop only the owned test process; a signal exit has no numeric exitCode.
 * @param {import('node:child_process').ChildProcess | undefined} child
 */
export async function stopProcess(child) {
  if (!child?.pid || child.exitCode !== null || child.signalCode !== null)
    return
  const exited = once(child, 'exit')
  child.kill('SIGTERM')
  const force = setTimeout(() => child.kill('SIGKILL'), 10000)
  try {
    await exited
  } finally {
    clearTimeout(force)
  }
}
