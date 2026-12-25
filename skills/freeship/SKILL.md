---
name: freeship
description: Autonomous $0 end-to-end deployment for web, API, and full-stack projects. Detects stack, picks free providers (default Cloudflare + Supabase), provisions via official CLIs, wires env vars/CORS/auth callbacks, implements missing auth, runs migrations/seeds, deploys, fixes failures, verifies production, and returns a report. Use /freeship.
license: MIT
compatibility: Node.js >= 20, Git, and provider CLIs (wrangler, supabase, vercel, netlify, gh, railway; auto-resolved via npx when not globally installed). Works with Pi, Claude Code, Codex, Cursor, Windsurf, and any Agent Skills-compatible agent.
---

# freeship skill

Deploy a project to production for $0. Input: a project path.

## Hard invariants

1. **$0 only.** Use free tiers only. Do not use paid plans, add-ons, APIs, or domains. Do not use trials that require a credit card. Users can sign up with free Google or GitHub accounts. Try the free, no-card path first. Stop only if the platform blocks $0 deployment. Verify current free-tier limits and terms before provisioning. If $0 is not possible, stop and report the blocker and free alternatives.
2. **No secret exposure.** Never print secret values. Never commit secrets or write production secrets into tracked files. Generate secrets in process with `node:crypto` and pass them to provider secret stores with `scripts/pipe-secret.mjs`.
3. **Destructive gate.** For a fresh or empty database, run migrations and seeds automatically. For an existing database with data, or for `--teardown`, stop and require explicit confirmation before any destructive SQL (`DROP`, `TRUNCATE`, `ALTER ... DROP`, mass unfiltered `DELETE`, or reset).
4. **Scope isolation.** Change files only inside the target path. Store deploy state only under `~/.freeship/deployments/` (or `FREESHIP_STATE_DIR`).
5. **3-strike limit.** Stop after 3 repeated failures on the same phase or root cause. Keep state and resource IDs for resume or `--teardown`.
6. **Idempotent runs.** On rerun, load state, reuse resources, apply only changes, redeploy, and verify again.

## Inputs and flags

- Target: first non-flag argument. Default: `.`.
- `--plan`: scan, select providers, verify limits, and print the full plan. Make no changes.
- `--verify-only`: load URLs from state and run Phase 8 only.
- `--teardown`: list tracked resources from state and require explicit confirmation before deleting them.

## Setup (first time / when tools are missing)

Run `node <skill>/scripts/setup.mjs` (or `--warmup` to pre-download common npx CLIs). It reports what is ready and prints exact login commands. Ask the user to run only the login commands for providers they want; then continue. Do not skip deploy because a different provider is missing.

## Scripts

`<skill>` is this skill's directory (the folder that contains this `SKILL.md`). Run these commands from any working directory.

- `node <skill>/scripts/setup.mjs` checks Node/Git/npx and shows which provider CLIs are ready, which need login, and exact login commands. Add `--warmup` to pre-download common npx CLIs.
- `node <skill>/scripts/scan-project.mjs <target>` returns a JSON scan. It does not read `.env` values.
- `node <skill>/scripts/check-clis.mjs --all` returns JSON readiness for every supported provider (`ready`, `needsLogin`, `missing`) plus tool versions. Use `--required wrangler,supabase,...` to limit the check.
- `node <skill>/scripts/pipe-secret.mjs --provider <p> --key <K> --target <ref> --generate hex:32` sets a secret and returns redacted JSON.
- `node <skill>/scripts/state.mjs <get|set|add-resource|remove-resource|clear> <target> [--json ...]` reads or writes local deploy state.
- `node <skill>/scripts/verify-prod.mjs --url <url> [--api-url ... --health-path ... --protected-path ... --register-path ... --login-path ... --crud-path ... --cleanup-cmd ...] [--skip-auth] [--skip-crud]` returns JSON pass/fail.

## Phase 1. Scan and check resume state

Run `scan-project.mjs` and `state.mjs get`. Never read `.env` values. Read only key names from `.env.example` files.

Find the package manager, frameworks, frontend and backend shape, database and ORM, storage, auth state, env key names, build and test scripts, output directory, and Workers or edge risks. If state exists, resume and reuse recorded resources.

## Phase 2. Select $0 providers and verify limits

Load `references/detection-and-matrix.md`.

Run `node <skill>/scripts/check-clis.mjs --all` first. Use its `summary.ready` and per-provider status as ground truth.

Provider choice order:
1. **User request wins.** If the user named a provider (Vercel, Render, Netlify, Cloudflare, Supabase, Fly, Railway, Koyeb, GitHub Pages), use it when a $0 path exists.
2. **Ready providers win.** If a supported provider CLI is already installed and authenticated, prefer it over one that needs setup.
3. **Default.** Cloudflare Pages/Workers + Supabase when compatible. Prefer a single origin (Cloudflare Workers with Static Assets, or Pages with Pages Functions) when the app uses cookie auth.

