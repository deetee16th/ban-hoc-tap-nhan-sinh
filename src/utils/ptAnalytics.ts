import {
  getGroupDisplayName,
  getGroupIds,
  GroupId,
  Member,
  PtDailyLogs,
  PtDayEntry,
  PtDayKey,
  PtEvaluationStatus,
  PtNominationStatus,
  PtSportType,
  PtWeek,
  PtWeeklyRecord,
  sortGroupIds,
} from '../types';
import {
  addDaysToIsoDate,
  formatShortDateVN,
  getWeekdayVN,
} from './analytics';

export const PT_DAY_KEYS: PtDayKey[] = [
  'd1',
  'd2',
  'd3',
  'd4',
  'd5',
  'd6',
  'd7',
];

export interface PtDayColumnDescriptor {
  key: PtDayKey;
  date: string;
  weekday: string;
  shortDate: string;
  fullLabel: string;
}

export interface PtKmBreakdown {
  runKm: number;
  bikeKm: number;
  totalKm: number;
}

export interface PtTrackerRow {
  record: PtWeeklyRecord;
  member: Member;
  runKm: number;
  bikeKm: number;
  totalKm: number;
  prevRunKm: number | null;
  runDeltaKm: number | null;
}

export interface PtGroupSummary {
  group: GroupId;
  memberCount: number;
  achievedCount: number;
  achievedRate: number;
  runKm: number;
  bikeKm: number;
  totalKm: number;
}

export interface PtBreakthroughItem {
  member: Member;
  prevRunKm: number;
  currRunKm: number;
  deltaKm: number;
}

export interface PtWeekDashboardSummary {
  rows: PtTrackerRow[];
  groupSummaries: PtGroupSummary[];
  classTotal: {
    memberCount: number;
    achievedCount: number;
    achievedRate: number;
    runKm: number;
    bikeKm: number;
    totalKm: number;
    nominatedCount: number;
    approvedCount: number;
  };
  top3Runners: PtTrackerRow[];
  bestGroups: PtGroupSummary[];
  breakthroughMembers: PtBreakthroughItem[];
  approvedHonorees: PtTrackerRow[];
}

export interface PtMemberJourneyEntry {
  week: PtWeek;
  record: PtWeeklyRecord;
  runKm: number;
  bikeKm: number;
  totalKm: number;
}

export interface PtMemberJourneySummary {
  member: Member;
  entries: PtMemberJourneyEntry[];
  participatedWeeks: number;
  achievedWeeks: number;
  cumulativeRunKm: number;
  cumulativeBikeKm: number;
  peakWeekKm: number;
}

export function roundKm(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.round(val * 100) / 100);
}

export function parseKmInput(raw: string): number {
  const cleaned = raw.replace(',', '.').replace(/[^\d.]/g, '');
  if (!cleaned) return 0;
  const parsed = Number.parseFloat(cleaned);
  return roundKm(Number.isFinite(parsed) ? parsed : 0);
}

export function formatKm(km: number): string {
  const rounded = roundKm(km);
  if (rounded === 0) return '0';
  return Number(rounded.toFixed(2)).toString();
}

export function createEmptyPtDailyLogs(): PtDailyLogs {
  return {
    d1: { km: 0, sport: 'run' },
    d2: { km: 0, sport: 'run' },
    d3: { km: 0, sport: 'run' },
    d4: { km: 0, sport: 'run' },
    d5: { km: 0, sport: 'run' },
    d6: { km: 0, sport: 'run' },
    d7: { km: 0, sport: 'run' },
  };
}

