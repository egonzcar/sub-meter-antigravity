# Contributing

Contributions, bug reports, and ideas are welcome!

## Local development

Node.js `>= 20` is enough for the test suite. Strict Antigravity validation
requires `agy`. For live checks, sign in to the CLI you are testing.

```bash
git clone https://github.com/egonzcar/sub-meter-antigravity.git
cd sub-meter-antigravity

# Run unit & integration tests (zero dependencies)
npm test

# Validate the Antigravity manifest, skill, MCP mapping and hook
npm run validate

# Check the same quota format with either installed host
node scripts/usage.mjs --host agy --normalized
node scripts/usage.mjs --host codex --normalized
```

Use the [installation instructions](README.md#install) to check skill and
MCP discovery in a new host session. Codex support is on `main`, not in `v0.1.0`.

## Guidelines

- Keep shared quota, rendering and tool logic in `scripts/core/` and CLI-specific translations in `scripts/adapters/`.
- Keep **zero runtime dependencies** (Node.js built-ins only).
- Keep `scripts/sub-meter.mjs` and `scripts/hook-warn.mjs` fast and fail-open (never make network calls in the hot path, always exit `0`).
- Add or update tests under `tests/` when changing quota parsing, rendering, config handling, or alert logic.
- Update both `README.md` and `.github/readme/README.es.md` when adding user-facing options or commands.
- Open a PR against `main` with a clear summary of what changed and why.
