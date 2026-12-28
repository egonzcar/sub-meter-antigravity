const ANSI_REGEX = /\x1b\[[0-9;]*m/g
const VARIATION_SELECTORS = /[\uFE0E\uFE0F]/g

const BETWEEN = '  |  '
const LEFT_SEP = ' · '
const MIN_GAP = 2

const RESET = '\x1b[0m'
const BOLD = '\x1b[1m'
const DIM = '\x1b[2m'
const GREEN = '\x1b[32m'
const YELLOW = '\x1b[33m'
const RED = '\x1b[31m'

export function stripAnsi (text) {
  return String(text).replace(ANSI_REGEX, '')
}

export function visibleWidth (text) {
  return [...stripAnsi(text).replace(VARIATION_SELECTORS, '')].length
}

export function truncateVisible (text, maxWidth) {
  if (maxWidth <= 0) return ''
  const chars = [...String(text).replace(VARIATION_SELECTORS, '')]
  if (chars.length <= maxWidth) return chars.join('')
  if (maxWidth === 1) return '…'
  return `${chars.slice(0, maxWidth - 1).join('')}…`
}

export function formatDuration (seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return ''
  const minutes = Math.max(1, Math.round(seconds / 60))
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ${minutes % 60}m`
  return `${Math.floor(hours / 24)}d ${hours % 24}h`
}

export function markOf (windowSeconds, resetInSeconds, cells) {
  if (!Number.isFinite(windowSeconds) || windowSeconds <= 0) return undefined
  if (!Number.isFinite(resetInSeconds) || resetInSeconds <= 0) return undefined
  const elapsed = Math.max(0, 1 - resetInSeconds / windowSeconds)
  return Math.max(0, Math.round(elapsed * cells) - 1)
}

function paint (code, text, useColor) {
  return useColor ? `${code}${text}${RESET}` : text
}

function colorCodeFor (percentUsed) {
  if (percentUsed >= 90) return RED
  if (percentUsed >= 75) return YELLOW
  return GREEN
}

export function buildBar (percentUsed, cells, mark, useColor) {
  const filled = Math.round((Math.min(Math.max(percentUsed, 0), 100) / 100) * cells)
  const usedColor = colorCodeFor(percentUsed)
  const runs = []

  for (let cell = 0; cell < cells; cell++) {
    const isUsed = cell < filled
    const part = cell === mark ? 'mark' : isUsed ? 'used' : 'free'
    const glyph = cell === mark ? '┃' : isUsed ? '━' : '─'
    const last = runs.at(-1)
    if (last && last.part === part) {
      last.text += glyph
    } else {
      runs.push({ part, text: glyph })
    }
  }

  return runs
    .map(run => {
      if (run.part === 'used') return paint(usedColor, run.text, useColor)
      if (run.part === 'free') return paint(DIM, run.text, useColor)
      return paint(BOLD, run.text, useColor)
    })
    .join('')
}

function formatWindowParts (bucket, config, useColor) {
  const displayPercent = config.metric === 'remaining'
    ? Math.round(bucket.percentRemaining)
    : Math.round(bucket.percentUsed)
  const label = bucket.label
  const valueText = `${displayPercent}%`
  const mark = config.showTimeMark
    ? markOf(bucket.windowSeconds, bucket.resetInSeconds, config.cells)
    : undefined
  const barPlainWidth = config.cells
  const bar = buildBar(bucket.percentUsed, config.cells, mark, useColor)
  const duration = !bucket.hasReset ? formatDuration(bucket.resetInSeconds) : ''
  const resetText = duration ? `↻ ${duration}` : ''

  return {
    label,
    valueText,
    bar,
    barPlainWidth,
    resetText,
    shortWidth: visibleWidth(`${label} ${valueText}`),
    resetWidth: resetText ? visibleWidth(` ${resetText}`) : 0
  }
}

function assembleWindows (partsList, { hasBar, hasReset }, useColor) {
  const sep = paint(DIM, BETWEEN, useColor)
  return partsList
    .map(part => {
      const pieces = [paint(DIM, part.label, useColor)]
      if (hasBar) pieces.push(part.bar)
      pieces.push(part.valueText)
      if (hasReset && part.resetText) pieces.push(paint(DIM, part.resetText, useColor))
      return pieces.join(' ')
    })
    .join(sep)
}

export function renderMeter (buckets, config, { maxWidth = Infinity, useColor = true } = {}) {
  if (!Array.isArray(buckets) || buckets.length === 0) return ''
  const partsList = buckets.map(bucket => formatWindowParts(bucket, config, useColor))
  const betweenWidth = (partsList.length - 1) * visibleWidth(BETWEEN)
  const shortTotal = partsList.reduce((sum, p) => sum + p.shortWidth, betweenWidth)
  const barsTotal = partsList.reduce((sum, p) => sum + 1 + p.barPlainWidth, 0)
  const resetsTotal = partsList.reduce((sum, p) => sum + p.resetWidth, 0)

  const candidates = [
    { hasBar: true, hasReset: true, width: shortTotal + barsTotal + resetsTotal },
    { hasBar: false, hasReset: true, width: shortTotal + resetsTotal },
    { hasBar: false, hasReset: false, width: shortTotal }
  ]

  const fit = candidates.find(candidate => candidate.width <= maxWidth)
  if (!fit) return ''

  return assembleWindows(partsList, fit, useColor)
}

export function renderLeftSummary (payload, { maxWidth = Infinity, useColor = true } = {}) {
  if (!payload || typeof payload !== 'object' || maxWidth <= 0) return ''

  const segments = []
  if (typeof payload.cycle_mode === 'string' && payload.cycle_mode.trim()) {
    segments.push(payload.cycle_mode.trim())
  }
  const modelName = payload.model?.display_name || payload.model?.id || ''
  if (modelName) {
    segments.push(modelName)
  }
  const ctxPct = payload.context_window?.used_percentage
  if (Number.isFinite(ctxPct)) {
    segments.push(`ctx ${Math.round(ctxPct)}%`)
  }

  if (segments.length === 0) return ''

  // Drop segments from the middle/right if space is tight.
  const fullPlain = segments.join(LEFT_SEP)
  if (visibleWidth(fullPlain) <= maxWidth) {
    return paint(DIM, fullPlain, useColor)
  }

  const compact = segments.length > 1 ? segments.filter((_, i) => i !== 1 || segments.length === 2) : segments
  const compactPlain = compact.join(LEFT_SEP)
  if (visibleWidth(compactPlain) <= maxWidth) {
    return paint(DIM, compactPlain, useColor)
  }

  return paint(DIM, truncateVisible(compactPlain, maxWidth), useColor)
}

export function renderStatusLine (payload, buckets, config, { useColor = true } = {}) {
  const terminalWidth = Number.isFinite(payload?.terminal_width) && payload.terminal_width > 0
    ? Math.floor(payload.terminal_width)
    : 0

  if (config.stackWithDefault) {
    const maxWidth = terminalWidth > 0 ? terminalWidth : Infinity
    const meter = renderMeter(buckets, config, { maxWidth, useColor })
    if (!meter) return ''
    if (terminalWidth <= 0) return meter
    const pad = Math.max(0, terminalWidth - visibleWidth(meter))
    return `${' '.repeat(pad)}${meter}`
  }

  const leftMaxWidth = terminalWidth > 0 ? Math.max(0, Math.floor(terminalWidth * 0.45)) : Infinity
  const left = renderLeftSummary(payload, { maxWidth: leftMaxWidth, useColor })
  const leftWidth = visibleWidth(left)

  if (buckets.length === 0) return left

  const meterMaxWidth = terminalWidth > 0
    ? Math.max(0, terminalWidth - (leftWidth > 0 ? leftWidth + MIN_GAP : 0))
    : Infinity

  let meter = renderMeter(buckets, config, { maxWidth: meterMaxWidth, useColor })

  // If the meter didn't fit beside the left summary, try shrinking the left summary first so the meter survives.
  if (!meter && terminalWidth > 0 && leftWidth > 0) {
    const tightMeter = renderMeter(buckets, config, { maxWidth: terminalWidth, useColor })
    if (tightMeter) {
      const remaining = Math.max(0, terminalWidth - visibleWidth(tightMeter) - MIN_GAP)
      const shrunkLeft = remaining >= 6 ? renderLeftSummary(payload, { maxWidth: remaining, useColor }) : ''
      const gap = Math.max(0, terminalWidth - visibleWidth(shrunkLeft) - visibleWidth(tightMeter))
      return `${shrunkLeft}${' '.repeat(gap)}${tightMeter}`
    }
    return left
  }

  if (!meter) return left
  if (!left) {
    if (terminalWidth <= 0) return meter
    const pad = Math.max(0, terminalWidth - visibleWidth(meter))
    return `${' '.repeat(pad)}${meter}`
  }

  if (terminalWidth <= 0) return `${left}  ${meter}`
  const gap = Math.max(MIN_GAP, terminalWidth - leftWidth - visibleWidth(meter))
  return `${left}${' '.repeat(gap)}${meter}`
}

export function renderUsageReport (groups, config, { useColor = true } = {}) {
  if (!Array.isArray(groups) || groups.length === 0) {
    return 'No quota buckets reported for this account.'
  }

  const lines = []
  for (const group of groups) {
    lines.push(paint(BOLD, group.name, useColor))
    for (const bucket of group.buckets) {
      const meter = renderMeter([bucket], config, { maxWidth: Infinity, useColor })
      const extra = config.metric === 'used'
        ? ` (${Math.round(bucket.percentRemaining)}% left)`
        : ` (${Math.round(bucket.percentUsed)}% used)`
      const resetAt = bucket.resetTime ? ` · resets ${new Date(bucket.resetTime).toLocaleString()}` : ''
      lines.push(`  ${meter}${paint(DIM, `${extra}${resetAt}`, useColor)}`)
    }
  }
  return lines.join('\n')
}
