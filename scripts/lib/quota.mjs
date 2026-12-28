import { getCachePath, readJsonSafe, writeJsonAtomic } from './config.mjs'

export const HOUR_SECONDS = 3600
export const WINDOW_SECONDS = Object.freeze({
  '5h': 5 * HOUR_SECONDS,
  weekly: 7 * 24 * HOUR_SECONDS
})

export const WINDOW_ORDER = Object.freeze({
  '5h': 0,
  weekly: 1
})

export const WINDOW_LABELS = Object.freeze({
  '5h': '5h',
  weekly: 'week'
})

export function inferWindow (id = '', explicitWindow = '') {
  const w = String(explicitWindow).trim().toLowerCase()
  const key = String(id).trim().toLowerCase()

  if (w === '5h' || w === 'five_hour' || w === 'session') return '5h'
  if (w === 'weekly' || w === 'week' || w === 'seven_day' || w === '7d') return 'weekly'

  if (/(^|[-_])(5h|five[_-]?hour|session)([-_]|$)/.test(key)) return '5h'
  if (/(^|[-_])(weekly|week|7d|seven[_-]?day)([-_]|$)/.test(key)) return 'weekly'
  return w || key || 'unknown'
}

export function inferGroup (id = '', explicitGroup = '') {
  const g = String(explicitGroup).trim().toLowerCase()
  if (g) {
    if (g.includes('gemini')) return 'gemini'
    if (g.includes('claude')) return 'claude'
    if (g.includes('gpt') || g.includes('openai')) return 'gpt'
    return g
  }
  const key = String(id).trim().toLowerCase()
  if (key.includes('gemini')) return 'gemini'
  if (key.includes('claude')) return 'claude'
  if (key.includes('gpt') || key.includes('openai')) return 'gpt'
  const first = key.split(/[-_]/)[0]
  return first || 'default'
}

export function inferGroupFromModel (modelId = '') {
  const m = String(modelId).trim().toLowerCase()
  if (!m) return ''
  if (m.includes('gemini')) return 'gemini'
  if (m.includes('claude')) return 'claude'
  if (m.includes('gpt') || m.includes('openai') || m.startsWith('o1') || m.startsWith('o3') || m.startsWith('o4')) return 'gpt'
  return ''
}

function clamp01 (value) {
  if (value < 0) return 0
  if (value > 1) return 1
  return value
}

function computeResetInSeconds (raw, nowMs) {
  if (Number.isFinite(raw?.reset_in_seconds)) {
    return raw.reset_in_seconds
  }
  if (typeof raw?.reset_time === 'string') {
    const parsed = Date.parse(raw.reset_time)
    if (Number.isFinite(parsed)) {
      return Math.round((parsed - nowMs) / 1000)
    }
  }
  return undefined
}

export function normalizeBucket (id, raw, nowMs = Date.now(), meta = {}) {
  if (!raw || typeof raw !== 'object' || raw.disabled === true) return null
  if (!Number.isFinite(raw.remaining_fraction)) return null

  const kind = inferWindow(id, raw.window || meta.window)
  const group = inferGroup(id, meta.groupName)
  const resetInSeconds = computeResetInSeconds(raw, nowMs)
  const hasReset = resetInSeconds !== undefined && resetInSeconds <= 0
  const remainingFraction = hasReset ? 1 : clamp01(raw.remaining_fraction)
  const percentRemaining = remainingFraction * 100
  const percentUsed = (1 - remainingFraction) * 100
  const windowSeconds = WINDOW_SECONDS[kind]

  return {
    id,
    group,
    groupName: meta.groupName || group,
    kind,
    label: WINDOW_LABELS[kind] || kind,
    remainingFraction,
    percentRemaining,
    percentUsed,
    resetTime: typeof raw.reset_time === 'string' ? raw.reset_time : undefined,
    resetInSeconds: resetInSeconds !== undefined ? (hasReset ? 0 : resetInSeconds) : undefined,
    hasReset,
    windowSeconds
  }
}

export function sortBuckets (buckets) {
  return [...buckets].sort((a, b) => {
    const oa = WINDOW_ORDER[a.kind] ?? 99
    const ob = WINDOW_ORDER[b.kind] ?? 99
    if (oa !== ob) return oa - ob
    return String(a.id).localeCompare(String(b.id))
  })
}

