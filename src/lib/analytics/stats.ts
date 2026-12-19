import {
  CATEGORY_LIST,
  MONTH_LABELS,
  MONTH_SHORT,
  type DataQualityReport,
  type DayBucket,
  type MonthStats,
  type RecordCategory,
  type YearRecord,
  type YearStats,
} from '../../types/records';

function emptyCategoryMap(): Record<RecordCategory, number> {
  return {
    'Projects/Work': 0,
    'Health/Energy': 0,
    'Finance/Expense': 0,
    'Journal/Reflection': 0,
    'Goals/Milestones': 0,
    'Friction/Drains': 0,
  };
}

export function inferTargetYear(records: YearRecord[], fallback = 2026): number {
  const counts = new Map<number, number>();
  for (const r of records) {
    if (r.year && r.year >= 2000 && r.year <= 2035) {
      counts.set(r.year, (counts.get(r.year) ?? 0) + 1);
    }
  }
  let bestYear = fallback;
  let bestCount = -1;
  for (const [yr, cnt] of counts.entries()) {
    if (cnt > bestCount) {
      bestYear = yr;
      bestCount = cnt;
    }
  }
  return bestYear;
}

export function computeDataQuality(records: YearRecord[]): DataQualityReport {
  const byCategory = emptyCategoryMap();
  const byFormat: Record<string, number> = {};
  const coveredSet = new Set<number>();

  let privateRecords = 0;
  let validDates = 0;
  let missingDates = 0;
  let duplicates = 0;

  for (const r of records) {
    byCategory[r.category] = (byCategory[r.category] ?? 0) + 1;
    byFormat[r.sourceFormat] = (byFormat[r.sourceFormat] ?? 0) + 1;
    if (r.excluded) privateRecords += 1;
    if (r.date && r.month) {
      validDates += 1;
      coveredSet.add(r.month);
    } else {
      missingDates += 1;
    }
    if (r.isDuplicate) duplicates += 1;
  }

  const monthsCovered = Array.from(coveredSet).sort((a, b) => a - b);
  const coverageGaps: number[] = [];
  for (let m = 1; m <= 12; m++) {
    if (!coveredSet.has(m)) coverageGaps.push(m);
  }

  return {
    totalRecords: records.length,
    nonPrivateRecords: records.length - privateRecords,
    privateRecords,
    validDates,
    missingDates,
    duplicates,
    monthsCovered,
    coverageGaps,
    byCategory,
    byFormat,
  };
}

