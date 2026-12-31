import { readJsonSafe, writeJsonAtomic } from './config.mjs'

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
  if (Number.isFinite(raw.resetInSeconds)) {
    return raw.resetInSeconds
  }
  if (typeof raw.resetTime === 'string') {
    const parsed = Date.parse(raw.resetTime)
    if (Number.isFinite(parsed)) {
      return Math.round((parsed - nowMs) / 1000)
    }
  }
  return undefined
}

export function normalizeBucket (id, raw, nowMs = Date.now()) {
  if (!Number.isFinite(raw.remainingFraction) && !Number.isFinite(raw.percentUsed)) return null

  const kind = inferWindow(id, raw.window)
  const group = inferGroup(id, raw.groupName)
  const resetInSeconds = computeResetInSeconds(raw, nowMs)
  const hasReset = resetInSeconds !== undefined && resetInSeconds <= 0
  const used = Number.isFinite(raw.percentUsed) ? Math.min(100, Math.max(0, raw.percentUsed)) : undefined
  const remainingFraction = hasReset ? 1 : used === undefined ? clamp01(raw.remainingFraction) : (100 - used) / 100
  const percentUsed = hasReset ? 0 : used ?? (1 - remainingFraction) * 100
  const percentRemaining = used === undefined ? remainingFraction * 100 : 100 - percentUsed
  const windowSeconds = raw.windowSeconds ?? WINDOW_SECONDS[kind]

  return {
    id,
    group,
    groupName: raw.groupName || group,
    kind,
    label: WINDOW_LABELS[kind] || kind,
    remainingFraction,
    percentRemaining,
    percentUsed,
    resetTime: typeof raw.resetTime === 'string' ? raw.resetTime : undefined,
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

export function writeQuotaCache ({ quota, model = null, email = '', nowMs = Date.now() }, cachePath) {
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

export function readQuotaCache ({ email = '', maxAgeMs = 6 * HOUR_SECONDS * 1000, nowMs = Date.now() } = {}, cachePath) {
  const data = readJsonSafe(cachePath, null)
  if (!data || typeof data !== 'object' || !data.quota || typeof data.quota !== 'object') return null
  if (!Number.isFinite(data.updatedAt) || nowMs - data.updatedAt > maxAgeMs) return null
  if (email && data.email && email !== data.email) return null
  return data
}
