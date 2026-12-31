import path from 'node:path'

import { getCachePath, getConfigPath, normalizeFromStatusLine } from './adapters/agy.mjs'
import { evaluateAlerts } from './core/alerts.mjs'
import { loadConfig, readJsonSafe, writeJsonAtomic } from './core/config.mjs'
import { HOUR_SECONDS, readQuotaCache } from './core/quota.mjs'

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

  const config = loadConfig(process.env, getConfigPath())
  if (!config.warnAt90 && !config.warnAt75) {
    emptyResult()
    return
  }

  const nowMs = Date.now()
  const cached = readQuotaCache({ maxAgeMs: MAX_CACHE_AGE_MS, nowMs }, getCachePath())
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

main().catch(() => emptyResult())
