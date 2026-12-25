# freeship skill

The freeship skill deploys a web project to production on free infrastructure.

It scans the project, picks free providers, provisions resources with official CLIs, wires environment variables and auth callbacks, runs migrations, deploys, verifies the live app, and prints a report.

The skill lives in `skills/freeship/`. The scripts are Node.js helpers with no npm dependencies.

## Safety

- **$0 only.** Use free tiers only. No paid plans, paid APIs, paid domains, or trials that require a credit card.
- **No secret exposure.** The scripts do not print secret values and do not write production secrets into tracked files. `skills/freeship/scripts/pipe-secret.mjs` generates secrets in process and passes them to provider CLIs through stdin or a temp env file that it deletes.
- **Confirmation before destructive actions.** For a fresh database, the freeship skill runs migrations automatically. For an existing database with destructive SQL, or for `--teardown`, it stops and asks for explicit confirmation.
- **Read-only plan mode.** `--plan` scans the project, checks provider choices, and prints the plan. It makes no cloud or project changes.
- **Scoped writes.** The agent changes only the target project. It stores deploy state in `~/.freeship/deployments/` (override with `FREESHIP_STATE_DIR`).

## Supported agents

- Pi (`/freeship` command and extension guard)
- Claude Code
- Codex CLI
- Cursor
- Windsurf
- GitHub Copilot coding agent
- Gemini CLI, Amp, and other agents that support Agent Skills

Any agent that can read `SKILL.md` and run shell commands can use the freeship skill.

## Install

### Pi

```bash
pi install npm:freeship-skill
# or
pi install git:github.com/harsh020508/freeship-skill
# local checkout
pi -e .
```

### Setup (recommended)

Run once after install to see what's ready and get login commands:

```bash
node skills/freeship/scripts/setup.mjs
# optional: pre-download common CLIs (wrangler, supabase, vercel, netlify, railway)
node skills/freeship/scripts/setup.mjs --warmup
```

The setup script checks Node/Git/npx and every supported provider (Cloudflare/wrangler, Supabase, Vercel, Netlify, GitHub, Render, Fly, Railway, Koyeb). It prints which ones are ready to deploy now and the exact login command for the ones you want. It does not log in for you and does not install global packages.

### Claude Code

Copy the skill into a Claude skills directory:

```bash
# project-local
mkdir -p .claude/skills
cp -r /path/to/freeship-skill/skills/freeship .claude/skills/freeship

# or personal
mkdir -p ~/.claude/skills
cp -r /path/to/freeship-skill/skills/freeship ~/.claude/skills/freeship
```

Then ask Claude: `Use the freeship skill to deploy this project.`

### Codex CLI

```bash
mkdir -p ~/.codex/skills
cp -r /path/to/freeship-skill/skills/freeship ~/.codex/skills/freeship
```

Or install with the Agent Skills installer:

```bash
npx skills add harsh020508/freeship-skill
```

### Cursor, Windsurf, and other agents

```bash
npx skills add harsh020508/freeship-skill
```

You can also point the agent at `skills/freeship/SKILL.md` and tell it to follow that file.

### Manual setup

1. Give the agent the file `skills/freeship/SKILL.md`.
2. Tell it: `Follow the freeship skill. Target: <path>. Flags: --plan, --verify-only, or --teardown (optional).`
3. The agent runs the Node scripts in `skills/freeship/scripts/`.

## Use

Pi:

```text
/freeship
/freeship /path/to/app
/freeship /path/to/app --plan
/freeship /path/to/app --verify-only
/freeship --teardown
```

Any other agent:

```text
Use the freeship skill to deploy this project. Target: .
Use the freeship skill. Target: /path/to/app --plan
Use the freeship skill. Target: /path/to/app --verify-only
Use the freeship skill. --teardown
```

Flags:

- `--plan` prints the deployment plan and stops.
- `--verify-only` runs production verification against saved live URLs.
- `--teardown` lists tracked resources and asks for confirmation before deleting them.

## Workflow

1. Scan the project and load saved deploy state.
2. Check provider readiness (`check-clis.mjs --all`). Pick a $0 provider that fits the stack, preferring providers the user asked for or already has installed and logged in. Default: Cloudflare Pages/Workers + Supabase when compatible.
3. Reuse existing CLI logins. If a required CLI is not logged in, run that CLI login command once, then continue.
4. Provision resources, store secrets in provider secret stores, and wire URLs, CORS, and auth callbacks.
5. Add missing auth when the app needs it.
6. Run migrations and idempotent seeds. For a fresh database, the freeship skill runs them automatically.
7. Build, deploy, read logs, apply fixes, and retry up to 3 times for the same failure.
8. Verify the live app: load, unauthenticated block, register and login, protected route, database persistence, and cleanup of throwaway test data.
9. Print a report with live URLs, resources, configured environment variable names, migration status, verification results, and caveats.

## Supported stacks

The scanner recognizes common web stacks, including Next.js, Vite, Astro, SvelteKit, Nuxt, Remix and React Router, Hono, Express, Fastify, FastAPI, Flask, Django, and static HTML.

Cloudflare Workers deployments need a Worker-compatible runtime. The scanner flags native addons, file system writes, Python backends, and Prisma edge adapter gaps before provisioning.

## Scripts

Run these commands from `skills/freeship/`:

```bash
node scripts/setup.mjs                     # readiness + login commands
node scripts/scan-project.mjs <target>
node scripts/check-clis.mjs --all          # all providers (default)
node scripts/check-clis.mjs --required vercel,render,supabase
node scripts/pipe-secret.mjs --provider cloudflare-worker --key MY_SECRET --target my-worker --generate hex:32
node scripts/state.mjs get <target>
node scripts/verify-prod.mjs --url https://app.example.com --api-url https://api.example.com --skip-auth --skip-crud
```

`verify-prod.mjs` options:

- `--health-path <path>` checks an API path.
- `--protected-path`, `--register-path`, `--login-path`, `--crud-path` set auth and CRUD paths.
- `--skip-auth` skips auth checks.
- `--skip-crud` skips database write and read checks.
- `--cleanup-cmd "<command>"` runs cleanup after verification.
- `--timeout-ms <ms>` sets the request timeout. The default is `15000`.

## Local deploy state

```text
~/.freeship/deployments/<target-hash>.json
```

Set `FREESHIP_STATE_DIR` to change the location.

## Development

```bash
npm install
npm run check
npm pack --dry-run
```

`npm run check` runs TypeScript typecheck and Node tests.
