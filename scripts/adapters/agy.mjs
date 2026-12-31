import { execFileSync } from 'node:child_process'
import path from 'node:path'

import { getHomeDir } from '../core/config.mjs'
import { filterByGroup, normalizeBucket, sortBuckets, writeQuotaCache } from '../core/quota.mjs'
import { renderStatusLine as renderLine } from '../core/render.mjs'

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

export function renderStatusLine (payload, buckets, config, options) {
  return renderLine({
    mode: payload?.cycle_mode,
    modelName: payload?.model?.display_name || payload?.model?.id,
    contextUsed: payload?.context_window?.used_percentage,
    terminalWidth: payload?.terminal_width
  }, buckets, config, options)
}

function bucket (id, raw, nowMs, groupName) {
  if (!raw || raw.disabled === true) return null
  return normalizeBucket(id, {
    groupName,
    window: raw.window,
    remainingFraction: raw.remaining_fraction,
    resetTime: raw.reset_time,
    resetInSeconds: raw.reset_in_seconds
  }, nowMs)
}

export function normalizeFromStatusLine (quotaObj, { modelId = '', group = 'auto', nowMs = Date.now() } = {}) {
  if (!quotaObj || typeof quotaObj !== 'object' || Array.isArray(quotaObj)) return []
  const normalized = Object.entries(quotaObj)
    .map(([id, raw]) => bucket(id, raw, nowMs))
    .filter(Boolean)

  return filterByGroup(normalized, group, modelId)
}

export function normalizeFromUsageCommand (usageJson, { nowMs = Date.now() } = {}) {
  const groups = usageJson?.command?.data?.groups
  if (!Array.isArray(groups)) return []

  const result = []
  for (const grp of groups) {
    const name = typeof grp?.name === 'string' ? grp.name : 'Models'
    const raw = Array.isArray(grp?.buckets) ? grp.buckets : []
    const buckets = raw.map(b => bucket(b?.id || b?.window || 'quota', b, nowMs, name)).filter(Boolean)
    if (buckets.length) {
      result.push({
        name,
        description: typeof grp?.description === 'string' ? grp.description : '',
        buckets: sortBuckets(buckets)
      })
    }
  }
  return result
}

export function readUsage ({ cache = false } = {}) {
  let raw
  try {
    raw = JSON.parse(execFileSync('agy', ['usage', '--json'], {
      encoding: 'utf8',
      timeout: 15000,
      stdio: ['ignore', 'pipe', 'pipe']
    }))
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error('agy not found on PATH')
    throw new Error('Could not read quota. Check `agy usage --json` and your sign-in.')
  }
  if (!Array.isArray(raw?.command?.data?.groups)) throw new Error('Unexpected agy usage response.')
  if (cache) {
    const quota = {}
    for (const group of raw.command.data.groups) {
      if (!Array.isArray(group?.buckets)) continue
      for (const b of group.buckets) {
        if (b?.id && Number.isFinite(b.remaining_fraction)) {
          quota[b.id] = { remaining_fraction: b.remaining_fraction, reset_time: b.reset_time, window: b.window }
        }
      }
    }
    writeQuotaCache({ quota }, getCachePath())
  }
  return { raw, groups: normalizeFromUsageCommand(raw) }
}
