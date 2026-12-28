---
name: sub-meter
description: >-
  Check your live Google Antigravity subscription quota with visual bars,
  pace marker, and reset countdowns, or configure the persistent Sub Meter
  CLI status line and threshold alerts (90% enabled by default, 75% optional).
  Use when the user asks about their Antigravity quota, usage limits, reset
  times, or invokes /sub-meter.
---

# Sub Meter

Inspect live Antigravity quota usage and manage the persistent CLI `statusLine`
and threshold alerts.

## Actions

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
