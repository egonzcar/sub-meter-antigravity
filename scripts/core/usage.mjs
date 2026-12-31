import { loadConfig, shouldUseColor } from './config.mjs'
import { renderUsageReport } from './render.mjs'

export const usageTool = {
  name: 'quota',
  description: 'Read current subscription quota windows, usage percentages and reset times for this host.',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  annotations: { readOnlyHint: true, destructiveHint: false }
}

export async function getUsage ({ name, adapter }, { cache = false, color = false } = {}) {
  const config = loadConfig(process.env, adapter.getConfigPath())
  const { groups, raw } = await adapter.readUsage({ cache })
  const text = renderUsageReport(groups, config, { useColor: color && shouldUseColor(config) })
  return { text, data: { host: name, groups }, raw }
}

export async function callQuotaTool (host) {
  try {
    const { text, data } = await getUsage(host)
    return { content: [{ type: 'text', text }], structuredContent: data }
  } catch (error) {
    return { isError: true, content: [{ type: 'text', text: error.message }] }
  }
}
