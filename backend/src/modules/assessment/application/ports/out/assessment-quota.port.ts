export const ASSESSMENT_QUOTA = Symbol('ASSESSMENT_QUOTA');

/** Outbound port: counts calls to the paid engine, whether or not they end in a score. */
export interface AssessmentQuotaPort {
  /**
   * Records one call at `now` unless the owner already made `limit` calls after `since`.
   * Must be atomic per owner, so parallel requests cannot exceed the limit.
   */
  tryConsume(ownerId: string, limit: number, since: Date, now: Date): Promise<boolean>;
}
