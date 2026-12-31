import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  CONFIG_KEYS,
  DEFAULT_CONFIG,
  loadConfig,
  parseConfigValue,
  readJsonSafe,
  writeJsonAtomic
} from './core/config.mjs'
import { getConfigPath, getInstalledPluginDir, getSettingsPath } from './adapters/agy.mjs'
import { selectHost } from './adapters/host.mjs'

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
const REPO_METER_SCRIPT = path.join(SCRIPT_DIR, 'sub-meter.mjs')

export function formatNodeCommand (scriptPath) {
  const normalized = scriptPath.replace(/\\/g, '/')
  return /\s/.test(normalized) ? `node "${normalized}"` : `node ${normalized}`
}

function resolveMeterScript (source = 'auto') {
  const installedScript = path.join(getInstalledPluginDir(), 'scripts', 'sub-meter.mjs')
  if (source === 'installed') return installedScript
  if (source === 'local') return REPO_METER_SCRIPT
  return fs.existsSync(installedScript) ? installedScript : REPO_METER_SCRIPT
}

function backupFile (filePath) {
  if (!fs.existsSync(filePath)) return null
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const backupPath = `${filePath}.${stamp}.bak`
  fs.copyFileSync(filePath, backupPath)
  return backupPath
}

function cmdInstall (args) {
  const sourceArg = args.find(a => a.startsWith('--source='))
  const source = sourceArg ? sourceArg.slice('--source='.length) : 'auto'
  const noBackup = args.includes('--no-backup')
  const stackFlag = args.includes('--stack')

  const meterScript = resolveMeterScript(source)
  if (!fs.existsSync(meterScript)) {
    throw new Error(`Meter script not found: ${meterScript}`)
  }

  const configPath = getConfigPath()
  if (!fs.existsSync(configPath)) {
    const initial = { ...DEFAULT_CONFIG }
    if (stackFlag) initial.stackWithDefault = true
    writeJsonAtomic(configPath, initial)
  } else if (stackFlag) {
    const existingConfig = readJsonSafe(configPath, {}) || {}
    existingConfig.stackWithDefault = true
    writeJsonAtomic(configPath, existingConfig)
  }

  const config = loadConfig(process.env, configPath)
  const settingsPath = getSettingsPath()
  const settings = readJsonSafe(settingsPath, {}) || {}
  const backupPath = noBackup ? null : backupFile(settingsPath)

  settings.statusLine = {
    type: 'command',
    command: formatNodeCommand(meterScript),
    enabled: true,
    stack_with_default: stackFlag ? true : config.stackWithDefault
  }

  writeJsonAtomic(settingsPath, settings)

  process.stdout.write(`Installed Sub Meter statusLine in ${settingsPath}\n`)
  process.stdout.write(`Command: ${settings.statusLine.command}\n`)
  process.stdout.write(`Config:  ${configPath}\n`)
  if (backupPath) process.stdout.write(`Backup:  ${backupPath}\n`)
  process.stdout.write('Restart or open a new `agy` session — Sub Meter will start automatically.\n')
}

function cmdUninstall () {
  const settingsPath = getSettingsPath()
  const settings = readJsonSafe(settingsPath, null)
  if (!settings || !settings.statusLine) {
    process.stdout.write('No statusLine configured; nothing to uninstall.\n')
    return
  }

  const cmd = String(settings.statusLine.command || '')
  if (!cmd.includes('sub-meter.mjs')) {
    process.stdout.write(`Current statusLine does not point to sub-meter.mjs (${cmd}); leaving unchanged.\n`)
    return
  }

  const backupPath = backupFile(settingsPath)
  delete settings.statusLine
  writeJsonAtomic(settingsPath, settings)
  process.stdout.write(`Removed Sub Meter statusLine from ${settingsPath}\n`)
  if (backupPath) process.stdout.write(`Backup: ${backupPath}\n`)
}

