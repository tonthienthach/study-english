import type { AssessmentQuotaPort } from '../../application/ports/out/assessment-quota.port.js';

export class InMemoryAssessmentQuota implements AssessmentQuotaPort {
  private readonly calls = new Map<string, Date[]>();

  async tryConsume(ownerId: string, limit: number, since: Date, now: Date): Promise<boolean> {
    const recent = (this.calls.get(ownerId) ?? []).filter((at) => at > since);
    const allowed = recent.length < limit;
    if (allowed) recent.push(now);
    this.calls.set(ownerId, recent);
    return allowed;
  }
}
