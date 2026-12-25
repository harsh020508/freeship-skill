# Verification and report

## 3-strike loop

For build, deploy, or verification failures:

1. Capture logs and find the root cause.
2. Apply the smallest fix.
3. Redeploy and verify again.
4. Stop after 3 repeats of the same phase or error. Report the diagnosis, attempted fixes, and tracked resource IDs.

## Live production verification

Run:

```bash
# App with auth and database
node <skill>/scripts/verify-prod.mjs --url <frontend-url> --api-url <api-url> --protected-path /api/protected --register-path /api/auth/register --login-path /api/auth/login --crud-path /api/items

# Static site or app with no auth
node <skill>/scripts/verify-prod.mjs --url <frontend-url> --api-url <api-url> --health-path /api/hello --skip-auth --skip-crud
```

Checks (adapt to the app):

- `app_load`: the home page returns 200, has content, and shows no server error signature.
- `health` (optional): `--health-path` returns 2xx.
- `unauth_blocked`: a protected route returns 401 or 403 without auth. Skipped with `--skip-auth`.
- `auth_register_login`: a throwaway account can register and log in. Skipped with `--skip-auth`.
- `protected_route_auth`: an authenticated protected request returns 2xx. Skipped with `--skip-auth`.
- `db_persistence`: a write persists and reads back. Skipped with `--skip-crud`.
- `cleanup`: throwaway users and records are removed. This runs in a `finally` block.

If any check fails, return to Phase 7 and follow the 3-strike limit.

## Final report format

```markdown
## freeship skill report

### Live URLs
- Frontend: <url>
- API: <url>
- Health/Protected: <url>

### Provisioned services
| Name | Provider | Free plan | Region | Resource ID |
|---|---|---|---|---|

### Environment variables (names only)
- NAME

### Auth / callbacks
- Provider:
- Site URL:
- Redirect URLs:

### Migrations / seed
- Status:
- Notes:

### Fixes applied
- 

### Verification
| Check | Result | Detail |
|---|---|---|
| app_load | PASS/FAIL | |
| unauth_blocked | PASS/FAIL | |
| auth_register_login | PASS/FAIL | |
| protected_route_auth | PASS/FAIL | |
| db_persistence | PASS/FAIL | |
| cleanup | PASS/FAIL | |

### Free-tier caveats / blockers
- 
```

Never include secret values. When Supabase is used, include the Supabase inactivity pause warning.
