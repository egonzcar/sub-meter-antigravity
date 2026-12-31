import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  normalizeFromStatusLine,
  normalizeFromUsageCommand
} from '../scripts/adapters/agy.mjs'
import { selectVisibleBuckets } from '../scripts/core/quota.mjs'

describe('quota normalization', () => {
  it('parses a weekly-only statusLine quota payload', () => {
    const buckets = normalizeFromStatusLine({
      'gemini-weekly': {
        remaining_fraction: 0.67,
        reset_in_seconds: 600000,
        reset_time: '2027-01-04T21:37:32Z'
      }
    })

    assert.equal(buckets.length, 1)
    assert.equal(buckets[0].kind, 'weekly')
    assert.equal(buckets[0].label, 'week')
    assert.equal(Math.round(buckets[0].percentUsed), 33)
    assert.equal(Math.round(buckets[0].percentRemaining), 67)
    assert.equal(buckets[0].resetInSeconds, 600000)
  })

  it('orders 5h before weekly and filters by active model family in auto mode', () => {
    const buckets = normalizeFromStatusLine(
      {
        'claude-weekly': { remaining_fraction: 0.2, reset_in_seconds: 500000 },
        'gemini-weekly': { remaining_fraction: 0.7, reset_in_seconds: 500000 },
        'gemini-5h': { remaining_fraction: 0.42, reset_in_seconds: 7800 }
      },
      { modelId: 'gemini-4-helium-medium', group: 'auto' }
    )

    assert.deepEqual(buckets.map(b => b.id), ['gemini-5h', 'gemini-weekly'])
  })

  it('returns all groups when group is set to all', () => {
    const buckets = normalizeFromStatusLine(
      {
        'claude-5h': { remaining_fraction: 0.5, reset_in_seconds: 3600 },
        'gemini-5h': { remaining_fraction: 0.8, reset_in_seconds: 3600 }
      },
      { modelId: 'gemini-4-helium', group: 'all' }
    )

    assert.equal(buckets.length, 2)
  })

  it('ignores disabled buckets and treats expired reset as 0% used', () => {
    const buckets = normalizeFromStatusLine({
      'gemini-5h': { remaining_fraction: 0.1, reset_in_seconds: -5 },
      'gemini-weekly': { remaining_fraction: 0.5, disabled: true }
    })

    assert.equal(buckets.length, 1)
    assert.equal(buckets[0].hasReset, true)
    assert.equal(buckets[0].percentUsed, 0)
    assert.equal(buckets[0].percentRemaining, 100)
  })

  it('parses agy usage --json output structure', () => {
    const sample = {
      status: 'SUCCESS',
      command: {
        name: 'usage',
        data: {
          groups: [
            {
              name: 'Gemini Models',
              buckets: [
                {
                  id: 'gemini-weekly',
                  window: 'weekly',
                  remaining_fraction: 0.6708,
                  reset_time: '2027-01-04T21:37:32Z'
                }
              ]
            }
          ]
        }
      }
    }

    const groups = normalizeFromUsageCommand(sample, { nowMs: Date.parse('2026-12-28T21:37:32Z') })
    assert.equal(groups.length, 1)
    assert.equal(groups[0].name, 'Gemini Models')
    assert.equal(groups[0].buckets[0].resetInSeconds, 7 * 24 * 3600)
  })

  it('selects visible buckets according to display mode', () => {
    const buckets = normalizeFromStatusLine({
      'gemini-5h': { remaining_fraction: 0.4, reset_in_seconds: 7200 },
      'gemini-weekly': { remaining_fraction: 0.8, reset_in_seconds: 400000 }
    })

    assert.equal(selectVisibleBuckets(buckets, { display: 'both', rotateSeconds: 8 }).length, 2)
    assert.deepEqual(selectVisibleBuckets(buckets, { display: 'session', rotateSeconds: 8 }).map(b => b.kind), ['5h'])
    assert.deepEqual(selectVisibleBuckets(buckets, { display: 'week', rotateSeconds: 8 }).map(b => b.kind), ['weekly'])
    assert.deepEqual(selectVisibleBuckets(buckets, { display: 'rotate', rotateSeconds: 8 }, 0).map(b => b.kind), ['5h'])
    assert.deepEqual(selectVisibleBuckets(buckets, { display: 'rotate', rotateSeconds: 8 }, 8000).map(b => b.kind), ['weekly'])
    assert.equal(selectVisibleBuckets([buckets[1]], { display: 'session', rotateSeconds: 8 }).length, 1)
  })
})