export function normalizePtDayEntry(raw: unknown): PtDayEntry {
  if (typeof raw === 'number') {
    return { km: roundKm(raw), sport: 'run' };
  }
  if (typeof raw === 'string') {
    return { km: parseKmInput(raw), sport: 'run' };
  }
  if (raw && typeof raw === 'object') {
    const obj = raw as { km?: unknown; sport?: unknown };
    const km =
      typeof obj.km === 'number'
        ? roundKm(obj.km)
        : typeof obj.km === 'string'
          ? parseKmInput(obj.km)
          : 0;
    const sport: PtSportType =
      String(obj.sport ?? '')
        .trim()
        .toLowerCase() === 'bike'
        ? 'bike'
        : 'run';
    return { km, sport };
  }
  return { km: 0, sport: 'run' };
}

export function normalizePtDailyLogs(raw: unknown): PtDailyLogs {
  const base = createEmptyPtDailyLogs();
  if (!raw || typeof raw !== 'object') return base;
  const record = raw as Record<string, unknown>;
  for (const key of PT_DAY_KEYS) {
    base[key] = normalizePtDayEntry(record[key]);
  }
  return base;
}

export function computePtKmBreakdown(dailyLogs: PtDailyLogs): PtKmBreakdown {
  let runKm = 0;
  let bikeKm = 0;
  for (const key of PT_DAY_KEYS) {
    const entry = dailyLogs[key] ?? { km: 0, sport: 'run' };
    const km = roundKm(entry.km);
    if (entry.sport === 'bike') {
      bikeKm += km;
    } else {
      runKm += km;
    }
  }
  const roundedRun = roundKm(runKm);
  const roundedBike = roundKm(bikeKm);
  return {
    runKm: roundedRun,
    bikeKm: roundedBike,
    totalKm: roundKm(roundedRun + roundedBike),
  };
}

export function getPtWeekDayColumns(startDate: string): PtDayColumnDescriptor[] {
  return PT_DAY_KEYS.map((key, index) => {
    const date = addDaysToIsoDate(startDate, index);
    const weekday = getWeekdayVN(date);
    const shortDate = formatShortDateVN(date);
    return {
      key,
      date,
      weekday,
      shortDate,
      fullLabel: `${weekday} (${shortDate})`,
    };
  });
}

