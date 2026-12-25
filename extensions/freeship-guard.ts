/**
 * freeship guardrail extension for Pi.
 * - blocks obviously paid/billing deploy actions
 * - blocks secret-leaking shell commands
 * - gates destructive DB/cloud delete commands behind confirmation
 * - redacts common secret patterns from tool results
 */
import { classifyCommandRisk, redactSecrets } from './freeship-guard-core.mjs';

export { classifyCommandRisk, redactSecrets };

function extractCommand(event: any): string {
  const input = event?.input ?? event?.args ?? {};
  if (typeof input === 'string') return input;
  if (typeof input.command === 'string') return input.command;
  if (typeof input.cmd === 'string') return input.cmd;
  if (Array.isArray(input.command)) return input.command.join(' ');
  return '';
}

function toolName(event: any): string {
  return String(event?.toolName || event?.tool?.name || event?.name || '').toLowerCase();
}

function isShellTool(name: string): boolean {
  return ['bash', 'shell', 'terminal', 'exec', 'run_shell_command'].includes(name);
}

function redactDeep(value: any): any {
  if (typeof value === 'string') return redactSecrets(value);
  if (Array.isArray(value)) return value.map(redactDeep);
  if (value && typeof value === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value)) {
      if (/token|secret|password|service_role|api_key|apikey/i.test(k) && typeof v === 'string') out[k] = '[REDACTED_BY_FREESHIP]';
      else out[k] = redactDeep(v);
    }
    return out;
  }
  return value;
}

export default function freeshipGuard(pi: any) {
  let active = false;
  const setStatus = (ctx: any, text: string) => {
    try { ctx?.ui?.setStatus?.('freeship', text); } catch {}
  };

  pi.on('session_start', async (_event: any, ctx: any) => {
    setStatus(ctx, 'freeship: idle');
  });

  pi.on('input', async (event: any, ctx: any) => {
    const text = String(event?.text || event?.input || '');
    if (/^\s*\/freeship\b/i.test(text)) {
      active = true;
      setStatus(ctx, 'freeship: active');
    }
    return undefined;
  });

  pi.on('tool_call', async (event: any, ctx: any) => {
    const name = toolName(event);
    if (!isShellTool(name)) return undefined;
    const command = extractCommand(event);
    const risk = classifyCommandRisk(command);
    if (risk.level === 'allow') return undefined;
    if (risk.level === 'block') {
      return { block: true, reason: `[freeship] ${risk.reason}` };
    }
    const hasUI = !!ctx?.ui?.confirm;
    if (!hasUI) {
      return { block: true, reason: `[freeship] ${risk.reason} (blocked: no confirmation UI available)` };
    }
    const ok = await ctx.ui.confirm('freeship safety gate', `${risk.reason}\n\nCommand:\n${redactSecrets(command).slice(0, 1200)}\n\nAllow this command?`);
    if (!ok) return { block: true, reason: `[freeship] Blocked by user: ${risk.reason}` };
    return undefined;
  });

  pi.on('tool_result', async (event: any, _ctx: any) => {
    if (!active) return undefined;
    const result = event?.result ?? event?.output ?? event?.content;
    if (result == null) return undefined;
    const redacted = redactDeep(result);
    if (event?.result !== undefined) event.result = redacted;
    if (event?.output !== undefined) event.output = redacted;
    if (event?.content !== undefined) event.content = redacted;
    return undefined;
  });

  pi.on('agent_end', async (_event: any, ctx: any) => {
    if (active) setStatus(ctx, 'freeship: idle');
  });
}
