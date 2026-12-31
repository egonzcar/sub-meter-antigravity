import { getCachePath, getConfigPath, normalizeFromStatusLine, renderStatusLine } from './adapters/agy.mjs'
import { loadConfig, shouldUseColor } from './core/config.mjs'
import {
  readQuotaCache,
  selectVisibleBuckets,
  writeQuotaCache
} from './core/quota.mjs'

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

async function main () {
  const args = process.argv.slice(2)
  if (args.includes('--help') || args.includes('-h')) {
    process.stdout.write('Usage: node scripts/sub-meter.mjs [--config]\nReads Antigravity CLI statusLine JSON from stdin and prints the formatted status line.\n')
    return
  }

  const config = loadConfig(process.env, getConfigPath())
  if (args.includes('--config')) {
    process.stdout.write(`${JSON.stringify({ path: getConfigPath(), config }, null, 2)}\n`)
    return
  }

  const raw = await readStdin()
  let payload = {}
  if (raw.trim()) {
    try {
      payload = JSON.parse(raw)
    } catch {
      payload = {}
    }
  }

  const nowMs = Date.now()
  const modelId = payload?.model?.id || ''
  const email = typeof payload?.email === 'string' ? payload.email : ''

  let buckets = normalizeFromStatusLine(payload?.quota, {
    modelId,
    group: config.group,
    nowMs
  })

  if (buckets.length > 0) {
    // Persist latest quota snapshot for PreInvocation alerts and instant next-session display.
    writeQuotaCache({ quota: payload.quota, model: payload.model, email, nowMs }, getCachePath())
  } else {
    const cached = readQuotaCache({ email, nowMs }, getCachePath())
    if (cached?.quota) {
      buckets = normalizeFromStatusLine(cached.quota, {
        modelId: modelId || cached.modelId || '',
        group: config.group,
        nowMs
      })
    }
  }

  const visible = selectVisibleBuckets(buckets, config, nowMs)
  const useColor = shouldUseColor(config)
  const line = renderStatusLine(payload, visible, config, { useColor })

  if (line) {
    process.stdout.write(`${line}\n`)
  }
}

main().catch(() => {
  // Never fail the CLI status line (30 consecutive errors disables it for the session).
  process.exitCode = 0
})
