import { createInterface } from 'node:readline'

import { selectHost } from './adapters/host.mjs'
import { callQuotaTool, usageTool } from './core/usage.mjs'

const host = selectHost(process.argv.slice(2))
const versions = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']

async function handle (line) {
  let request
  try {
    request = JSON.parse(line)
  } catch {
    return { id: null, error: { code: -32700, message: 'Parse error' } }
  }
  if (request?.jsonrpc !== '2.0' || typeof request.method !== 'string') {
    return { id: null, error: { code: -32600, message: 'Invalid request' } }
  }
  const { id, method, params } = request
  if (id === undefined) return
  switch (method) {
    case 'initialize':
      return {
        id,
        result: {
          protocolVersion: versions.includes(params?.protocolVersion) ? params.protocolVersion : versions[0],
          capabilities: { tools: {} },
          serverInfo: { name: 'sub-meter', version: '0.1.0' }
        }
      }
    case 'ping':
      return { id, result: {} }
    case 'tools/list':
      return { id, result: { tools: [usageTool] } }
    case 'tools/call': {
      const args = params?.arguments
      if (params?.name !== usageTool.name || (args !== undefined &&
        (!args || typeof args !== 'object' || Array.isArray(args) || Object.keys(args).length))) {
        return { id, error: { code: -32602, message: 'Expected quota with no arguments' } }
      }
      return { id, result: await callQuotaTool(host) }
    }
    default:
      return { id, error: { code: -32601, message: 'Method not found' } }
  }
}

for await (const line of createInterface({ input: process.stdin })) {
  const response = await handle(line)
  if (response) process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...response })}\n`)
}
