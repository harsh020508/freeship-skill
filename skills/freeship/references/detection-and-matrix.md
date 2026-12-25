# Detection and provider matrix

## Scan

Run `node <skill>/scripts/scan-project.mjs <target>`.

Do not read `.env` secret values. Read only key names from `.env.example`, `.env.template`, or source code.

Collect these facts:

- package manager and monorepo layout
- frontend framework and output directory
- backend runtime (Node serverless, edge, Python, or static)
- database, ORM, and migration source
- auth state (real, stub, or missing)
- user-owned data or protected routes
- required env key names
- edge risks: native addons (`sharp`, `bcrypt`, `better-sqlite3`, `canvas`, `puppeteer`), Prisma without an edge adapter, file system writes, Python runtime, or large bundles

## Provider selection

Run `node <skill>/scripts/check-clis.mjs --all` and use the result as ground truth for what is installed and logged in.

| Need | Default free pick | Free fallback | $0 notes |
|---|---|---|---|
| Static SPA or site | Cloudflare Pages | Vercel, Netlify, GitHub Pages, Render Static Site | No card on the free path. Verify build minutes and bandwidth limits. |
| Full-stack web (SSR or functions) | Cloudflare Workers with Static Assets | Vercel, Netlify, Cloudflare Pages with Functions, Render Web Service (only when the free path is confirmed) | Prefer one origin for cookie auth. |
| Node API | Cloudflare Workers (compatible only) | Vercel functions, Netlify functions, Render Web Service (only when the free path is confirmed) | Check runtime limits and framework adapter. |
| Python API | Render Web Service (only when free path is confirmed) | Fly.io / Railway / Koyeb small free service (confirm $0) | Python does not run on Cloudflare Workers. |
| Postgres, auth, and storage | Supabase | Neon (database) + Cloudflare/Vercel/Netlify | Supabase free tier: 2 active projects. Free projects pause after 7 days of inactivity. |
| SQLite or edge SQL | Cloudflare D1 | Turso | D1 has a free quota. Use D1 when the Supabase project cap is full. |
| Object storage | Cloudflare R2 | Supabase Storage | R2 has a free quota and no egress fee. |
| Auth only | Supabase Auth | App-managed auth on D1 | Use secure cookies or JWT. Do not use paid auth providers. |

## Rules

- Run `check-clis.mjs --all` before choosing. Prefer a provider the user asked for, or one that is already installed and authenticated.
- Do not claim a deploy is impossible when a supported ready provider can host the stack on a $0 path.
- Prefer **Cloudflare + Supabase** when the stack is compatible and no ready alternative is a better fit.
- Use one origin (Workers with Static Assets, or Pages with Functions) for cookie sessions.
- Users can sign up with free Google or GitHub accounts. Try the free, no-card path before you stop. Stop only when the platform blocks $0 deployment.
- If the stack is not Worker-compatible (Python, native addons, heavy file system use, or Next.js without an adapter), pick a free compatible host or refactor to edge-safe code. If no $0 path exists, stop and report the blocker.
- Verify pricing and terms before provisioning. Record the checked URL and date in the report.
- Never add billing or a card. Never use paid add-ons. Pick the smallest free resources.
