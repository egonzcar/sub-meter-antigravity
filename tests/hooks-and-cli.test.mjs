import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, it } from 'node:test'

import { evaluateAlerts } from '../scripts/core/alerts.mjs'
import { DEFAULT_CONFIG } from '../scripts/core/config.mjs'
import { normalizeFromStatusLine } from '../scripts/adapters/agy.mjs'

const ROOT = path.resolve(import.meta.dirname, '..')
const METER_SCRIPT = path.join(ROOT, 'scripts', 'sub-meter.mjs')
const HOOK_SCRIPT = path.join(ROOT, 'scripts', 'hook-warn.mjs')
const SETUP_SCRIPT = path.join(ROOT, 'scripts', 'setup.mjs')

function makeTempEnv () {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sub-meter-test-'))
  return {
    dir,
    env: {
      ...process.env,
      SUB_METER_CONFIG: path.join(dir, 'sub-meter.json'),
      SUB_METER_CACHE: path.join(dir, 'sub-meter-cache.json'),
      AGY_SETTINGS_PATH: path.join(dir, 'settings.json'),
      NO_COLOR: '1'
    }
  }
}

describe('CLI integration & alerts', () => {
  it('evaluates default 90% alert and optional 75% alert with debounce', () => {
    const b80 = normalizeFromStatusLine({
      'gemini-5h': { remaining_fraction: 0.2, reset_in_seconds: 3600, reset_time: '2026-12-29T00:00:00Z' }
    })
    const b92 = normalizeFromStatusLine({
      'gemini-5h': { remaining_fraction: 0.08, reset_in_seconds: 1800, reset_time: '2026-12-29T00:00:00Z' }
    })

    // At 80% with defaults (warnAt90: true, warnAt75: false): no alert.
    assert.equal(evaluateAlerts(b80, DEFAULT_CONFIG, {}).alerts.length, 0)

    // At 80% with warnAt75 enabled: alerts once, then debounces.
    const warn75First = evaluateAlerts(b80, { ...DEFAULT_CONFIG, warnAt75: true }, {})
    assert.equal(warn75First.alerts.length, 1)
    assert.match(warn75First.alerts[0], /80% used/)
    assert.equal(evaluateAlerts(b80, { ...DEFAULT_CONFIG, warnAt75: true }, warn75First.nextState).alerts.length, 0)

    // Crossing from 75% -> 92% escalates and alerts once.
    const escalated = evaluateAlerts(b92, { ...DEFAULT_CONFIG, warnAt75: true }, warn75First.nextState)
    assert.equal(escalated.alerts.length, 1)
    assert.match(escalated.alerts[0], /92% used/)
    assert.equal(evaluateAlerts(b92, { ...DEFAULT_CONFIG, warnAt75: true }, escalated.nextState).alerts.length, 0)
  })

  it('runs sub-meter.mjs, caches quota, and feeds hook-warn.mjs with zero-token user_markdown', () => {
    const { dir, env } = makeTempEnv()
    try {
      const payload = JSON.stringify({
        email: 'dev@example.com',
        model: { id: 'gemini-4-helium', display_name: 'Gemini Helium' },
        context_window: { used_percentage: 20 },
        terminal_width: 100,
        quota: {
          'gemini-5h': {
            remaining_fraction: 0.08,
            reset_in_seconds: 1800,
            reset_time: '2026-12-29T03:00:00Z'
          }
        }
      })

      const out = execFileSync(process.execPath, [METER_SCRIPT], { input: payload, encoding: 'utf8', env })
      assert.match(out, /Gemini Helium · ctx 20%/)
      assert.match(out, /5h [━─┃]{10} 92% ↻ 30m/)
      assert.equal(fs.existsSync(env.SUB_METER_CACHE), true)

      const artifactDir = path.join(dir, 'artifacts')
      const hookInput = JSON.stringify({
        conversationId: 'conv-1',
        invocationNum: 0,
        modelName: 'gemini-4-helium',
        artifactDirectoryPath: artifactDir
      })

      const hookFirst = JSON.parse(execFileSync(process.execPath, [HOOK_SCRIPT], { input: hookInput, encoding: 'utf8', env }))
      assert.equal(hookFirst.injectSteps.length, 1)
      assert.equal(hookFirst.injectSteps[0].systemMessage.systemMessage, '')
      assert.match(hookFirst.injectSteps[0].systemMessage.metadata.user_markdown, /92% used/)

      // Same turn / same window should be debounced.
      const hookSecond = JSON.parse(execFileSync(process.execPath, [HOOK_SCRIPT], { input: hookInput, encoding: 'utf8', env }))
      assert.deepEqual(hookSecond, {})

      // Non-zero invocationNum must skip immediately.
      const hookFollowup = JSON.parse(execFileSync(process.execPath, [HOOK_SCRIPT], {
        input: JSON.stringify({ conversationId: 'conv-2', invocationNum: 1, modelName: 'gemini-4-helium', artifactDirectoryPath: artifactDir }),
        encoding: 'utf8',
        env
      }))
      assert.deepEqual(hookFollowup, {})
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('installs, updates config, and uninstalls cleanly via setup.mjs', () => {
    const { dir, env } = makeTempEnv()
    try {
      execFileSync(process.execPath, [SETUP_SCRIPT, 'install', '--source=local', '--no-backup'], { encoding: 'utf8', env })
      const settings = JSON.parse(fs.readFileSync(env.AGY_SETTINGS_PATH, 'utf8'))
      assert.equal(settings.statusLine.type, 'command')
      assert.equal(settings.statusLine.enabled, true)
      assert.equal(settings.statusLine.stack_with_default, false)

      execFileSync(process.execPath, [SETUP_SCRIPT, 'set', 'stackWithDefault', 'true'], { encoding: 'utf8', env })
      const updatedSettings = JSON.parse(fs.readFileSync(env.AGY_SETTINGS_PATH, 'utf8'))
      assert.equal(updatedSettings.statusLine.stack_with_default, true)

      execFileSync(process.execPath, [SETUP_SCRIPT, 'uninstall'], { encoding: 'utf8', env })
      const afterUninstall = JSON.parse(fs.readFileSync(env.AGY_SETTINGS_PATH, 'utf8'))
      assert.equal(afterUninstall.statusLine, undefined)
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('fails open cleanly on empty or malformed stdin', () => {
    const { dir, env } = makeTempEnv()
    try {
      const out = execFileSync(process.execPath, [METER_SCRIPT], { input: '{invalid json', encoding: 'utf8', env })
      assert.equal(out, '')
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('runs installed setup through a linked plugin directory', t => {
    const { dir, env } = makeTempEnv()
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
    const link = path.join(dir, 'installed plugin')
    fs.symlinkSync(ROOT, link, 'junction')
    const script = path.join(link, 'scripts', 'setup.mjs')
    const out = execFileSync(process.execPath, [script, 'status'], { encoding: 'utf8', env })
    assert.equal(JSON.parse(out).settingsPath, env.AGY_SETTINGS_PATH)
  })
})
