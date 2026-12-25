# Supabase playbook

## Auth and CLI

- Log in only when needed: `npx -y supabase login`
- List projects: `npx -y supabase projects list --output json`

Reuse the existing login. Do not use the dashboard.

## Check the 2-project free cap

The Supabase free tier allows 2 active projects per organization. Before `supabase projects create`:

- Read the project count from `check-clis.mjs` `quotaInfo`.
- If the account is at the cap, do not create a project. Pick a fallback:
  - Relational or SQLite-friendly app: Cloudflare D1.
  - Need Postgres and a free Neon or Turso CLI is available: use it.
  - Existing dev Supabase project available: create an isolated schema namespace only with explicit confirmation when existing data is affected. Prefer a fresh free alternative.
- Record the decision in the report.

## Create and link a project

- Create: `npx -y supabase projects create <name> --org-id <org> --region <region> --plan free`
- Link local: `npx -y supabase link --project-ref <ref>`
- Get API keys: `npx -y supabase projects api-keys --project-ref <ref>`

Treat keys as secrets. Never print the service role key.

## Migrations and seed

For a fresh project, push migrations automatically.

- SQL migrations: `npx -y supabase db push`
- Prisma: generate the migration, then run `npx prisma migrate deploy` (or push SQL through Supabase). Handle the database URL as a secret.

Inspect SQL before applying it. If the database already has user or production data and the SQL is destructive (`DROP`, `TRUNCATE`, `ALTER ... DROP`, mass unfiltered `DELETE`, or reset), stop and require explicit confirmation.

Write seeds so they are safe to run again: `INSERT ... ON CONFLICT DO NOTHING` or upsert. Do not create duplicate rows.

## Auth configuration

- Set Site URL and Redirect URLs to the live frontend origin.
- Supabase built-in SMTP is rate-limited (about 2 emails per hour). That limit can block verification. For automated verification, create or confirm a throwaway user with the Admin API or service role in a controlled script, then delete that user in a `finally` block. Do not use the SMTP quota for throwaway verification.
- Store the service role key only in a secret store. Never put it in frontend env.

## Row-level security

Enable RLS on every user-owned table:

```sql
alter table public.<table> enable row level security;
create policy "<table>_owner_select" on public.<table> for select using (auth.uid() = user_id);
create policy "<table>_owner_insert" on public.<table> for insert with check (auth.uid() = user_id);
create policy "<table>_owner_update" on public.<table> for update using (auth.uid() = user_id);
create policy "<table>_owner_delete" on public.<table> for delete using (auth.uid() = user_id);
```

Verify that unauthenticated access is blocked (401, 403, or an empty result from RLS). `verify-prod.mjs` must fail on data leaks.

## Two-pass wiring

1. Provision Supabase first. Capture the project URL, anon key (public), and service role key (secret store only).
2. Inject frontend public env values (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, or `NEXT_PUBLIC_*`) at build time.
3. Deploy the frontend.
4. Set Supabase Auth Site URL and Redirect URLs to the live frontend origin.

## Free-tier caveat

Supabase free projects can pause after 7 days of inactivity. Include this in the final report.
