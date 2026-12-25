# Changelog

All notable changes to this project are documented in this file.

The format is based on Keep a Changelog.

## [Unreleased]

### Added
- `scripts/setup.mjs` to report Node/Git/npx readiness, provider CLI status, and login commands. `--warmup` pre-downloads common npx CLIs.
- `check-clis.mjs --all` (default) to check every supported provider and return `ready`, `needsLogin`, and `missing` summaries.

### Changed
- The freeship skill and `/freeship` prompt now run a readiness check first, prefer providers the user asked for or already has authenticated, and do not stop when another ready $0 provider can deploy the project.
- Provider docs now cover Vercel and Netlify and list them in the selection matrix.
- README setup and workflow docs explain first-time setup and readiness checks.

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
