import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { DEFAULT_CONFIG } from '../scripts/core/config.mjs'
import { normalizeFromStatusLine, renderStatusLine } from '../scripts/adapters/agy.mjs'
import {
  buildBar,
  formatDuration,
  markOf,
  renderMeter,
  stripAnsi,
  visibleWidth
} from '../scripts/core/render.mjs'

describe('render helpers', () => {
  it('formats durations cleanly', () => {
    assert.equal(formatDuration(2520), '42m')
    assert.equal(formatDuration(7800), '2h 10m')
    assert.equal(formatDuration(601200), '6d 23h')
    assert.equal(formatDuration(0), '')
  })

  it('computes pace mark accurately', () => {
    assert.equal(markOf(18000, 9000, 10), 4)
    assert.equal(markOf(18000, 18000, 10), 0)
    assert.equal(markOf(18000, 0, 10), undefined)
  })

  it('renders ANSI colors for yellow (>=75%) and red (>=90%)', () => {
    assert.match(buildBar(50, 10, undefined, true), /\x1b\[32m/)
    assert.match(buildBar(75, 10, undefined, true), /\x1b\[33m/)
    assert.match(buildBar(92, 10, undefined, true), /\x1b\[31m/)
  })

  it('draws time mark glyph when enabled', () => {
    const bar = buildBar(60, 10, 3, false)
    assert.equal(bar.length, 10)
    assert.equal(bar[3], '┃')
  })

  it('progressively shrinks meter when terminal width is narrow', () => {
    const buckets = normalizeFromStatusLine({
      'gemini-5h': { remaining_fraction: 0.42, reset_in_seconds: 7800 }
    })

    const full = stripAnsi(renderMeter(buckets, DEFAULT_CONFIG, { maxWidth: 60, useColor: false }))
    assert.match(full, /5h [━─┃]{10} 58% ↻ 2h 10m/)

    const noBar = stripAnsi(renderMeter(buckets, DEFAULT_CONFIG, { maxWidth: 18, useColor: false }))
    assert.equal(noBar, '5h 58% ↻ 2h 10m')

    const minimal = stripAnsi(renderMeter(buckets, DEFAULT_CONFIG, { maxWidth: 8, useColor: false }))
    assert.equal(minimal, '5h 58%')

    const hidden = renderMeter(buckets, DEFAULT_CONFIG, { maxWidth: 3, useColor: false })
    assert.equal(hidden, '')
  })

  it('right-aligns meter on full status line', () => {
    const payload = {
      cycle_mode: 'plan',
      model: { id: 'gemini-4-helium', display_name: 'Gemini Helium' },
      context_window: { used_percentage: 14.2 },
      terminal_width: 90
    }
    const buckets = normalizeFromStatusLine({
      'gemini-weekly': { remaining_fraction: 0.67, reset_in_seconds: 600000 }
    })

    const line = renderStatusLine(payload, buckets, DEFAULT_CONFIG, { useColor: true })
    assert.equal(visibleWidth(line), 90)
    assert.match(stripAnsi(line), /^plan · Gemini Helium · ctx 14%\s+week [━─┃]{10} 33% ↻ 6d 22h$/)
  })

  it('supports remaining metric mode', () => {
    const buckets = normalizeFromStatusLine({
      'gemini-weekly': { remaining_fraction: 0.67, reset_in_seconds: 600000 }
    })
    const out = renderMeter(buckets, { ...DEFAULT_CONFIG, metric: 'remaining' }, { useColor: false })
    assert.match(out, /67%/)
  })
})
