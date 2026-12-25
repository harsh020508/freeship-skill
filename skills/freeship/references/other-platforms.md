# Other free platforms

Use this reference when a non-default host fits better or is already ready on the machine. These platforms can work with free accounts (Google or GitHub login, no card) when you stay on free resources.

Verify current plan terms before provisioning. Do not enable paid add-ons.

## Vercel

- CLI: `npx -y vercel` (or global `vercel`). Login: `npx -y vercel login`. Check: `npx -y vercel whoami`.
- Good for: Next.js, Vite/React/static, serverless functions. Prefer when the user asked for Vercel or Vercel is already logged in.
- Deploy: from project root run `npx -y vercel --yes` (preview) then `npx -y vercel --prod --yes` for production. For non-interactive CI, set `VERCEL_TOKEN`/`VERCEL_ORG_ID`/`VERCEL_PROJECT_ID` only if already available; do not ask user to create tokens if browser login works.
- Env vars: `npx -y vercel env add <NAME> production` (pipe value via stdin; never print). Pull local env only if needed: `npx -y vercel env pull .env.local` (do not commit).
- Framework notes: Vercel auto-detects Next.js/Vite. For static output, confirm build command and output dir.
- $0 guard: stay on Hobby/free usage. Do not add paid addons, domains, or Pro features.

## Netlify

- CLI: `npx -y netlify-cli` (or global `netlify`). Login: `npx -y netlify-cli login`. Check: `npx -y netlify-cli status`.
- Good for: static sites, SPAs, serverless functions, simple full-stack apps. Prefer when the user asked for Netlify or Netlify is already logged in.
- Deploy: `npx -y netlify-cli init` (or `sites:create`) once, then `npx -y netlify-cli deploy --build --prod --yes`. For static sites, pass `--dir <output>`.
- Env vars: `npx -y netlify-cli env:set <NAME> <value>` is unsafe for secrets in shell history; prefer `printf %s "$VAL" | npx -y netlify-cli env:set <NAME> --secret --force` or the provider dashboard flow. Never print values.
- $0 guard: stay on free tier. Do not add paid addons.

## Render

- Auth: set `RENDER_API_KEY` (Dashboard -> Account Settings -> API Keys). There is no official npm CLI in this workflow.
- Static site (free): create a static site from a public repo. Set the build command and publish directory (`.` for plain static, `dist` for Vite).
- Web service: prefer a static site or another $0 host first. If you use a web service, pick the free instance type and confirm no paid plan is selected.
- Do not add paid disks, databases, or add-ons.

## Fly.io

- CLI: `flyctl` (`flyctl auth login`).
- Free-account path: sign up with GitHub or Google. Deploy only small apps that fit free allowances.
- Pick the smallest shared VM (`shared-cpu-1x`, 256 MB when available), one machine (`--ha=false`), and no extra volumes or databases.
- Deploy: `fly launch --no-deploy --name <app> --region <region> --copy-config --yes`, then `fly deploy --ha=false`.
- The app must listen on `0.0.0.0:$PORT` (or set `internal_port` to the container port).
- Secrets: `fly secrets set KEY=...` (never print values).
- Cleanup: `fly apps destroy <app> --yes`.

## Railway

- CLI: `npx -y @railway/cli` (`railway login`).
- Free-account path: sign up with GitHub or Google. Use free or trial allowance only for small $0 test deploys. Keep services minimal and delete them when done.
- Deploy: `railway init --name <name>`, `railway link`, `railway up --detach --service <id>`, then `railway domain`.
- The app must listen on `$PORT`.
- Env vars: `railway variables --set KEY=VALUE` (never print values).
- Cleanup: delete the project after the test.

## Koyeb

- CLI: `koyeb` or set `KOYEB_TOKEN`.
- Free-account path: sign up with GitHub or Google. Use the free web service tier (small instance), with no paid add-ons.
- Deploy with a Dockerfile or buildpack.
- The app must listen on `$PORT`.
- Set secrets and env vars in Koyeb. Never print values.

## Safety

- Apply the same hard rules: $0 only, no secrets in logs, destructive gate, 3-strike limit, and state in `~/.freeship/deployments/`.
- Prefer free static sites and the smallest free compute.
- If a platform blocks a $0 deploy behind a card or payment, stop and report the blocker. Switch to a free fallback (Cloudflare Pages, Workers, D1, Vercel, Netlify, or GitHub Pages).
