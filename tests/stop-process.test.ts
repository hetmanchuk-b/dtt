import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stopProcess } from '../scripts/stop-process.mjs'

const children: ChildProcess[] = []
function start(code: string) {
  const child = spawn(process.execPath, ['-e', code], { stdio: 'ignore' })
  children.push(child)
  return child
}
afterEach(async () => {
  vi.restoreAllMocks()
  for (const child of children.splice(0)) {
    if (!child.pid || child.exitCode !== null || child.signalCode !== null)
      continue
    const exited = once(child, 'exit')
    child.kill('SIGKILL')
    await exited
  }
})

describe('owned integration-process cleanup', () => {
  it('does not wait for an exit already emitted after SIGKILL', async () => {
    const child = start('setInterval(() => {}, 1000)')
    await once(child, 'spawn')
    const exited = once(child, 'exit')
    child.kill('SIGKILL')
    await exited
    expect(child.exitCode).toBeNull()
    expect(child.signalCode).toBe('SIGKILL')
    const kill = vi.spyOn(child, 'kill')
    const timeout = vi.spyOn(globalThis, 'setTimeout')
    await stopProcess(child)
    expect(kill).not.toHaveBeenCalled()
    expect(timeout).not.toHaveBeenCalled()
  })

  it('stops a running process and clears its force-kill deadline', async () => {
    const child = start('setInterval(() => {}, 1000)')
    await once(child, 'spawn')
    const timeout = vi.spyOn(globalThis, 'setTimeout')
    const clear = vi.spyOn(globalThis, 'clearTimeout')
    const kill = vi.spyOn(child, 'kill')
    await stopProcess(child)
    expect(child.exitCode !== null || child.signalCode !== null).toBe(true)
    expect(kill).toHaveBeenCalledWith('SIGTERM')
    const timer = timeout.mock.results[0]!.value
    expect(clear).toHaveBeenCalledWith(timer)
    await stopProcess(child) // idempotent after either exit form
    expect(kill).toHaveBeenCalledTimes(1)
  })

  it('ignores a naturally exited or absent process', async () => {
    const child = start('process.exit(7)')
    await once(child, 'exit')
    expect(child.exitCode).toBe(7)
    const kill = vi.spyOn(child, 'kill')
    await stopProcess(child)
    await stopProcess(undefined)
    expect(kill).not.toHaveBeenCalled()
  })
})
