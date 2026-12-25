export type RiskLevel = 'allow' | 'confirm' | 'block';
export interface RiskDecision { level: RiskLevel; reason: string; }
export function redactSecrets(text: string): string;
export function classifyCommandRisk(command: string): RiskDecision;
