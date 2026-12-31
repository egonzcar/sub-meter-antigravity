import { formatDuration } from './render.mjs'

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
