# Changelog

All notable changes to **Sub Meter for Antigravity** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-28

### Added
- Native Antigravity plugin manifest (`plugin.json`), square icon (`assets/logo.svg`), and `/sub-meter` skill (`skills/sub-meter/SKILL.md`).
- Zero-dependency Node.js ESM `statusLine` renderer (`scripts/sub-meter.mjs`) with right-aligned bars, ANSI thresholds (green `< 75%`, yellow `75–89%`, red `>= 90%`), pace marker (`┃`), reset countdown (`↻`), and responsive width shrinking.
- Persistent setup utility (`scripts/setup.mjs`) configuring `~/.gemini/antigravity-cli/settings.json` with automatic timestamped backup so Sub Meter launches on every new `agy` session.
- Local per-account quota cache (`sub-meter-cache.json`) for instant display at startup and zero-network alert evaluation.
- `PreInvocation` threshold alert hook (`hooks.json` + `scripts/hook-warn.mjs`) emitting zero-token `metadata.user_markdown` notices once per window reset (`warnAt90: true` by default, `warnAt75: false` optional).
- Live quota CLI command (`scripts/usage.mjs`) built on `agy usage --json`.
- Bilingual documentation (`README.md` in English and `.github/readme/README.es.md` in Spanish).
- Unit and integration test suite using `node:test` (17 tests).
- Cross-platform GitHub Actions CI workflow (Ubuntu, macOS, Windows · Node 20 & 22).

[0.1.0]: https://github.com/egonzcar/sub-meter-antigravity/releases/tag/v0.1.0
