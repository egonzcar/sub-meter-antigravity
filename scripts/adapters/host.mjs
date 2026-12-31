import * as agy from './agy.mjs'
import * as codex from './codex.mjs'

export function selectHost (args) {
  const rest = [...args]
  const isHost = arg => arg === '--host' || arg.startsWith('--host=')
  const index = rest.findIndex(isHost)
  let name = 'agy'
  if (index !== -1) {
    const [flag, value] = rest.splice(index, rest[index] === '--host' ? 2 : 1)
    name = flag === '--host' ? value : flag.slice('--host='.length)
  }
  if (rest.some(isHost)) throw new Error('Specify --host only once.')
  if (name !== 'agy' && name !== 'codex') throw new Error('Expected --host agy or --host codex.')
  return { name, adapter: name === 'codex' ? codex : agy, args: rest }
}
