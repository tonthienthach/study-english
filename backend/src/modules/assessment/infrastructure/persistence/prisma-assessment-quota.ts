import type { AssessmentQuotaPort } from '../../application/ports/out/assessment-quota.port.js';
import type { PrismaService } from '../../../../shared/infrastructure/persistence/prisma.service.js';

/**
 * One row per owner holding the times of their recent calls. A single upsert checks and records:
 * Postgres locks the row and re-reads it, so parallel requests are counted one after another.
 */
export class PrismaAssessmentQuota implements AssessmentQuotaPort {
  constructor(private readonly prisma: PrismaService) {}

  async tryConsume(ownerId: string, limit: number, since: Date, now: Date): Promise<boolean> {
    const from = since.toISOString();
    const at = now.toISOString();
    const changedRows = await this.prisma.client.$executeRaw`
      INSERT INTO "assessment_quotas" AS q ("owner_id", "calls")
      VALUES (${ownerId}, ARRAY[${at}::timestamptz])
      ON CONFLICT ("owner_id") DO UPDATE
      SET "calls" = ARRAY(SELECT c FROM unnest(q."calls") AS c WHERE c > ${from}::timestamptz) || ${at}::timestamptz
      WHERE (SELECT count(*) FROM unnest(q."calls") AS c WHERE c > ${from}::timestamptz) < ${limit}::int`;
    return changedRows > 0;
  }
}
