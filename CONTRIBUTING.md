# Contributing

Contributions, bug reports, and ideas are welcome!

## Local development

Requirements: Node.js `>= 20` and (for plugin validation) Antigravity CLI (`agy`).

```bash
git clone https://github.com/egonzcar/sub-meter-antigravity.git
cd sub-meter-antigravity

# Run unit & integration tests (zero dependencies)
npm test

# Validate plugin manifest, skill, and hooks strictly
npm run validate
```

## Guidelines

- Keep **zero runtime dependencies** (Node.js built-ins only).
- Keep `scripts/sub-meter.mjs` and `scripts/hook-warn.mjs` fast and fail-open (never make network calls in the hot path, always exit `0`).
- Add or update tests under `tests/` when changing quota parsing, rendering, config handling, or alert logic.
- Update both `README.md` and `.github/readme/README.es.md` when adding user-facing options or commands.
- Open a PR against `main` with a clear summary of what changed and why.