export function computeYearStats(
  allRecords: YearRecord[],
  targetYear?: number
): YearStats {
  const nonPrivate = allRecords.filter((r) => !r.excluded);
  const privateCount = allRecords.length - nonPrivate.length;
  const year = targetYear ?? inferTargetYear(nonPrivate.length ? nonPrivate : allRecords, 2026);

  const byCategory = emptyCategoryMap();
  const days: Record<string, DayBucket> = {};
  const months: MonthStats[] = [];

  for (let m = 1; m <= 12; m++) {
    months.push({
      month: m,
      label: MONTH_LABELS[m - 1],
      shortLabel: MONTH_SHORT[m - 1],
      total: 0,
      amountSum: 0,
      hoursSum: 0,
      byCategory: emptyCategoryMap(),
      frictionRatio: 0,
      energyRatio: 0,
      isCoverageGap: true,
    });
  }

  let totalAmount = 0;
  let totalHours = 0;

  for (const r of nonPrivate) {
    byCategory[r.category] = (byCategory[r.category] ?? 0) + 1;
    if (typeof r.amount === 'number') totalAmount += r.amount;
    if (typeof r.durationHours === 'number') totalHours += r.durationHours;

    if (r.month && r.month >= 1 && r.month <= 12) {
      const mBucket = months[r.month - 1];
      mBucket.total += 1;
      mBucket.byCategory[r.category] = (mBucket.byCategory[r.category] ?? 0) + 1;
      if (typeof r.amount === 'number') mBucket.amountSum += r.amount;
      if (typeof r.durationHours === 'number') mBucket.hoursSum += r.durationHours;
      mBucket.isCoverageGap = false;
    }

    if (r.date) {
      if (!days[r.date]) {
        days[r.date] = {
          date: r.date,
          count: 0,
          categories: emptyCategoryMap(),
          topTitles: [],
          totalAmount: 0,
          totalHours: 0,
          recordIds: [],
        };
      }
      const dBucket = days[r.date];
      dBucket.count += 1;
      dBucket.categories[r.category] = (dBucket.categories[r.category] ?? 0) + 1;
      if (dBucket.topTitles.length < 4) dBucket.topTitles.push(r.title);
      if (typeof r.amount === 'number') dBucket.totalAmount += r.amount;
      if (typeof r.durationHours === 'number') dBucket.totalHours += r.durationHours;
      dBucket.recordIds.push(r.id);
    }
  }

  let peakMonth: YearStats['peakMonth'] = null;
  let quietestActiveMonth: YearStats['quietestActiveMonth'] = null;
  let heaviestFrictionMonth: YearStats['heaviestFrictionMonth'] = null;
  const monthsCovered: number[] = [];
  const coverageGaps: number[] = [];

  for (const m of months) {
    m.amountSum = Math.round(m.amountSum * 100) / 100;
    m.hoursSum = Math.round(m.hoursSum * 100) / 100;
    m.frictionRatio = m.total > 0 ? Math.round((m.byCategory['Friction/Drains'] / m.total) * 100) / 100 : 0;
    m.energyRatio = m.total > 0 ? Math.round((m.byCategory['Health/Energy'] / m.total) * 100) / 100 : 0;

    if (m.total > 0) {
      monthsCovered.push(m.month);
      if (!peakMonth || m.total > peakMonth.total) {
        peakMonth = { month: m.month, label: m.label, total: m.total };
      }
      if (!quietestActiveMonth || m.total < quietestActiveMonth.total) {
        quietestActiveMonth = { month: m.month, label: m.label, total: m.total };
      }
      const fr = m.byCategory['Friction/Drains'];
      if (fr > 0 && (!heaviestFrictionMonth || fr > heaviestFrictionMonth.frictionCount)) {
        heaviestFrictionMonth = { month: m.month, label: m.label, frictionCount: fr };
      }
    } else {
      coverageGaps.push(m.month);
    }
  }

  // Deterministic turning points: notable month-over-month activity shifts
  const turningPoints: YearStats['turningPoints'] = [];
  for (let i = 1; i < months.length; i++) {
    const prev = months[i - 1];
    const curr = months[i];
    const delta = curr.total - prev.total;
    if (prev.total > 0 && Math.abs(delta) >= 3 && Math.abs(delta) / prev.total >= 0.45) {
      turningPoints.push({
        month: curr.month,
        label: curr.label,
        delta,
        direction: delta > 0 ? 'surge' : 'drop',
        note:
          delta > 0
            ? `${curr.label} jumped from ${prev.total} to ${curr.total} logged records (+${delta}).`
            : `${curr.label} slowed from ${prev.total} to ${curr.total} logged records (${delta}).`,
      });
    }
  }

  return {
    year,
    totalRecords: allRecords.length,
    nonPrivateCount: nonPrivate.length,
    privateCount,
    totalAmount: Math.round(totalAmount * 100) / 100,
    totalHours: Math.round(totalHours * 100) / 100,
    activeDays: Object.keys(days).length,
    monthsCovered,
    coverageGaps,
    peakMonth,
    quietestActiveMonth,
    heaviestFrictionMonth,
    months,
    days,
    byCategory,
    turningPoints,
  };
}

export function getDominantCategory(
  counts: Record<RecordCategory, number>
): RecordCategory | null {
  let best: RecordCategory | null = null;
  let max = 0;
  for (const cat of CATEGORY_LIST) {
    if ((counts[cat] ?? 0) > max) {
      max = counts[cat];
      best = cat;
    }
  }
  return best;
}

export function buildMonthSummaryLines(stats: YearStats): string {
  return stats.months
    .map((m) => {
      if (m.total === 0) return `${m.shortLabel}: 0 records (coverage gap)`;
      const topCats = CATEGORY_LIST.filter((c) => m.byCategory[c] > 0)
        .map((c) => `${c.split('/')[0]}=${m.byCategory[c]}`)
        .join(', ');
      return `${m.shortLabel}: ${m.total} records | hrs=${m.hoursSum} | amt=${m.amountSum} | ${topCats}`;
    })
    .join('\n');
}