function cmdStatus () {
  const settingsPath = getSettingsPath()
  const configPath = getConfigPath()
  const settings = readJsonSafe(settingsPath, {}) || {}
  const config = loadConfig(process.env, configPath)
  const statusLine = settings.statusLine || null
  const active = Boolean(statusLine?.enabled !== false && String(statusLine?.command || '').includes('sub-meter.mjs'))

  process.stdout.write(`${JSON.stringify({
    active,
    settingsPath,
    statusLine,
    configPath,
    configExists: fs.existsSync(configPath),
    config
  }, null, 2)}\n`)
}

function cmdGet (args, configPath, keys) {
  const config = loadConfig(process.env, configPath)
  const key = args[0]
  if (!key) {
    const values = Object.fromEntries(keys.map(key => [key, config[key]]))
    process.stdout.write(`${JSON.stringify(values, null, 2)}\n`)
    return
  }
  process.stdout.write(`${JSON.stringify(config[key])}\n`)
}

function cmdSet (args, configPath, keys) {
  const [key, rawValue] = args
  if (!key || rawValue === undefined) {
    throw new Error(`Usage: node scripts/setup.mjs set <key> <value>\nValid keys: ${keys.join(', ')}`)
  }
  const value = parseConfigValue(key, rawValue)
  const existing = readJsonSafe(configPath, {}) || {}
  const defaults = Object.fromEntries(keys.map(key => [key, DEFAULT_CONFIG[key]]))
  const next = { ...defaults, ...existing, [key]: value }
  writeJsonAtomic(configPath, next)

  // Keep settings.json stack_with_default synced when changed via setup.mjs.
  if (key === 'stackWithDefault') {
    const settingsPath = getSettingsPath()
    const settings = readJsonSafe(settingsPath, null)
    if (settings?.statusLine && String(settings.statusLine.command || '').includes('sub-meter.mjs')) {
      settings.statusLine.stack_with_default = value
      writeJsonAtomic(settingsPath, settings)
    }
  }

  process.stdout.write(`Updated ${key} = ${JSON.stringify(value)} in ${configPath}\n`)
}

function main () {
  const host = selectHost(process.argv.slice(2))
  const [command = 'status', ...rest] = host.args
  const keys = host.adapter.configKeys || CONFIG_KEYS
  if (host.name === 'codex' && ['install', 'uninstall', 'status'].includes(command)) {
    throw new Error('Codex manages its own status line. Use /statusline in Codex or run setup.mjs --host codex get.')
  }
  if (['get', 'set'].includes(command) && rest[0] && !keys.includes(rest[0])) {
    throw new Error(`Unknown config key "${rest[0]}". Valid keys: ${keys.join(', ')}`)
  }
  switch (command) {
    case 'install':
      cmdInstall(rest)
      break
    case 'uninstall':
      cmdUninstall()
      break
    case 'status':
      cmdStatus()
      break
    case 'get':
      cmdGet(rest, host.adapter.getConfigPath(), keys)
      break
    case 'set':
      cmdSet(rest, host.adapter.getConfigPath(), keys)
      break
    case 'help':
    case '--help':
    case '-h':
      process.stdout.write(
        'Usage: node scripts/setup.mjs [--host agy|codex] <install|uninstall|status|get|set> [args]\n' +
        '  Codex supports get/set for cells, metric, showTimeMark and color only.\n' +
        '  install [--source=auto|installed|local] [--stack] [--no-backup]\n' +
        '  uninstall\n' +
        '  status\n' +
        '  get [key]\n' +
        '  set <key> <value>\n' +
        `Valid config keys: ${keys.join(', ')}\n`
      )
      break
    default:
      throw new Error(`Unknown command "${command}". Run with --help for usage.`)
  }
}

const isDirectRun = process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)
if (isDirectRun) {
  try {
    main()
  } catch (error) {
    process.stderr.write(`sub-meter setup error: ${error instanceof Error ? error.message : String(error)}\n`)
    process.exitCode = 1
  }
}
