import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, it } from 'node:test'

import { normalizeRateLimits } from '../scripts/adapters/codex.mjs'

const root = path.resolve(import.meta.dirname, '..')
const read = file => fs.readFileSync(path.resolve(root, file), 'utf8')
const manifest = file => JSON.parse(read(file))
const codex = manifest('.codex-plugin/plugin.json')
const agy = manifest('mcp_config.json')

function environment (t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'sub meter '))
  t.after(() => fs.rmSync(home, { recursive: true, force: true }))
  const bin = process.platform === 'win32'
    ? path.join(home, 'node_modules', '@openai', 'codex', 'bin', 'codex.js')
    : path.join(home, 'codex')
  fs.mkdirSync(path.dirname(bin), { recursive: true })
  fs.copyFileSync(path.join(root, 'tests/fixtures/codex.cjs'), bin)
  fs.chmodSync(bin, 0o755)
  return {
    ...process.env,
    HOME: home,
    USERPROFILE: home,
    CODEX_HOME: path.join(home, 'codex home'),
    AGY_SETTINGS_PATH: path.join(home, 'settings.json'),
    SUB_METER_CONFIG: '',
    SUB_METER_CACHE: path.join(home, 'cache.json'),
    SUB_METER_METRIC: 'used',
    SUB_METER_COLOR: 'always',
    SUB_METER_CELLS: '',
    PATH: `${home}${path.delimiter}${process.env.PATH}`
  }
}

function run (env, args, input = '', cwd = root) {
  const result = spawnSync(process.execPath, args, { env, cwd, input, encoding: 'utf8', timeout: 5000 })
  assert.ifError(result.error)
  assert.doesNotMatch(result.stdout + result.stderr, /private-/)
  return result
}

function rpc (env, server, requests) {
  const args = server.args.map(arg => arg.replace('${PLUGIN_ROOT}', root))
  const input = requests.map(r => JSON.stringify({ jsonrpc: '2.0', ...r })).join('\n') + '\n'
  const result = run(env, args, input, server.cwd ? path.resolve(root, server.cwd) : env.HOME)
  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.stderr, '')
  return result.stdout.trim().split('\n').map(line => JSON.parse(line))
}

describe('Codex rate limits', () => {
  it('deduplicates the legacy view, preserves other limits and converts Unix seconds', () => {
    const limit = {
      limitId: 'codex',
      primary: { usedPercent: 40, windowDurationMins: 300, resetsAt: 1900 },
      secondary: { usedPercent: 70, windowDurationMins: 10080, resetsAt: null }
    }
    const other = { primary: { usedPercent: 12, windowDurationMins: 60 } }
    const groups = normalizeRateLimits({
      rateLimits: limit, rateLimitsByLimitId: { codex: limit, other, empty: {} }
    }, 100000)
    assert.deepEqual(groups.map(g => g.name), ['Codex', 'other'])
    const [session, week] = groups[0].buckets
    assert.equal(session.percentUsed, 40)
    assert.equal(session.resetInSeconds, 1800)
    assert.equal(session.windowSeconds, 18000)
    assert.equal(week.kind, 'weekly')
    assert.equal(week.resetTime, undefined)
    assert.equal(groups[1].buckets[0].label, '60m')
  })

  it('handles a weekly-only primary without inventing a session or a reset', () => {
    const [group] = normalizeRateLimits({
      rateLimits: { primary: { usedPercent: 0, windowDurationMins: 10080 }, secondary: { usedPercent: null } }
    })
    assert.deepEqual(group.buckets.map(b => b.label), ['week'])
    assert.equal(group.buckets[0].hasReset, false)
  })

  it('uses Codex settings without reading or changing the agy cache or settings', t => {
    const env = environment(t)
    const setup = ['scripts/setup.mjs', '--host', 'codex']
    assert.equal(run(env, [...setup, 'install']).status, 1)
    assert.equal(run(env, [...setup, 'set', 'stackWithDefault', 'true']).status, 1)
    assert.equal(run(env, [...setup, 'set', 'cells', '5']).status, 0)
    const args = ['scripts/usage.mjs', '--host', 'codex']
    const text = run(env, [...args, '--no-color'])
    assert.equal(text.status, 0, text.stderr)
    assert.match(text.stdout, /5h [━─┃]{5} 82% ↻ 30m/)
    assert.doesNotMatch(text.stdout, /\x1b/)
    const json = run(env, [...args, '--json'])
    assert.equal(JSON.parse(json.stdout).groups[0].buckets[0].percentUsed, 82)
    assert.equal(json.stderr, '')
    assert.ok(fs.existsSync(path.join(env.CODEX_HOME, 'sub-meter.json')))
    for (const file of [env.AGY_SETTINGS_PATH, env.SUB_METER_CACHE, path.join(env.HOME, '.gemini')]) {
      assert.equal(fs.existsSync(file), false)
    }
  })

  it('keeps stdout empty on failed, empty or malformed host responses', t => {
    const env = environment(t)
    for (const mode of ['error', 'empty', 'invalid']) {
      const result = run({ ...env, TEST_CODEX: mode }, ['scripts/usage.mjs', '--host=codex', '--json'])
      assert.equal(result.status, 1)
      assert.equal(result.stdout, '')
      assert.match(result.stderr, /Codex/)
    }
    assert.equal(run(env, ['scripts/usage.mjs', '--host', 'unknown']).status, 1)
  })
})