function getLatestFridayIsoDate(): string {
  const now = new Date();
  const dayOfWeek = now.getDay(); // 0=CN .. 5=T6 .. 6=T7
  const diffToFriday = (dayOfWeek - 5 + 7) % 7;
  const target = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - diffToFriday
  );
  const y = target.getFullYear();
  const m = String(target.getMonth() + 1).padStart(2, '0');
  const d = String(target.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeNextPtWeekDefaults(existingWeeks: PtWeek[]): {
  weekNumber: number;
  title: string;
  startDate: string;
  endDate: string;
} {
  if (existingWeeks.length === 0) {
    const startDate = getLatestFridayIsoDate();
    return {
      weekNumber: 1,
      title: 'Tuần 1',
      startDate,
      endDate: addDaysToIsoDate(startDate, 6),
    };
  }

  const sorted = [...existingWeeks].sort(
    (a, b) => a.weekNumber - b.weekNumber
  );
  const latest = sorted[sorted.length - 1];
  const weekNumber = latest.weekNumber + 1;
  const startDate = addDaysToIsoDate(latest.endDate, 1);
  return {
    weekNumber,
    title: `Tuần ${weekNumber}`,
    startDate,
    endDate: addDaysToIsoDate(startDate, 6),
  };
}

export function formatUpdatedTimestampVN(iso?: string): string {
  if (!iso) return 'Chưa cập nhật';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Chưa cập nhật';
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${hh}:${min} ${dd}/${mm}`;
}

export function normalizePtStatus(raw: unknown): PtEvaluationStatus {
  const val = String(raw ?? '').trim();
  if (
    val === 'Chưa chấm' ||
    val === 'Đạt' ||
    val === 'Chưa đạt' ||
    val === 'Xin phép' ||
    val === 'Bệnh' ||
    val === 'Chấn thương'
  ) {
    return val;
  }
  return 'Chưa chấm';
}

export function normalizePtNominationStatus(
  rawStatus: unknown,
  isNominatedFlag?: boolean
): PtNominationStatus {
  const val = String(rawStatus ?? '')
    .trim()
    .toLowerCase();
  if (val === 'pending' || val === 'approved' || val === 'rejected') {
    return val;
  }
  if (val === 'none') return 'none';
  return isNominatedFlag ? 'pending' : 'none';
}

export function computePtWeekDashboard(
  week: PtWeek | undefined,
  prevWeek: PtWeek | undefined,
  members: Member[],
  allRecords: PtWeeklyRecord[],
  groupIds?: GroupId[]
): PtWeekDashboardSummary {
  const memberById = new Map<string, Member>(members.map((m) => [m.id, m]));
  const baseGroups =
    groupIds && groupIds.length > 0
      ? sortGroupIds([...groupIds, ...members.map((m) => m.group)])
      : getGroupIds(
          undefined,
          members.map((m) => m.group)
        );

  if (!week) {
    return {
      rows: [],
      groupSummaries: baseGroups.map((group) => ({
        group,
        memberCount: 0,
        achievedCount: 0,
        achievedRate: 0,
        runKm: 0,
        bikeKm: 0,
        totalKm: 0,
      })),
      classTotal: {
        memberCount: 0,
        achievedCount: 0,
        achievedRate: 0,
        runKm: 0,
        bikeKm: 0,
        totalKm: 0,
        nominatedCount: 0,
        approvedCount: 0,
      },
      top3Runners: [],
      bestGroups: [],
      breakthroughMembers: [],
      approvedHonorees: [],
    };
  }

  const prevRunByMember = new Map<string, number>();

  if (prevWeek) {
    for (const rec of allRecords) {
      if (rec.weekId === prevWeek.id) {
        const bd = computePtKmBreakdown(rec.dailyLogs);
        prevRunByMember.set(rec.memberId, bd.runKm);
      }
    }
  }

  const weekRecords = allRecords.filter((r) => r.weekId === week.id);
  const rows: PtTrackerRow[] = [];

  for (const record of weekRecords) {
    const member = memberById.get(record.memberId);
    if (!member) continue;
    const breakdown = computePtKmBreakdown(record.dailyLogs);
    const prevRunKm = prevRunByMember.has(member.id)
      ? (prevRunByMember.get(member.id) ?? null)
      : null;
    const runDeltaKm =
      prevRunKm !== null ? roundKm(breakdown.runKm - prevRunKm) : null;

    rows.push({
      record,
      member,
      runKm: breakdown.runKm,
      bikeKm: breakdown.bikeKm,
      totalKm: breakdown.totalKm,
      prevRunKm,
      runDeltaKm,
    });
  }

  const resolvedGroups = sortGroupIds([
    ...baseGroups,
    ...rows.map((r) => r.member.group),
  ]);
  const groupOrder = new Map<GroupId, number>(
    resolvedGroups.map((g, idx) => [g, idx])
  );

  rows.sort((a, b) => {
    const ga = groupOrder.get(a.member.group) ?? 99;
    const gb = groupOrder.get(b.member.group) ?? 99;
    if (ga !== gb) return ga - gb;
    return a.member.stt - b.member.stt;
  });

  const groupSummaries: PtGroupSummary[] = resolvedGroups.map((group) => {
    const groupRows = rows.filter((r) => r.member.group === group);
    const memberCount = groupRows.length;
    const achievedCount = groupRows.filter(
      (r) => r.record.status === 'Đạt'
    ).length;
    const achievedRate =
      memberCount > 0 ? Math.round((achievedCount / memberCount) * 100) : 0;
    const runKm = roundKm(groupRows.reduce((s, r) => s + r.runKm, 0));
    const bikeKm = roundKm(groupRows.reduce((s, r) => s + r.bikeKm, 0));
    return {
      group,
      memberCount,
      achievedCount,
      achievedRate,
      runKm,
      bikeKm,
      totalKm: roundKm(runKm + bikeKm),
    };
  });

  const memberCount = rows.length;
  const achievedCount = rows.filter((r) => r.record.status === 'Đạt').length;
  const achievedRate =
    memberCount > 0 ? Math.round((achievedCount / memberCount) * 100) : 0;
  const classRunKm = roundKm(rows.reduce((s, r) => s + r.runKm, 0));
  const classBikeKm = roundKm(rows.reduce((s, r) => s + r.bikeKm, 0));
  const nominatedCount = rows.filter(
    (r) => r.record.nominationStatus !== 'none'
  ).length;
  const approvedCount = rows.filter(
    (r) => r.record.nominationStatus === 'approved'
  ).length;

  // Top 3 KM Chạy cao nhất tuần (chỉ xếp hạng theo runKm)
  const top3Runners = [...rows]
    .filter((r) => r.runKm > 0)
    .sort((a, b) => {
      if (b.runKm !== a.runKm) return b.runKm - a.runKm;
      if (b.totalKm !== a.totalKm) return b.totalKm - a.totalKm;
      return a.member.stt - b.member.stt;
    })
    .slice(0, 3);

  // Nhóm có Tỷ lệ Đạt cao nhất
  const activeGroups = groupSummaries.filter((g) => g.memberCount > 0);
  let bestGroups: PtGroupSummary[] = [];
  if (activeGroups.length > 0) {
    const maxRate = Math.max(...activeGroups.map((g) => g.achievedRate));
    bestGroups = activeGroups
      .filter((g) => g.achievedRate === maxRate)
      .sort((a, b) => b.runKm - a.runKm);
  }

  // Thành viên bứt phá vượt số KM chạy tuần liền trước
  const breakthroughMembers: PtBreakthroughItem[] = [];
  if (prevWeek) {
    for (const row of rows) {
      if (row.prevRunKm !== null && row.runKm > row.prevRunKm) {
        breakthroughMembers.push({
          member: row.member,
          prevRunKm: row.prevRunKm,
          currRunKm: row.runKm,
          deltaKm: roundKm(row.runKm - row.prevRunKm),
        });
      }
    }
    breakthroughMembers.sort((a, b) => {
      if (b.deltaKm !== a.deltaKm) return b.deltaKm - a.deltaKm;
      return b.currRunKm - a.currRunKm;
    });
  }

  const approvedHonorees = rows.filter(
    (r) => r.record.nominationStatus === 'approved'
  );

  return {
    rows,
    groupSummaries,
    classTotal: {
      memberCount,
      achievedCount,
      achievedRate,
      runKm: classRunKm,
      bikeKm: classBikeKm,
      totalKm: roundKm(classRunKm + classBikeKm),
      nominatedCount,
      approvedCount,
    },
    top3Runners,
    bestGroups,
    breakthroughMembers,
    approvedHonorees,
  };
}

export function buildPtZaloReportText(
  cohortName: string,
  week: PtWeek,
  summary: PtWeekDashboardSummary,
  groupNames?: Record<GroupId, string>
): string {
  const safeCohort = cohortName.trim() || 'Nhân Sinh';
  const lines: string[] = [
    `TONG KET REN LUYEN THE CHAT - ${safeCohort.toUpperCase()}`,
    `${week.title} (${formatShortDateVN(week.startDate)} - ${formatShortDateVN(week.endDate)})`,
    '',
    `1. TONG QUAN TOAN LOP:`,
    `- Quan so tham gia: ${summary.classTotal.memberCount} hoc vien`,
    `- Ty le dat tuan: ${summary.classTotal.achievedCount}/${summary.classTotal.memberCount} (${summary.classTotal.achievedRate}%)`,
    `- Tong KM Chay/Di bo: ${formatKm(summary.classTotal.runKm)} km`,
  ];

  if (summary.classTotal.bikeKm > 0) {
    lines.push(`- Tong KM Dap xe: ${formatKm(summary.classTotal.bikeKm)} km`);
  }

  lines.push('', '2. KET QUA THEO NHOM:');
  for (const g of summary.groupSummaries) {
    const label = getGroupDisplayName(g.group, groupNames);
    const bikePart =
      g.bikeKm > 0 ? ` | Dap xe: ${formatKm(g.bikeKm)} km` : '';
    lines.push(
      `- ${label}: Dat ${g.achievedCount}/${g.memberCount} (${g.achievedRate}%) | Chay: ${formatKm(g.runKm)} km${bikePart}`
    );
  }

  if (summary.top3Runners.length > 0) {
    lines.push('', '3. TOP 3 KM CHAY CAO NHAT TUAN:');
    summary.top3Runners.forEach((row, idx) => {
      const groupLabel = getGroupDisplayName(row.member.group, groupNames);
      const bikeInfo =
        row.bikeKm > 0 ? ` (+ ${formatKm(row.bikeKm)} km dap xe)` : '';
      lines.push(
        `- Top ${idx + 1}: ${row.member.fullName} (${groupLabel}) - ${formatKm(row.runKm)} km${bikeInfo}`
      );
    });
  }

  if (summary.bestGroups.length > 0) {
    const bestLabel = summary.bestGroups
      .map(
        (g) =>
          `${getGroupDisplayName(g.group, groupNames)} (${g.achievedRate}%)`
      )
      .join(', ');
    lines.push('', `4. NHOM TY LE DAT CAO NHAT: ${bestLabel}`);
  }

  if (summary.breakthroughMembers.length > 0) {
    lines.push('', '5. THANH VIEN BUT PHA SO VOI TUAN TRUOC:');
    summary.breakthroughMembers.slice(0, 8).forEach((item) => {
      const groupLabel = getGroupDisplayName(item.member.group, groupNames);
      lines.push(
        `- ${item.member.fullName} (${groupLabel}): ${formatKm(item.prevRunKm)} -> ${formatKm(item.currRunKm)} km (+${formatKm(item.deltaKm)} km)`
      );
    });
  }

  if (summary.approvedHonorees.length > 0) {
    lines.push('', '6. VINH DANH TUAN (BTC DA DUYET):');
    summary.approvedHonorees.forEach((row) => {
      const groupLabel = getGroupDisplayName(row.member.group, groupNames);
      const notePart = row.record.note.trim()
        ? ` - ${row.record.note.trim()}`
        : '';
      lines.push(`- ${row.member.fullName} (${groupLabel})${notePart}`);
    });
  }

  return lines.join('\n');
}

export function computeMemberPtJourney(
  member: Member,
  ptWeeks: PtWeek[],
  ptRecords: PtWeeklyRecord[]
): PtMemberJourneySummary {
  const weekById = new Map<string, PtWeek>(ptWeeks.map((w) => [w.id, w]));
  const entries: PtMemberJourneyEntry[] = [];

  for (const record of ptRecords) {
    if (record.memberId !== member.id) continue;
    const week = weekById.get(record.weekId);
    if (!week) continue;
    const bd = computePtKmBreakdown(record.dailyLogs);
    entries.push({
      week,
      record,
      runKm: bd.runKm,
      bikeKm: bd.bikeKm,
      totalKm: bd.totalKm,
    });
  }

  entries.sort((a, b) => a.week.weekNumber - b.week.weekNumber);

  const participatedWeeks = entries.length;
  const achievedWeeks = entries.filter((e) => e.record.status === 'Đạt').length;
  const cumulativeRunKm = roundKm(entries.reduce((s, e) => s + e.runKm, 0));
  const cumulativeBikeKm = roundKm(entries.reduce((s, e) => s + e.bikeKm, 0));
  const peakWeekKm = entries.reduce(
    (max, e) => Math.max(max, e.totalKm),
    0
  );

  return {
    member,
    entries,
    participatedWeeks,
    achievedWeeks,
    cumulativeRunKm,
    cumulativeBikeKm,
    peakWeekKm,
  };
}