Do not say "can't deploy" when a supported provider is installed and authenticated. If the default pair is not ready but another supported ready provider fits, switch to it and say so in the report.

Verify current free-tier limits and terms on the provider pricing pages. Check the Supabase 2-project free cap before provisioning. If the cap is full, use a fallback from `references/supabase.md` (D1, Neon, Turso, or an existing schema namespace with confirmation).

If a non-default host is needed, load `references/other-platforms.md`.

If `--plan` is set, print the resource plan, env names, commands, and CLI readiness, then stop.

## Phase 3. Resolve CLIs and reuse auth

Use the `check-clis.mjs --all` result. Reuse logged-in sessions.

- If a required CLI is already installed and authenticated: use it.
- If a CLI is missing but `npx` is available and the provider has an npm package (wrangler, supabase, vercel, netlify-cli, @railway/cli): run it via `npx -y <pkg> ...`.
- If a CLI is not authenticated: run its login command once (`wrangler login`, `supabase login`, `vercel login`, `netlify login`, `gh auth login`, `railway login`, `flyctl auth login`, or provider token setup), then rerun `check-clis.mjs --required <needed>` and continue.
- If Node/npm/npx/git is missing, report the missing prerequisite and stop (cannot deploy safely without them).

Never claim a tool is unavailable until `check-clis.mjs --all` (or a direct `--version`/auth check) shows it unavailable. If the user says a CLI works, trust but verify with the check and use it.

## Phase 4. Provision, store secrets, and wire URLs

Load `references/cloudflare.md` and `references/supabase.md` as needed. Name resources `<slug>-<short-hash>`. Save every resource ID to state right after creation.

- **Pass 1 (backend and data):** provision the database, storage, auth, and backend first to get real URLs and keys.
- **Secrets:** generate required secrets with `pipe-secret.mjs` and store them in provider secret stores. Never print or commit them.
- **Pass 2 (wiring):** inject backend public URLs and anon keys into the frontend build, deploy the frontend, then set backend CORS, auth site URL, redirect URLs, and cookie attributes (`Secure`, `HttpOnly`, `SameSite`) for the live frontend origin.

## Phase 5. Add missing auth

If the scan shows user-owned data, accounts, or protected routes but auth is missing, stubbed, or insecure, load `references/auth-scaffolding.md`.

Implement register, login, logout, session or token validation, protected-route checks, and database row-level security policies. Use Supabase Auth when Supabase is selected.

## Phase 6. Run migrations and seeds

Check whether the remote database is fresh or already has data. For a fresh database, generate missing migrations from the schema or ORM, push them, enable and verify RLS, and run idempotent seeds (`ON CONFLICT DO NOTHING` or upsert).

For an existing database with data, inspect pending SQL. If the SQL is destructive, stop and require explicit confirmation. Record migration and seed status in state.

## Phase 7. Build, deploy, fix, and retry

Install dependencies, run the build and existing tests, and deploy with the official CLI.

On failure, capture logs (`wrangler tail`, deploy logs, or stderr), find the root cause, apply the smallest fix, and redeploy. Track failure signatures. Stop after 3 repeats on the same phase or error. Keep resource IDs in state so the user can resume or run `--teardown`.

## Phase 8. Verify production and clean up

Run `verify-prod.mjs` with live URLs and app-specific paths. Verify:

- the app loads (200, no server error signatures)
- an unauthenticated request to a protected route is blocked (401, 403, or RLS)
- throwaway register and login work
- an authenticated protected request returns 2xx
- a database write persists and reads back
- throwaway users and records are removed

If a check fails, return to Phase 7 and follow the 3-strike limit. If `--verify-only` is set, run only this phase.

Adapt checks to the app:

- static or no-auth app: `--skip-auth --skip-crud`, and add `--health-path <api-path>` when an API exists
- API without auth: `--skip-auth --skip-crud`
- app with auth and database: use the default checks

## Phase 9. Print the final report

Follow `references/verification-and-report.md`. Include:

- live URLs
- provisioned services (Name, Provider, Free Plan, Region, Resource ID)
- configured environment variable names (never values)
- auth and callback URLs
- migration and seed status
- fixes applied
- verification pass/fail matrix, including cleanup
- free-tier caveats (for example, Supabase pauses after 7 days of inactivity) and remaining blockers

## Pause rules

Pause only for these cases:

1. A required CLI is not logged in. Run its login command once, then continue.
2. The run needs a destructive migration on an existing database with data, or the user asked for `--teardown`. Get explicit confirmation.
3. The project cannot be hosted for $0 without billing or a card, or the 3-strike limit is reached. Stop and report the blocker.
