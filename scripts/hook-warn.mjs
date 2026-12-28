import path from 'node:path'

import { loadConfig, readJsonSafe, writeJsonAtomic } from './lib/config.mjs'
import { HOUR_SECONDS, normalizeFromStatusLine, readQuotaCache } from './lib/quota.mjs'
import { formatDuration } from './lib/render.mjs'

const MAX_CACHE_AGE_MS = 24 * HOUR_SECONDS * 1000

async function readStdin () {
  if (process.stdin.isTTY) return ''
  return new Promise(resolve => {
    let data = ''
    process.stdin.setEncoding('utf8')
    process.stdin.on('data', chunk => {
      data += chunk
    })
    process.stdin.on('end', () => resolve(data))
    process.stdin.on('error', () => resolve(''))
  })
}

function emptyResult () {
  process.stdout.write('{}\n')
}

export function evaluateAlerts (buckets, config, stateForConversation = {}) {
  const thresholds = []
  if (config.warnAt90) thresholds.push(90)
  if (config.warnAt75) thresholds.push(75)
  if (thresholds.length === 0) return { alerts: [], nextState: stateForConversation }

  const nextState = { ...stateForConversation }
  const alerts = []

  for (const bucket of buckets) {
    if (bucket.hasReset) {
      delete nextState[bucket.id]
      continue
    }

    const used = Math.round(bucket.percentUsed)
    const crossed = thresholds.find(threshold => used >= threshold)
    if (!crossed) {
      delete nextState[bucket.id]
      continue
    }

    const resetKey = bucket.resetTime || 'unknown'
    const previous = nextState[bucket.id]
    if (previous && previous.resetTime === resetKey && previous.threshold >= crossed) {
      continue
    }

    nextState[bucket.id] = { threshold: crossed, resetTime: resetKey }
    const remaining = Math.round(bucket.percentRemaining)
    const countdown = formatDuration(bucket.resetInSeconds)
    const resetSuffix = countdown ? ` (resets in ${countdown})` : ''
    const icon = crossed >= 90 ? '🔴' : '🟡'
    alerts.push(`${icon} **Sub Meter:** \`${bucket.label}\` quota is at **${used}% used** (${remaining}% left)${resetSuffix}.`)
  }

  return { alerts, nextState }
}

async function main () {
  const raw = await readStdin()
  let input = {}
  try {
    input = raw.trim() ? JSON.parse(raw) : {}
  } catch {
    emptyResult()
    return
  }

  // Only inspect once per user turn to stay fast and avoid repeated notices.
  if (input.invocationNum !== 0) {
    emptyResult()
    return
  }

  const config = loadConfig()
  if (!config.warnAt90 && !config.warnAt75) {
    emptyResult()
    return
  }

  const nowMs = Date.now()
  const cached = readQuotaCache({ maxAgeMs: MAX_CACHE_AGE_MS, nowMs })
  if (!cached?.quota) {
    emptyResult()
    return
  }

  const buckets = normalizeFromStatusLine(cached.quota, {
    modelId: input.modelName || cached.modelId || '',
    group: config.group,
    nowMs
  })

  if (buckets.length === 0) {
    emptyResult()
    return
  }

  const conversationId = input.conversationId || 'default'
  const statePath = input.artifactDirectoryPath
    ? path.join(input.artifactDirectoryPath, 'scratch', '.sub-meter-state.json')
    : null

  const allState = statePath ? (readJsonSafe(statePath, {}) || {}) : {}
  const { alerts, nextState } = evaluateAlerts(buckets, config, allState[conversationId] || {})

  if (statePath) {
    allState[conversationId] = nextState
    try {
      writeJsonAtomic(statePath, allState)
    } catch {
      // Ignore state write failures and fail open cleanly.
    }
  }

  if (alerts.length === 0) {
    emptyResult()
    return
  }

  process.stdout.write(`${JSON.stringify({
    injectSteps: [
      {
        systemMessage: {
          systemMessage: '',
          metadata: {
            user_markdown: alerts.join('\n')
          }
        }
      }
    ],
    terminationBehavior: ''
  })}\n`)
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
if (isDirectRun) {
  main().catch(() => emptyResult())
}
