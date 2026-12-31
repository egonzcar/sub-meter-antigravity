import { selectHost } from './adapters/host.mjs'
import { getUsage } from './core/usage.mjs'

try {
  const host = selectHost(process.argv.slice(2))
  const { args } = host
  if (args.some(arg => !['--json', '--normalized', '--no-color'].includes(arg))) {
    throw new Error('Usage: node scripts/usage.mjs [--host agy|codex] [--json|--normalized] [--no-color]')
  }
  const { text, data, raw } = await getUsage(host, { cache: true, color: !args.includes('--no-color') })
  const json = args.includes('--normalized') ? data : args.includes('--json') ? raw ?? data : null
  process.stdout.write(`${json ? JSON.stringify(json, null, 2) : text}\n`)
} catch (error) {
  process.stderr.write(`sub-meter: ${error.message}\n`)
  process.exitCode = 1
}
