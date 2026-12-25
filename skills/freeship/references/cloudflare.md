# Cloudflare playbook

Use this reference for Cloudflare Pages, Workers, D1, R2, and KV.

## Auth and CLI

- Check auth: `npx -y wrangler whoami`
- Log in only when needed: `npx -y wrangler login`

Wrangler reuses the logged-in account.

## Single-origin rule

`*.pages.dev` and `*.workers.dev` are public suffix domains. Browsers block cookie sharing across them.

- If the app uses cookie sessions, deploy the frontend and API on the same origin. Use Cloudflare Workers with Static Assets, or Pages with Pages Functions.
- Use split origins only when the app uses bearer tokens and a strict CORS allowlist.

## Workers with Static Assets

Use this for a SPA plus API on one origin.

Minimal `wrangler.toml`:

```toml
name = "<app>"
main = "src/worker.ts"
compatibility_date = "2025-01-01"

[assets]
directory = "./dist"
binding = "ASSETS"
```

Commands:

- Local dev: `npx wrangler dev`
- Deploy: `npx wrangler deploy`
- Set a secret: `node <skill>/scripts/pipe-secret.mjs --provider cloudflare-worker --key NAME --target <worker> --generate hex:32`

## Pages

- Create a project once: `npx wrangler pages project create <name> --production-branch main`
- Deploy: `npx wrangler pages deploy <output-dir> --project-name <name> --commit-dirty=true`

Run the create command from a neutral directory. Run deploy from the project root so `wrangler` bundles `functions/`.

If the Pages project does not exist, create it first. If wrangler 4.x routes Pages project creation to Workers, deploy to an existing Pages project or use Workers with Static Assets for a new project.

Set a Pages secret:

```bash
node <skill>/scripts/pipe-secret.mjs --provider cloudflare-pages --key NAME --target <project> --generate hex:32
```

For a non-secret public build value, set it in the build environment before the frontend build.

## D1

- Create: `npx wrangler d1 create <db-name>` (record `database_id`)
- Apply migrations: `npx wrangler d1 migrations apply <db-name> --remote`
- Check: `npx wrangler d1 execute <db-name> --remote --command "SELECT 1;"`

`wrangler.toml` binding:

```toml
[[d1_databases]]
binding = "DB"
database_name = "<db-name>"
database_id = "<id>"
```

## R2 and KV

- R2 bucket: `npx wrangler r2 bucket create <name>`
- KV namespace: `npx wrangler kv namespace create <NAME>`

Save resource IDs to state right after creation.

## Two-pass wiring

1. Provision backend, database, and bindings. Deploy the API and get the live API origin.
2. Build the frontend with real public env values (`VITE_*` or framework-equivalent).
3. Deploy the frontend or assets.
4. Set CORS to the live frontend origin. Set cookies to `Secure; HttpOnly; SameSite=Lax`. Use `SameSite=None; Secure` only when cross-origin is required over HTTPS.

## Logs and common failures

- Worker logs: `npx wrangler tail <worker> --format pretty`
- Pages deployments: `npx wrangler pages deployment list --project-name <name>`

Common failures:

- missing binding
- wrong output directory
- Node API used in a Worker without `nodejs_compat`
- build-time env value missing during frontend build
