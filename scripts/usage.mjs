import { execFileSync } from 'node:child_process'

import { loadConfig, shouldUseColor } from './lib/config.mjs'
import {
  flattenUsageGroupsToQuotaMap,
  normalizeFromUsageCommand,
  writeQuotaCache
} from './lib/quota.mjs'
import { renderUsageReport } from './lib/render.mjs'

function main () {
  const args = process.argv.slice(2)
  const jsonOutput = args.includes('--json')
  const noColor = args.includes('--no-color')

  const config = loadConfig()
  if (noColor) config.color = 'never'

  const raw = execFileSync('agy', ['usage', '--json'], {
    encoding: 'utf8',
    timeout: 15000,
    stdio: ['ignore', 'pipe', 'pipe']
  })

  const parsed = JSON.parse(raw)
  const quotaMap = flattenUsageGroupsToQuotaMap(parsed)
  if (Object.keys(quotaMap).length > 0) {
    writeQuotaCache({ quota: quotaMap })
  }

  if (jsonOutput) {
    process.stdout.write(`${JSON.stringify(parsed, null, 2)}\n`)
    return
  }

  const groups = normalizeFromUsageCommand(parsed)
  const report = renderUsageReport(groups, config, { useColor: shouldUseColor(config) })
  process.stdout.write(`${report}\n`)
}

try {
  main()
} catch (error) {
  const message = error instanceof Error ? error.message : String(error)
  process.stderr.write(`sub-meter: failed to read agy usage (${message})\n`)
  process.exitCode = 1
}
