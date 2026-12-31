# Security Policy

## Scope

Sub Meter runs locally with **zero external dependencies**. Live quota reads
use the signed-in host CLI, which may contact its provider. The plugin does not
read credential files, run model turns, or configure remote MCP endpoints.

- `scripts/sub-meter.mjs` reads JSON piped from Antigravity CLI on `stdin` and prints ANSI text to `stdout`.
- Antigravity setup modifies `~/.gemini/antigravity-cli/settings.json` (with a timestamped `.bak` backup) and `~/.gemini/config/sub-meter.json`.
- `scripts/sub-meter.mjs` caches the latest quota snapshot (no tokens, credentials, or prompts) in `~/.gemini/config/sub-meter-cache.json`.
- `scripts/usage.mjs` invokes `agy usage --json` or requests `account/rateLimits/read` from `codex app-server` over stdio without a shell. Legacy `agy --json` output can include host metadata; use `--normalized` for quota only.
- `scripts/mcp.mjs` exposes only `quota` with no arguments. The installed manifest fixes the host. MCP calls never update the Antigravity quota cache or settings. The report is returned to the calling client.
- `scripts/setup.mjs --host codex set` writes only `$CODEX_HOME/sub-meter.json` (default `~/.codex/sub-meter.json`). `SUB_METER_CONFIG` overrides either host's config path. No Codex sandbox, approval or authentication settings are changed.

## Reporting a vulnerability

If you find a security issue, please avoid posting sensitive details in a public issue. Use GitHub's **Security → Report a vulnerability** feature (Private Vulnerability Reporting) on this repository if enabled, or open a minimal issue asking for a private contact channel.
