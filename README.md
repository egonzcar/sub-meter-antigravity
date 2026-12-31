<p align="center">
  <img src="./assets/logo.svg" alt="Sub Meter" width="112" />
</p>
<p align="center">
  <strong>Subscription usage meter for Google Antigravity and OpenAI Codex CLI.</strong>
</p>
<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/github/license/egonzcar/sub-meter-antigravity?style=flat" alt="MIT License"></a>
  <a href="https://github.com/egonzcar/sub-meter-antigravity/actions/workflows/ci.yml"><img src="https://github.com/egonzcar/sub-meter-antigravity/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/node-%3E%3D20-339933?style=flat&logo=node.js&logoColor=white" alt="Node >= 20">
  <img src="https://img.shields.io/badge/dependencies-0-blue?style=flat" alt="Zero dependencies">
</p>

<p align="center">
  <strong title="English" aria-label="English">🇬🇧</strong> ·
  <a href=".github/readme/README.es.md" title="Español" aria-label="Español">🇪🇸</a>
</p>

---

Check usage, pace and reset countdowns with `/sub-meter` in Antigravity or
`$sub-meter:sub-meter` in Codex. Both plugins expose a read-only `quota` MCP
tool. Antigravity CLI also supports an always-on custom footer:

```text
plan · Gemini Helium · ctx 14%              5h ━━━━━━──── 58% ↻ 2h 10m  |  week ━━━─┃───── 33% ↻ 6d 23h
```

On plans with a single weekly bucket (Free / Plus / Starter), it automatically renders only the available window:

```text
Gemini Helium · ctx 14%                                                     week ━━━─┃───── 33% ↻ 6d 23h
```

## Antigravity features

- **Always on across sessions:** Persists in `~/.gemini/antigravity-cli/settings.json` so every time you close and reopen `agy`, Sub Meter is already running automatically.
- **Instant startup display:** Caches the last quota snapshot locally (per account email) so the bar appears immediately on launch.
- **5-hour & weekly windows:** Shows both side by side (`both`, default), rotating (`rotate`), or fixed (`session` / `week`). Automatically handles single-bucket plans and multiple model families (`gemini-*`, `claude-*`, etc.).
- **Pace marker (`┃`):** Marks how much of the current window has elapsed. Past the mark (`━┃━━━`) means you are burning quota faster than time; short of it (`━━─┃─`) means you have room to spare.
- **Threshold alerts (`hooks.json`):** Zero-token inline notices (`metadata.user_markdown`) once per threshold per reset window:
  - **90% alert enabled by default** (`warnAt90: true`)
  - **75% alert optional / off by default** (`warnAt75: false`)
- **Responsive shrinking:** Adapts to `terminal_width` — drops the bar, then the reset countdown, then hides cleanly instead of wrapping the footer line.
- **Color thresholds:** Green `< 75%`, yellow `75–89%`, red `>= 90%` (respects `NO_COLOR`).
- **Zero dependencies:** Pure Node.js ESM (`>= 20`), works on Windows, macOS, and Linux.
- **`/sub-meter` skill:** Works in Antigravity CLI, App, and IDE to inspect live usage via `agy usage --json` or adjust settings.

## Install

Use Node.js `>= 20` and the CLI for your host on `PATH`. No `npm install`
is needed. Start with a clean checkout: Codex copies the plugin directory
into its cache.

```bash
git clone https://github.com/egonzcar/sub-meter-antigravity.git
cd sub-meter-antigravity
```

### OpenAI Codex CLI

Use a Codex release with `plugin add` and `app-server` (tested with 0.180.0).
Sign in with `codex login` using a ChatGPT account that reports usage limits.

```bash
codex plugin marketplace add .
codex plugin add sub-meter@sub-meter-tools
codex mcp list
```

Open a new `codex` session and invoke `$sub-meter:sub-meter` or ask
“Show my Codex quota with Sub Meter”. The plugin registers its own local
stdio server. No `config.toml` edit, `AGENTS.md` change, API key or
`bearer_token_env_var` is needed. Keep the local marketplace checkout for updates.

```bash
node scripts/usage.mjs --host codex --no-color
node scripts/usage.mjs --host codex --json
node scripts/setup.mjs --host codex set metric remaining
node scripts/setup.mjs --host codex get
```

Codex uses `account/rateLimits/read` over `codex app-server` stdio, not
Antigravity or session logs. API-key accounts may not publish subscription
windows. If the read fails, check `codex login status` and `/status`; Sub Meter
does not substitute another host's quota. Codex supports built-in footer items
via `/statusline`, not the custom `agy` status command or `PreInvocation`
alerts. Sub Meter bars in Codex are on demand.

To uninstall:

```bash
codex plugin remove sub-meter@sub-meter-tools
codex plugin marketplace remove sub-meter-tools
```

### Google Antigravity CLI / App

