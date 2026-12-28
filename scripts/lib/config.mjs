import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const DISPLAY_MODES = ['both', 'rotate', 'session', 'week']
export const METRIC_MODES = ['used', 'remaining']
export const COLOR_MODES = ['auto', 'always', 'never']

export const DEFAULT_CONFIG = Object.freeze({
  display: 'both',
  rotateSeconds: 8,
  showTimeMark: true,
  metric: 'used',
  cells: 10,
  stackWithDefault: false,
  color: 'auto',
  group: 'auto',
  warnAt90: true,
  warnAt75: false
})

export const CONFIG_KEYS = Object.keys(DEFAULT_CONFIG)

export function getHomeDir () {
  return process.env.USERPROFILE || process.env.HOME || os.homedir()
}

export function getConfigPath () {
  return process.env.SUB_METER_CONFIG || path.join(getHomeDir(), '.gemini', 'config', 'sub-meter.json')
}

export function getCachePath () {
  return process.env.SUB_METER_CACHE || path.join(getHomeDir(), '.gemini', 'config', 'sub-meter-cache.json')
}

export function getSettingsPath () {
  return process.env.AGY_SETTINGS_PATH || path.join(getHomeDir(), '.gemini', 'antigravity-cli', 'settings.json')
}

export function getInstalledPluginDir () {
  return path.join(getHomeDir(), '.gemini', 'config', 'plugins', 'sub-meter')
}

export function readJsonSafe (filePath, fallback = null) {
  try {
    const raw = fs.readFileSync(filePath, 'utf8')
    return JSON.parse(raw)
  } catch {
    return fallback
  }
}

export function writeJsonAtomic (filePath, data) {
  const dir = path.dirname(filePath)
  fs.mkdirSync(dir, { recursive: true })
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`
  fs.writeFileSync(tmpPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
  fs.renameSync(tmpPath, filePath)
}

export function parseBool (value, fallback) {
  if (typeof value === 'boolean') return value
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase()
    if (['true', '1', 'yes', 'on'].includes(normalized)) return true
    if (['false', '0', 'no', 'off'].includes(normalized)) return false
  }
  return fallback
}

export function parsePositiveInt (value, fallback, min = 1, max = 3600) {
  const num = Number(value)
  if (!Number.isFinite(num)) return fallback
  const rounded = Math.round(num)
  if (rounded < min || rounded > max) return fallback
  return rounded
}

export function sanitizeConfig (raw = {}) {
  const source = raw && typeof raw === 'object' ? raw : {}
  const display = DISPLAY_MODES.includes(source.display) ? source.display : DEFAULT_CONFIG.display
  const metric = METRIC_MODES.includes(source.metric) ? source.metric : DEFAULT_CONFIG.metric
  const color = COLOR_MODES.includes(source.color) ? source.color : DEFAULT_CONFIG.color
  const group = typeof source.group === 'string' && source.group.trim() ? source.group.trim().toLowerCase() : DEFAULT_CONFIG.group

  return {
    display,
    rotateSeconds: parsePositiveInt(source.rotateSeconds, DEFAULT_CONFIG.rotateSeconds, 1, 3600),
    showTimeMark: parseBool(source.showTimeMark, DEFAULT_CONFIG.showTimeMark),
    metric,
    cells: parsePositiveInt(source.cells, DEFAULT_CONFIG.cells, 4, 30),
    stackWithDefault: parseBool(source.stackWithDefault, DEFAULT_CONFIG.stackWithDefault),
    color,
    group,
    warnAt90: parseBool(source.warnAt90, DEFAULT_CONFIG.warnAt90),
    warnAt75: parseBool(source.warnAt75, DEFAULT_CONFIG.warnAt75)
  }
}

export function loadConfig (env = process.env, filePath = getConfigPath()) {
  const fileConfig = readJsonSafe(filePath, {}) || {}
  const merged = { ...DEFAULT_CONFIG, ...fileConfig }

  if (env.SUB_METER_DISPLAY) merged.display = env.SUB_METER_DISPLAY.trim().toLowerCase()
  if (env.SUB_METER_ROTATE_SECONDS) merged.rotateSeconds = env.SUB_METER_ROTATE_SECONDS
  if (env.SUB_METER_SHOW_TIME_MARK) merged.showTimeMark = env.SUB_METER_SHOW_TIME_MARK
  if (env.SUB_METER_METRIC) merged.metric = env.SUB_METER_METRIC.trim().toLowerCase()
  if (env.SUB_METER_CELLS) merged.cells = env.SUB_METER_CELLS
  if (env.SUB_METER_STACK_WITH_DEFAULT) merged.stackWithDefault = env.SUB_METER_STACK_WITH_DEFAULT
  if (env.SUB_METER_COLOR) merged.color = env.SUB_METER_COLOR.trim().toLowerCase()
  if (env.SUB_METER_GROUP) merged.group = env.SUB_METER_GROUP
  if (env.SUB_METER_WARN_AT_90) merged.warnAt90 = env.SUB_METER_WARN_AT_90
  if (env.SUB_METER_WARN_AT_75) merged.warnAt75 = env.SUB_METER_WARN_AT_75

  return sanitizeConfig(merged)
}

export function parseConfigValue (key, rawValue) {
  switch (key) {
    case 'display': {
      const val = String(rawValue).trim().toLowerCase()
      if (!DISPLAY_MODES.includes(val)) throw new Error(`display must be one of: ${DISPLAY_MODES.join(', ')}`)
      return val
    }
    case 'metric': {
      const val = String(rawValue).trim().toLowerCase()
      if (!METRIC_MODES.includes(val)) throw new Error(`metric must be one of: ${METRIC_MODES.join(', ')}`)
      return val
    }
    case 'color': {
      const val = String(rawValue).trim().toLowerCase()
      if (!COLOR_MODES.includes(val)) throw new Error(`color must be one of: ${COLOR_MODES.join(', ')}`)
      return val
    }
    case 'group': {
      const val = String(rawValue).trim().toLowerCase()
      if (!val) throw new Error('group cannot be empty')
      return val
    }
    case 'rotateSeconds': {
      const num = Number(rawValue)
      if (!Number.isInteger(num) || num < 1 || num > 3600) {
        throw new Error('rotateSeconds must be an integer between 1 and 3600')
      }
      return num
    }
    case 'cells': {
      const num = Number(rawValue)
      if (!Number.isInteger(num) || num < 4 || num > 30) {
        throw new Error('cells must be an integer between 4 and 30')
      }
      return num
    }
    case 'showTimeMark':
    case 'stackWithDefault':
    case 'warnAt90':
    case 'warnAt75': {
      const parsed = parseBool(rawValue, undefined)
      if (parsed === undefined) throw new Error(`${key} must be true or false`)
      return parsed
    }
    default:
      throw new Error(`Unknown config key "${key}". Valid keys: ${CONFIG_KEYS.join(', ')}`)
  }
}

export function shouldUseColor (config, env = process.env) {
  if (config.color === 'always') return true
  if (config.color === 'never') return false
  if (env.NO_COLOR !== undefined && env.NO_COLOR !== '') return false
  return true
}
