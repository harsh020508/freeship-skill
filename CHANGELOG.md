# Changelog

All notable changes to this project are documented in this file.

The format is based on Keep a Changelog.

## [Unreleased]

## [0.1.0] - 2026-12-24

### Added
- Initial release of `freeship-skill`.
- `/freeship` prompt command and the freeship skill for autonomous $0 deployments.
- Helper scripts: scan, CLI/auth check, secret piping, deploy state, and production verification.
- Pi guard extension with command risk checks and secret redaction.
- Test suite and fixture projects.
- `skills/freeship/references/other-platforms.md` for Render, Fly.io, Railway, and Koyeb fallback paths.
- `verify-prod.mjs` options: `--health-path`, `--skip-auth`, and `--skip-crud`.
- `check-clis.mjs` support for `render`, `fly`, `railway`, and `koyeb`.
- `scan-project.mjs` detection for Cloudflare Pages Functions, Wrangler config, and more env var patterns.

### Fixed
- `verify-prod.mjs` handles MSYS path rewriting for URL path arguments on Windows.
