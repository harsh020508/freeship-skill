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

| Need | Default free pick | Free fallback | $0 notes |
|---|---|---|---|
| Static SPA or site | Cloudflare Pages | GitHub Pages, Netlify, Render Static Site | No card. Verify build minutes and bandwidth limits. |
| Full-stack web (SSR or functions) | Cloudflare Workers with Static Assets | Cloudflare Pages with Functions, Render Web Service (only when the free path is confirmed) | Prefer one origin for cookie auth. |
| Node API | Cloudflare Workers (compatible only) | Vercel or Netlify functions (verify free terms), Render Web Service (only when the free path is confirmed) | Check Workers runtime limits. |
| Postgres, auth, and storage | Supabase | Neon (database) + Cloudflare | Supabase free tier: 2 active projects. Free projects pause after 7 days of inactivity. |
| SQLite or edge SQL | Cloudflare D1 | Turso | D1 has a free quota. Use D1 when the Supabase project cap is full. |
| Object storage | Cloudflare R2 | Supabase Storage | R2 has a free quota and no egress fee. |
| Auth only | Supabase Auth | App-managed auth on D1 | Use secure cookies or JWT. Do not use paid auth providers. |

## Rules

- Prefer **Cloudflare + Supabase** when the stack is compatible.
- Use one origin (Workers with Static Assets, or Pages with Functions) for cookie sessions.
- Users can sign up with free Google or GitHub accounts. Try the free, no-card path before you stop. Stop only when the platform blocks $0 deployment.
- If the stack is not Worker-compatible (Python, native addons, heavy file system use, or Next.js without an adapter), pick a free compatible host or refactor to edge-safe code. If no $0 path exists, stop and report the blocker.
- Verify pricing and terms before provisioning. Record the checked URL and date in the report.
- Never add billing or a card. Never use paid add-ons. Pick the smallest free resources.
