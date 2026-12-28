# Security Policy

## Scope

Sub Meter for Antigravity runs strictly locally with **zero external dependencies** and **zero network requests**:

- `scripts/sub-meter.mjs` reads JSON piped from Antigravity CLI on `stdin` and prints ANSI text to `stdout`.
- `scripts/setup.mjs` modifies only `~/.gemini/antigravity-cli/settings.json` (with a timestamped `.bak` backup) and `~/.gemini/config/sub-meter.json`.
- `scripts/sub-meter.mjs` caches the latest quota snapshot (no tokens, credentials, or prompts) in `~/.gemini/config/sub-meter-cache.json`.
- `scripts/usage.mjs` invokes `agy usage --json` via `execFileSync` (no shell interpolation).

## Reporting a vulnerability

If you find a security issue, please avoid posting sensitive details in a public issue. Use GitHub's **Security → Report a vulnerability** feature (Private Vulnerability Reporting) on this repository if enabled, or open a minimal issue asking for a private contact channel.
