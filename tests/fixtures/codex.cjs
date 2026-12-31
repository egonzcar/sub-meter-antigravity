#!/usr/bin/env node
const assert = require('node:assert/strict')
const { createInterface } = require('node:readline')

assert.deepEqual(process.argv.slice(2), ['app-server', '--listen', 'stdio://'])
const send = message => console.log(JSON.stringify(message))
let initialized = false
createInterface({ input: process.stdin }).on('line', line => {
  const { method, id } = JSON.parse(line)
  if (method === 'initialize') {
    send({ id, result: { userAgent: 'test' } })
    send({ method: 'unrelated/notification', params: {} })
  } else if (method === 'initialized') {
    initialized = true
  } else {
    assert.ok(initialized)
    assert.equal(method, 'account/rateLimits/read')
    console.error('private-diagnostic')
    if (process.env.TEST_CODEX === 'invalid') return console.log('private-invalid')
    if (process.env.TEST_CODEX === 'error') return send({ id, error: { message: 'private-error' } })
    if (process.env.TEST_CODEX === 'empty') return send({ id, result: { rateLimits: {} } })
    send({
      id,
      result: {
        accountId: 'private-account',
        rateLimits: {
          primary: { usedPercent: 82, windowDurationMins: 300, resetsAt: Math.floor(Date.now() / 1000) + 1800 }
        }
      }
    })
  }
})
