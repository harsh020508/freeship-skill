const SECRET_PATTERNS = [
  { re: /\bghp_[A-Za-z0-9]{20,}\b/g, replacement: '[REDACTED_BY_FREESHIP]' },
  { re: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g, replacement: '[REDACTED_BY_FREESHIP]' },
  { re: /\bsbp_[A-Za-z0-9]{20,}\b/g, replacement: '[REDACTED_BY_FREESHIP]' },
  { re: /\bsk_(?:live|test)?_[A-Za-z0-9]{16,}\b/g, replacement: '[REDACTED_BY_FREESHIP]' },
  { re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{20,}\b/g, replacement: '[REDACTED_BY_FREESHIP]' },
  { re: /(postgres(?:ql)?:\/\/[^:\s\/]+:)([^@\s]+)@/gi, replacement: '$1[REDACTED_BY_FREESHIP]@' },
  { re: /\b(SUPABASE_SERVICE_ROLE_KEY|SERVICE_ROLE_KEY|SUPABASE_ANON_KEY|SUPABASE_DB_PASSWORD|DATABASE_URL|CF_API_TOKEN|CLOUDFLARE_API_TOKEN|VERCEL_TOKEN|NETLIFY_AUTH_TOKEN|GITHUB_TOKEN|NPM_TOKEN|JWT_SECRET|SESSION_SECRET|AUTH_SECRET)\s*=\s*([^\s'"]+)/g, replacement: '$1=[REDACTED_BY_FREESHIP]' },
  { re: /\b(api[_-]?key|secret|token|password)\s*[:=]\s*["']?([A-Za-z0-9_\-\.]{16,})["']?/gi, replacement: '$1=[REDACTED_BY_FREESHIP]' },
];

export function redactSecrets(text) {
  let out = String(text ?? '');
  for (const { re, replacement } of SECRET_PATTERNS) out = out.replace(re, replacement);
  return out;
}

const BLOCK_RULES = [
  { re: /\bvercel\s+.*\bupgrade\b/i, reason: 'Potential paid/plan-changing Vercel action blocked.' },
  { re: /\bnetlify\s+.*\bupgrade\b/i, reason: 'Potential paid/plan-changing Netlify action blocked.' },
  { re: /\b(supabase\s+orgs:billing\b|supabase\s+.*\bupgrade\b)/i, reason: 'Supabase billing/upgrade action blocked by $0 policy.' },
  { re: /\bwrangler\s+.*\b(billing|upgrade|purchase|buy)\b/i, reason: 'Cloudflare billing/upgrade action blocked by $0 policy.' },
  { re: /\b(git\s+add\b[^\n]*\s(?:\.env(?:\.|$|\s)|\.env\.local|\.env\.production|[^\s]*\.pem\b|[^\s]*\.key\b))/i, reason: 'Staging a potential secret file is blocked.' },
  { re: /\b(git\s+add\s+(?:-A|\.)(?:\s|$))/i, reason: 'Blanket git add is blocked during freeship; stage specific non-secret files only.' },
  { re: /\b(echo|printf|cat)\s+[^\n]*(SUPABASE_SERVICE_ROLE_KEY|SERVICE_ROLE_KEY|DATABASE_URL|JWT_SECRET|SESSION_SECRET|AUTH_SECRET|CF_API_TOKEN|CLOUDFLARE_API_TOKEN|VERCEL_TOKEN|NETLIFY_AUTH_TOKEN|GITHUB_TOKEN|NPM_TOKEN)\b/i, reason: 'Printing secret values is blocked.' },
  { re: /\b(printenv|env)\b\s*$/i, reason: 'Dumping environment variables is blocked during freeship.' },
  { re: /\bset\b\s*$/i, reason: 'Dumping shell variables is blocked during freeship.' },
];

const CONFIRM_RULES = [
  { re: /\bsupabase\s+db\s+reset\b/i, reason: 'Destructive DB reset requires explicit confirmation.' },
  { re: /\bprisma\s+migrate\s+reset\b/i, reason: 'Destructive Prisma reset requires explicit confirmation.' },
  { re: /\b(drizzle-kit\s+push\b.*--force|drizzle-kit\s+drop\b)/i, reason: 'Potentially destructive schema change requires explicit confirmation.' },
  { re: /\b(drop\s+table|drop\s+database|truncate\s+table|alter\s+table\s+[^\n]*\bdrop\b|delete\s+from\s+[^\n;]+(;\s*$|$))/i, reason: 'Destructive SQL requires explicit confirmation.' },
  { re: /\b(wrangler\s+delete\b|wrangler\s+pages\s+project\s+delete\b|wrangler\s+d1\s+delete\b|wrangler\s+r2\s+bucket\s+delete\b)/i, reason: 'Cloud resource deletion requires explicit confirmation.' },
  { re: /\b(supabase\s+projects\s+delete\b)/i, reason: 'Supabase destructive operation requires explicit confirmation.' },
  { re: /\b(vercel\s+rm\b|vercel\s+projects\s+rm\b|vercel\s+env\s+rm\b)/i, reason: 'Vercel deletion requires explicit confirmation.' },
  { re: /\b(netlify\s+sites:delete\b|netlify\s+env:unset\b)/i, reason: 'Netlify deletion requires explicit confirmation.' },
  { re: /\bgh\s+repo\s+delete\b/i, reason: 'Repository deletion requires explicit confirmation.' },
];

export function classifyCommandRisk(command) {
  const cmd = String(command || '').trim();
  if (!cmd) return { level: 'allow', reason: 'empty' };
  for (const rule of BLOCK_RULES) {
    if (rule.re.test(cmd)) return { level: 'block', reason: rule.reason };
  }
  for (const rule of CONFIRM_RULES) {
    if (rule.re.test(cmd)) return { level: 'confirm', reason: rule.reason };
  }
  return { level: 'allow', reason: 'ok' };
}
