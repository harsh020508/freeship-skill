# Add missing auth

Use this reference only when the scan shows user-owned data, accounts, or protected routes but auth is missing, stubbed, or insecure.

## Goal

Implement real auth:

- register
- login
- logout
- session or token validation
- protected-route checks
- database row-level security (Supabase) or server-side ownership checks

## Supabase Auth

Use this path when Supabase is selected.

- Use `@supabase/supabase-js` and `@supabase/ssr` for the framework.
- Public client env: `SUPABASE_URL` and `SUPABASE_ANON_KEY` (or framework-prefixed variants).
- Server-only secret: store `SUPABASE_SERVICE_ROLE_KEY` in a secret store only.
- Add routes:
  - `/login` (sign in and sign up)
  - `/logout`
  - protected pages redirect unauthenticated users to `/login`
- Read the user from the session or cookies on every protected server request. Do not trust client-only checks.

## App-managed auth

Use this path when Supabase is not selected.

- Use `HttpOnly`, `Secure`, `SameSite=Lax` cookies on the same origin.
- Store password hashes. Use bcrypt or argon2 where the runtime supports them. On Workers, use WebCrypto-compatible hashing.
- Generate the JWT secret with `pipe-secret.mjs` and store it in the provider secret store.
- Validate the token in middleware and attach the user ID. Check ownership in every handler (`where user_id = ?`).

## Ownership checks

- Supabase: enable RLS on every user-owned table. Restrict rows to `auth.uid() = user_id`.
- Other SQL databases: filter by `user_id` in every query. Never return rows without an ownership check.

## Verification endpoints

Make these endpoints available for `verify-prod.mjs` (adapt paths to the app):

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/protected` (401 or 403 without auth, 200 with auth)
- `POST /api/items` and `GET /api/items/:id` for the persistence check
- a cleanup path or command for throwaway test data

## Safety

- Never store plaintext passwords.
- Do not allow open redirects. Validate `next` or redirect parameters.
- Do not put secrets in client bundles. Public anon or publishable keys are allowed.
- Add basic rate limiting or abuse protection when you can add it with little code.