export function filterByGroup (buckets, groupSetting = 'auto', modelId = '') {
  if (buckets.length <= 1 || groupSetting === 'all') return sortBuckets(buckets)

  const target = groupSetting === 'auto' ? inferGroupFromModel(modelId) : groupSetting
  if (target) {
    const matched = buckets.filter(bucket => bucket.group === target)
    if (matched.length > 0) return sortBuckets(matched)
  }

  // Fallback to the first available group so we don't mix unrelated model families.
  const firstGroup = buckets[0]?.group
  if (!firstGroup) return sortBuckets(buckets)
  return sortBuckets(buckets.filter(bucket => bucket.group === firstGroup))
}

export function normalizeFromStatusLine (quotaObj, { modelId = '', group = 'auto', nowMs = Date.now() } = {}) {
  if (!quotaObj || typeof quotaObj !== 'object' || Array.isArray(quotaObj)) return []
  const normalized = Object.entries(quotaObj)
    .map(([id, raw]) => normalizeBucket(id, raw, nowMs))
    .filter(Boolean)

  return filterByGroup(normalized, group, modelId)
}

export function normalizeFromUsageCommand (usageJson, { nowMs = Date.now() } = {}) {
  const groups = usageJson?.command?.data?.groups
  if (!Array.isArray(groups)) return []

  const result = []
  for (const grp of groups) {
    const groupName = typeof grp?.name === 'string' ? grp.name : 'Models'
    const rawBuckets = Array.isArray(grp?.buckets) ? grp.buckets : []
    const buckets = sortBuckets(
      rawBuckets
        .map(b => normalizeBucket(b?.id || b?.window || 'quota', b, nowMs, { groupName, window: b?.window }))
        .filter(Boolean)
    )
    if (buckets.length > 0) {
      result.push({
        name: groupName,
        description: typeof grp?.description === 'string' ? grp.description : '',
        buckets
      })
    }
  }
  return result
}

export function flattenUsageGroupsToQuotaMap (usageJson) {
  const groups = usageJson?.command?.data?.groups
  if (!Array.isArray(groups)) return {}
  const map = {}
  for (const grp of groups) {
    for (const b of grp?.buckets || []) {
      if (b?.id && Number.isFinite(b?.remaining_fraction)) {
        map[b.id] = {
          remaining_fraction: b.remaining_fraction,
          reset_time: b.reset_time,
          window: b.window
        }
      }
    }
  }
  return map
}

export function selectVisibleBuckets (buckets, config, nowMs = Date.now()) {
  if (buckets.length === 0) return []
  if (config.display === 'both' || buckets.length < 2) return buckets

  if (config.display === 'rotate') {
    const rotateMs = Math.max(1, config.rotateSeconds) * 1000
    const idx = Math.floor(nowMs / rotateMs) % buckets.length
    return [buckets[idx]]
  }

  const wanted = config.display === 'session' ? '5h' : 'weekly'
  const matched = buckets.filter(b => b.kind === wanted)
  return matched.length > 0 ? matched : [buckets[0]]
}

export function writeQuotaCache ({ quota, model = null, email = '', nowMs = Date.now() }, cachePath = getCachePath()) {
  if (!quota || typeof quota !== 'object' || Object.keys(quota).length === 0) return false
  try {
    writeJsonAtomic(cachePath, {
      updatedAt: nowMs,
      email: typeof email === 'string' ? email : '',
      modelId: model?.id || (typeof model === 'string' ? model : ''),
      quota
    })
    return true
  } catch {
    return false
  }
}

export function readQuotaCache ({ email = '', maxAgeMs = 6 * HOUR_SECONDS * 1000, nowMs = Date.now() } = {}, cachePath = getCachePath()) {
  const data = readJsonSafe(cachePath, null)
  if (!data || typeof data !== 'object' || !data.quota || typeof data.quota !== 'object') return null
  if (!Number.isFinite(data.updatedAt) || nowMs - data.updatedAt > maxAgeMs) return null
  if (email && data.email && email !== data.email) return null
  return data
}