```bash
# 1. Install the skill, local MCP server and threshold alert hook
agy plugin install .

# 2. Optional, CLI only: enable the persistent status line (backs up settings.json)
npm run setup
```

After setup, open a new `agy` session — Sub Meter starts automatically every time with no manual invocation.

The App and IDE can use `/sub-meter` without the CLI footer. Live readings
require a signed-in `agy` on the host's `PATH`. To uninstall:

```bash
node ~/.gemini/config/plugins/sub-meter/scripts/setup.mjs uninstall
agy plugin uninstall sub-meter
```

## Configuration

Antigravity uses `~/.gemini/config/sub-meter.json`. Codex uses
`$CODEX_HOME/sub-meter.json` (default `~/.codex/sub-meter.json`) and supports
`cells`, `showTimeMark`, `metric` and `color` for reports. MCP always returns
plain text plus structured JSON. `SUB_METER_CONFIG` overrides the file path;
the environment values below override file settings. Restart the host after
changing its environment.

```bash
node ~/.gemini/config/plugins/sub-meter/scripts/setup.mjs set display rotate
node ~/.gemini/config/plugins/sub-meter/scripts/setup.mjs set warnAt75 true
node ~/.gemini/config/plugins/sub-meter/scripts/setup.mjs set warnAt90 false
node ~/.gemini/config/plugins/sub-meter/scripts/setup.mjs get
```

| Key | Env var | Default | Values |
| :--- | :--- | :--- | :--- |
| `display` | `SUB_METER_DISPLAY` | `"both"` | `"both"`, `"rotate"`, `"session"`, `"week"` |
| `rotateSeconds` | `SUB_METER_ROTATE_SECONDS` | `8` | `1`–`3600` |
| `showTimeMark` | `SUB_METER_SHOW_TIME_MARK` | `true` | `true`, `false` |
| `metric` | `SUB_METER_METRIC` | `"used"` | `"used"`, `"remaining"` |
| `cells` | `SUB_METER_CELLS` | `10` | `4`–`30` |
| `stackWithDefault` | `SUB_METER_STACK_WITH_DEFAULT` | `false` | `true`, `false` |
| `color` | `SUB_METER_COLOR` | `"auto"` | `"auto"`, `"always"`, `"never"` |
| `group` | `SUB_METER_GROUP` | `"auto"` | `"auto"`, `"all"`, or family name (e.g. `"gemini"`) |
| `warnAt90` | `SUB_METER_WARN_AT_90` | `true` | `true`, `false` |
| `warnAt75` | `SUB_METER_WARN_AT_75` | `false` | `true`, `false` |

> Changing `stackWithDefault` via `setup.mjs set` also syncs `stack_with_default` inside `~/.gemini/antigravity-cli/settings.json`.

## Live Quota Command

Use `--host agy` (default) or `--host codex` from the checkout:

```bash
npm run usage
# or plain text / JSON:
node scripts/usage.mjs --no-color
node scripts/usage.mjs --json
node scripts/usage.mjs --host agy --normalized
node scripts/usage.mjs --host codex --normalized
```

`--normalized` gives both hosts the same `{host, groups}` JSON structure.
`--json` preserves the original raw `agy` response; for Codex it returns
normalized quota only. Reports go to stdout (exit `0`), failures to stderr
(exit `1`). The Antigravity footer and hook still fail open.

## Differences vs Claude Code Sub Meter

| Aspect | Claude Code (`midudev/better-claude`) | Antigravity (`sub-meter-antigravity`) |
| :--- | :--- | :--- |
| Footer integration | `ui.render` JSX hook (`register.tsx`) | Native `statusLine` command (`stdin` JSON → `stdout` ANSI) |
| Idle refresh timer | `$.clock.every(8000)` | Runs on CLI state updates (max every 300ms); no idle push timer, so `both` is the default |
| Quota field | `percentUsed` | `remaining_fraction` (converted to `% used` by default; switchable via `metric: "remaining"`) |
| Plan buckets | `5h` and `weekly` | Handles `weekly`-only plans, `5h` + `weekly`, and multiple model families |
| Alerts | Visual bar color only | Visual bar color **+** optional `PreInvocation` inline alerts (90% on, 75% off by default) |
| Desktop app | Disabled (Desktop shows usage natively) | Status line is CLI-only (App shows usage natively); `/sub-meter` skill works everywhere |

## Development

```bash
npm test
npm run validate
npm run status
```

See [CHANGELOG.md](CHANGELOG.md), [CONTRIBUTING.md](CONTRIBUTING.md), and [SECURITY.md](SECURITY.md) for more details.

## Credits & License

MIT © 2026 Ernesto Gonzalez.

Inspired by and adapted from **[Sub Meter](https://github.com/midudev/better-claude/tree/main/plugins/sub-meter)** © 2026 Miguel Ángel Durán (`midudev`).
