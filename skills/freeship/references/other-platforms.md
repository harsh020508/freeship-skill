# Other free platforms

Use this reference only when the default Cloudflare and Supabase path does not fit. These platforms can work with free accounts (Google or GitHub login, no card) when you stay on free resources.

Verify current plan terms before provisioning. Do not enable paid add-ons.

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
