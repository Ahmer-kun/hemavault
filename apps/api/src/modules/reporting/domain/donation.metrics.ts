/**
 * Phase 7 donation metrics and weekly trends.
 *
 * Sources: `Donation.state`, `Donation.volumeMl`, `Donation.bloodGroup`, and
 * `Donation.createdAt`. `volumeMl` is nullable; averages use only donations
 * that actually recorded a volume. No yield, eligibility, or clinical value is
 * invented.
 */

export interface DonationRow {
  state: string;
  volumeMl: number | null;
  bloodGroup?: string | null;
}

export interface DonationMetrics {
  totalDonations: number;
  totalVolumeMl: number;
  donationsWithVolume: number;
  averageVolumeMl: number;
  releasedCount: number;
  rejectedCount: number;
  completedCount: number;
  /** released / (released + rejected), or 0 when the denominator is zero. */
  collectionRate: number;
  byState: Record<string, number>;
  byBloodGroup: Record<string, number>;
}

export interface DonationMetricCounts {
  totalDonations: number;
  totalVolumeMl: number;
  donationsWithVolume: number;
  byState: Readonly<Record<string, number>>;
  byBloodGroup: Readonly<Record<string, number>>;
}

/** Finalize donation metrics from authoritative aggregate counts. */
export function buildDonationMetrics(counts: DonationMetricCounts): DonationMetrics {
  const releasedCount = counts.byState.RELEASED ?? 0;
  const rejectedCount = counts.byState.REJECTED ?? 0;
  const completedCount = counts.byState.COMPLETED ?? 0;
  const collectionDenominator = releasedCount + rejectedCount;

  return {
    totalDonations: counts.totalDonations,
    totalVolumeMl: counts.totalVolumeMl,
    donationsWithVolume: counts.donationsWithVolume,
    averageVolumeMl:
      counts.donationsWithVolume > 0 ? counts.totalVolumeMl / counts.donationsWithVolume : 0,
    releasedCount,
    rejectedCount,
    completedCount,
    collectionRate: collectionDenominator > 0 ? releasedCount / collectionDenominator : 0,
    byState: { ...counts.byState },
    byBloodGroup: { ...counts.byBloodGroup },
  };
}

/** Compute donation metrics from donation rows. */
export function computeDonationMetrics(donations: readonly DonationRow[]): DonationMetrics {
  const byState: Record<string, number> = {};
  const byBloodGroup: Record<string, number> = {};
  let totalVolumeMl = 0;
  let donationsWithVolume = 0;

  for (const donation of donations) {
    byState[donation.state] = (byState[donation.state] ?? 0) + 1;
    if (donation.bloodGroup) {
      byBloodGroup[donation.bloodGroup] = (byBloodGroup[donation.bloodGroup] ?? 0) + 1;
    }
    if (donation.volumeMl !== null && donation.volumeMl !== undefined) {
      totalVolumeMl += donation.volumeMl;
      donationsWithVolume += 1;
    }
  }

  return buildDonationMetrics({
    totalDonations: donations.length,
    totalVolumeMl,
    donationsWithVolume,
    byState,
    byBloodGroup,
  });
}

export interface DonationTrendRow {
  createdAt: Date;
  volumeMl: number | null;
}

export interface DonationTrendPoint {
  /** Monday-based ISO week start (UTC), formatted YYYY-MM-DD. */
  weekStart: string;
  donations: number;
  volumeMl: number;
}

/** Return the Monday 00:00:00.000Z of the ISO week containing `date`. */
export function startOfUtcIsoWeek(date: Date): Date {
  const day = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const weekday = day.getUTCDay(); // 0 = Sunday
  const daysSinceMonday = weekday === 0 ? 6 : weekday - 1;
  day.setUTCDate(day.getUTCDate() - daysSinceMonday);
  return day;
}

/**
 * Group donations into Monday-based UTC weeks. Optional inclusive bounds let
 * callers enforce the same date filter used by the aggregate endpoints.
 */
export function computeDonationTrends(
  donations: readonly DonationTrendRow[],
  range?: { start?: Date; end?: Date },
): DonationTrendPoint[] {
  const buckets = new Map<string, { donations: number; volumeMl: number }>();

  for (const donation of donations) {
    const time = donation.createdAt.getTime();
    if (range?.start && time < range.start.getTime()) {
      continue;
    }
    if (range?.end && time > range.end.getTime()) {
      continue;
    }
    const weekStart = startOfUtcIsoWeek(donation.createdAt).toISOString().slice(0, 10);
    const bucket = buckets.get(weekStart) ?? { donations: 0, volumeMl: 0 };
    bucket.donations += 1;
    bucket.volumeMl += donation.volumeMl ?? 0;
    buckets.set(weekStart, bucket);
  }

  return Array.from(buckets.entries())
    .map(([weekStart, bucket]) => ({
      weekStart,
      donations: bucket.donations,
      volumeMl: bucket.volumeMl,
    }))
    .sort((left, right) => left.weekStart.localeCompare(right.weekStart));
}
