---
name: sub-meter
description: >-
  Check live OpenAI Codex CLI or Google Antigravity subscription usage,
  quota bars, pace and reset times. Also configure the Antigravity CLI
  status line and threshold alerts. Use for Sub Meter or quota requests.
---

# Sub Meter

Use the bundled `quota` MCP tool with no arguments for the current host.
Show the returned bars, percentages and resets without changing their meaning.
If the tool is unavailable, use the matching command below. Resolve `<plugin-dir>`
two directories above this skill's directory, not from the user's working directory.
Never read authentication files, request tokens, or switch hosts on failure.

## Codex CLI

Run `node "<plugin-dir>/scripts/usage.mjs" --host codex --no-color` for text,
or replace `--no-color` with `--json` for structured data. If no windows are
available, report the error and suggest `/status`. Use `/statusline` for
Codex's own footer. For report configuration use
`node "<plugin-dir>/scripts/setup.mjs" --host codex get` or `set <key> <value>`
with `cells`, `metric`, `showTimeMark` or `color` as defined below.
Do not run Antigravity setup or hooks in Codex.

## Antigravity CLI, App and IDE

Locate the plugin directory (`~/.gemini/config/plugins/sub-meter` when installed
globally, or the repository root if running from a workspace clone).

1. **Show live quota report** (works in CLI, App, and IDE):
   Run `node "<plugin-dir>/scripts/usage.mjs"` and show the result clearly.
   Add `--no-color` when plain text is easier to read, or `--json` for raw data.

2. **Check status line & config**:
   Run `node "<plugin-dir>/scripts/setup.mjs" status`.

3. **Enable persistent auto-start status line (CLI)**:
   Run `node "<plugin-dir>/scripts/setup.mjs" install`.
   Explain that this writes `statusLine` to `~/.gemini/antigravity-cli/settings.json`
   (with an automatic backup) so Sub Meter launches automatically on every new
   `agy` session with no manual invocation.

4. **Disable / uninstall status line**:
   Run `node "<plugin-dir>/scripts/setup.mjs" uninstall`.

5. **Update configuration**:
   Run `node "<plugin-dir>/scripts/setup.mjs" set <key> <value>`.

   Supported keys:
   - `display`: `both` (default) | `rotate` | `session` | `week`
   - `rotateSeconds`: integer `1..3600` (default `8`)
   - `showTimeMark`: `true` (default) | `false`
   - `metric`: `used` (default) | `remaining`
   - `cells`: integer `4..30` (default `10`)
   - `stackWithDefault`: `false` (default) | `true`
   - `color`: `auto` (default) | `always` | `never`
   - `group`: `auto` (default) | `all` | `<family>`
   - `warnAt90`: `true` (default) | `false`
   - `warnAt75`: `false` (default) | `true`

Always keep the response concise and lead with the quota bar or action result.