describe('plugin discovery', () => {
  it('resolves the marketplace, both manifests, skill and agy hook', () => {
    const [plugin] = manifest('.agents/plugins/marketplace.json').plugins
    assert.equal(plugin.source.source, 'local')
    assert.equal(plugin.policy.installation, 'AVAILABLE')
    assert.equal(path.resolve(root, plugin.source.path), root)
    assert.equal(plugin.name, codex.name)
    const native = manifest('plugin.json')
    assert.equal(codex.name, native.name)
    assert.equal(codex.version, native.version)
    const skill = read(path.join(codex.skills, codex.name, 'SKILL.md'))
    assert.match(skill, /^---\r?\nname: sub-meter\r?\ndescription:/)
    assert.match(skill, /--host codex/)
    assert.match(manifest('hooks.json')['sub-meter-quota-alerts'].PreInvocation[0].command, /hook-warn\.mjs/)
  })

  it('discovers a read-only tool in both mappings without a host login', t => {
    const env = environment(t)
    for (const [name, server] of [['agy', agy.mcpServers.meter], ['codex', codex.mcpServers['sub-meter']]]) {
      assert.equal(server.command, 'node')
      assert.equal(server.args.at(-1), name)
      const replies = rpc(env, server, [
        { id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } },
        { method: 'notifications/initialized' },
        { id: 2, method: 'tools/list' },
        { id: 3, method: 'tools/call', params: { name: 'quota', arguments: { host: 'other' } } }
      ])
      assert.deepEqual(replies.map(r => r.id), [1, 2, 3])
      assert.equal(replies[0].result.protocolVersion, '2025-06-18')
      const [tool] = replies[1].result.tools
      assert.equal(tool.name, 'quota')
      assert.ok(tool.annotations.readOnlyHint)
      assert.equal(replies[2].error.code, -32602)
    }
  })

  it('returns plain text plus scoped JSON on success and a tool error on failure', t => {
    const env = environment(t)
    const call = [{ id: 1, method: 'tools/call', params: { name: 'quota', arguments: {} } }]
    const server = codex.mcpServers['sub-meter']
    const [{ result }] = rpc(env, server, call)
    assert.equal(result.structuredContent.host, 'codex')
    assert.match(result.content[0].text, /82%/)
    assert.doesNotMatch(result.content[0].text, /\x1b/)
    const [failure] = rpc({ ...env, TEST_CODEX: 'error' }, server, call)
    assert.equal(failure.result.isError, true)
    assert.match(failure.result.content[0].text, /codex login/)
  })
})
