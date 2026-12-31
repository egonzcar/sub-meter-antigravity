import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { createInterface } from 'node:readline'

import { getHomeDir } from '../core/config.mjs'
import { normalizeBucket, sortBuckets } from '../core/quota.mjs'

export const configKeys = ['cells', 'metric', 'showTimeMark', 'color']

export function getConfigPath () {
  const home = process.env.CODEX_HOME || path.join(getHomeDir(), '.codex')
  return process.env.SUB_METER_CONFIG || path.join(home, 'sub-meter.json')
}

export function normalizeRateLimits (result, nowMs = Date.now()) {
  const limits = new Map(Object.entries(result?.rateLimitsByLimitId || {}))
  const primary = result?.rateLimits
  const id = primary?.limitId || 'codex'
  if (primary && !limits.has(id)) limits.set(id, primary)

  const groups = []
  for (const [key, limit] of limits) {
    const name = limit?.limitName || (key === 'codex' ? 'Codex' : key)
    if (typeof name !== 'string') continue
    const buckets = []
    for (const slot of ['primary', 'secondary']) {
      const window = limit?.[slot]
      if (!Number.isFinite(window?.usedPercent)) continue
      const mins = window.windowDurationMins
      const seconds = Number.isSafeInteger(mins) && mins > 0 ? mins * 60 : undefined
      const reset = new Date(Number.isFinite(window.resetsAt) ? window.resetsAt * 1000 : NaN)
      buckets.push(normalizeBucket(`${key}-${slot}`, {
        groupName: name,
        window: mins === 300 ? '5h' : mins === 10080 ? 'weekly' : seconds ? `${mins}m` : slot,
        windowSeconds: seconds,
        percentUsed: window.usedPercent,
        resetTime: Number.isFinite(reset.getTime()) ? reset.toISOString() : undefined
      }, nowMs))
    }
    if (buckets.length) groups.push({ name, description: '', buckets: sortBuckets(buckets) })
  }
  return groups
}

function codexCommand () {
  // npm's Windows .cmd shim needs a shell; run its JS entrypoint directly instead.
  if (process.platform === 'win32') {
    for (const dir of (process.env.PATH || '').split(path.delimiter)) {
      if (!path.isAbsolute(dir)) continue
      const exe = path.join(dir, 'codex.exe')
      if (existsSync(exe)) return [exe]
      const js = path.join(dir, 'node_modules', '@openai', 'codex', 'bin', 'codex.js')
      if (existsSync(js)) return [process.execPath, js]
    }
  }
  return ['codex']
}

function requestRateLimits () {
  return new Promise((resolve, reject) => {
    const [command, ...args] = codexCommand()
    const child = spawn(command, [...args, 'app-server', '--listen', 'stdio://'], {
      stdio: ['pipe', 'pipe', 'ignore'],
      windowsHide: true
    })
    const lines = createInterface({ input: child.stdout })
    const timer = setTimeout(() => {
      reject(new Error('Codex quota request timed out.'))
      child.stdin.end()
      child.kill()
    }, 15000)
    const send = message => child.stdin.write(`${JSON.stringify(message)}\n`)
    const fail = () => reject(new Error('Codex app-server failed. Check `codex --version` and `codex login status`.'))
    child.once('error', error => {
      if (error.code === 'ENOENT') reject(new Error('codex not found on PATH'))
      else fail()
    })
    child.stdin.on('error', fail)
    child.stdout.on('error', fail)
    child.once('close', () => {
      clearTimeout(timer)
      fail()
    })
    lines.on('line', line => {
      if (child.stdin.writableEnded) return
      let response
      try {
        response = JSON.parse(line)
      } catch {
        fail()
        child.stdin.end()
        return
      }
      if (response?.method || ![1, 2].includes(response?.id)) return
      if (response.error) {
        reject(new Error('Codex quota unavailable. Sign in with `codex login` using a supported ChatGPT account.'))
      } else if (response.id === 1) {
        send({ method: 'initialized' })
        send({ id: 2, method: 'account/rateLimits/read', params: {} })
        return
      } else {
        resolve(response.result)
      }
      child.stdin.end()
    })
    send({ id: 1, method: 'initialize', params: { clientInfo: { name: 'sub-meter', version: '0.1.0' } } })
  })
}

export async function readUsage () {
  const groups = normalizeRateLimits(await requestRateLimits())
  if (!groups.length) throw new Error('No Codex quota windows reported. Check your account with `/status` in Codex.')
  return { groups }
}
