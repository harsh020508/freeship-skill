---
description: Autonomous end-to-end $0 deployment, auth setup, DB migration, and live production verification
argument-hint: "[project-path] [--plan] [--verify-only] [--teardown]"
---
Load and follow the `freeship` skill (`skills/freeship/SKILL.md`) from start to finish.
Target arguments: `${@:-.}`

Execution rules:
- Resolve the target directory from the first non-flag argument (default `.`). Never modify files outside the resolved target directory.
- Run `node <skill>/scripts/check-clis.mjs --all` early. Use its readiness as ground truth. If a provider CLI is installed and authenticated (wrangler, supabase, vercel, netlify, gh, render, fly, railway, koyeb), use it. Do not claim you cannot deploy when a supported ready provider exists.
- Honor the provider the user asked for when a $0 path exists. Otherwise prefer providers already ready on this machine.
- Run the deployment end to end. Pause only for: (1) a missing CLI browser login, (2) confirmation before a destructive production database action or teardown, or (3) a hard $0 blocker or a 3-strike stop.
- If `--plan` is present, stop after Phase 2 and print the full dry-run plan with no mutations.
- If `--verify-only` is present, load live URLs from local deploy state and run Phase 8 only.
- If `--teardown` is present, list tracked resources from local deploy state and require explicit confirmation before deleting them.
