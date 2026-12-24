import {
  DailyLog,
  getGroupIds,
  GroupId,
  LearningHonorRecord,
  Member,
  sortGroupIds,
  WeekConfig,
} from '../types';
import {
  formatDateVN,
  formatShortDateVN,
  isLogGraded,
  isLogPerfect,
  isMemberInactiveOnDate,
  isMemberNotJoinedYet,
} from './analytics';

export type SummaryPeriodMode = 'week' | 'month';

export interface AvailableMonthOption {
  monthKey: string; // 'YYYY-MM'
  year: number;
  month: number;
  label: string; // 'Tháng 11/2026'
  studyDates: string[]; // Các ngày học thực tế thuộc YYYY-MM
  primaryWeekNumbers: number[]; // Các tuần có đa số ngày học thuộc tháng này (dùng tính Vinh danh tuần không trùng)
  overlappingWeeks: Array<{
    week: WeekConfig;
    datesInMonth: string[];
  }>;
}

export interface MemberPeriodDailyDetail {
  date: string;
  log: DailyLog | null;
  eligible: boolean;
  notJoinedYet: boolean;
  inactiveOnDate: boolean;
}

export type MemberPeriodLifecycle =
  | 'active'
  | 'joined_mid'
  | 'left_mid'
  | 'inactive_out';

export interface MemberPeriodSummaryRow {
  member: Member;
  lifecycle: MemberPeriodLifecycle;
  lifecycleLabel: string;
  eligibleDays: number;
  gradedDays: number;
  ungradedDays: number;
  // Attendance
  attendanceGradedDays: number;
  onTimeCount: number;
  lateCount: number;
  absentExcusedCount: number;
  absentUnexcusedCount: number;
  absentTotalCount: number;
  onTimeRate: number;
  // Camera (only when present: Đúng giờ | Muộn)
  attendedCameraGradedDays: number;
  cameraOnCount: number;
  cameraOffCount: number;
  cameraRate: number;
  // Homework
  homeworkGradedDays: number;
  homeworkOnTimeCount: number;
  homeworkLateCount: number;
  homeworkMissingCount: number;
  homeworkRate: number;
  // Recognition & Issues
  highlightCount: number;
  approvedHonorCount: number;
  pendingHonorCount: number;
  honorDetails: Array<{
    weekNumber: number;
    weekLabel: string;
    status: 'approved' | 'pending';
    reason: string;
  }>;
  totalIssues: number;
  disciplineScore: number; // Điểm kỷ luật trung bình (0..100) dùng để sắp xếp công bằng
  isPeriodQualified: boolean;
  notesSummary: string;
  dailyDetails: MemberPeriodDailyDetail[];
}

export interface PeriodAggregateMetrics {
  group: GroupId | 'ALL';
  memberCount: number;
  gradedMemberCount: number;
  qualifiedMemberCount: number;
  qualifiedMemberRate: number;
  eligibleSessionTotal: number;
  gradedSessionTotal: number;
  // Attendance
  attendanceGradedTotal: number;
  onTimeCount: number;
  lateCount: number;
  absentExcusedCount: number;
  absentUnexcusedCount: number;
  absentTotalCount: number;
  onTimeRate: number;
  // Camera
  attendedCameraGradedTotal: number;
  cameraOnCount: number;
  cameraOffCount: number;
  cameraRate: number;
  // Homework
  homeworkGradedTotal: number;
  homeworkOnTimeCount: number;
  homeworkLateCount: number;
  homeworkMissingCount: number;
  homeworkRate: number;
  // Recognition & Issues
  highlightTotal: number;
  approvedHonorTotal: number;
  totalIssues: number;
}

export interface MonthlyWeekBreakdownItem {
  weekNumber: number;
  weekLabel: string;
  topic: string;
  datesInMonth: string[];
  rangeText: string;
  memberCount: number;
  qualifiedCount: number;
  qualifiedRate: number;
  onTimeRate: number;
  cameraRate: number;
  homeworkRate: number;
  onTimeCount: number;
  attendanceGradedCount: number;
  cameraOnCount: number;
  attendedCameraCount: number;
  homeworkOnTimeCount: number;
  homeworkGradedCount: number;
}

export interface LearningPeriodSummaryReport {
  mode: SummaryPeriodMode;
  periodKey: string;
  periodTitle: string;
  periodSubtitle: string;
  studyDates: string[];
  rows: MemberPeriodSummaryRow[]; // Chỉ gồm học viên thuộc diện theo học / có dữ liệu trong kỳ
  inactiveExcludedRows: MemberPeriodSummaryRow[]; // Học viên đã nghỉ hẳn trước kỳ (để tuỳ chọn tra cứu nếu cần)
  groupAggregates: Record<GroupId, PeriodAggregateMetrics>;
  classAggregate: PeriodAggregateMetrics;
  monthlyWeekBreakdown: MonthlyWeekBreakdownItem[];
}

/**
 * Trả về danh sách ngày học chuẩn của 1 tuần:
 * - Khi tuần đã được cấu hình `studyDates` (> 0 buổi), dùng đúng danh sách ngày học do Ban Học Tập / Admin cấu hình làm nguồn chuẩn duy nhất (tránh rò rỉ ngày cũ sang tuần khác khi đổi lịch).
 * - Chỉ fallback sang các ngày đã chấm thuộc khoảng [startDate, endDate] khi tuần chưa chọn `studyDates`.
 */
export function resolveEffectiveWeekDates(
  week: WeekConfig,
  logs: DailyLog[]
): string[] {
  const configured = (week.studyDates ?? []).filter((d) =>
    /^\d{4}-\d{2}-\d{2}$/.test(d)
  );
  if (configured.length > 0) {
    return Array.from(new Set(configured)).sort();
  }

  const fallbackSet = new Set<string>();
  for (const log of logs) {
    if (log.weekNumber !== week.weekNumber || !isLogGraded(log)) continue;
    if (week.startDate && log.date < week.startDate) continue;
    if (week.endDate && log.date > week.endDate) continue;
    if (/^\d{4}-\d{2}-\d{2}$/.test(log.date)) {
      fallbackSet.add(log.date);
    }
  }
  return Array.from(fallbackSet).sort();
}

/**
 * Xác định tháng chính ('YYYY-MM') của 1 tuần dựa trên đa số ngày học thực tế trong tuần
 * (nếu hòa nhau thì lấy theo startDate), giúp gán Vinh danh tuần về đúng 1 tháng duy nhất.
 */
export function resolvePrimaryMonthOfWeek(
  week: WeekConfig,
  effectiveDates: string[]
): string {
  if (effectiveDates.length === 0) {
    return (week.startDate || '').slice(0, 7);
  }
  const monthCounts = new Map<string, number>();
  for (const d of effectiveDates) {
    const mk = d.slice(0, 7);
    monthCounts.set(mk, (monthCounts.get(mk) ?? 0) + 1);
  }
  const startMonth = (week.startDate || effectiveDates[0]).slice(0, 7);
  let bestMonth = startMonth;
  let bestCount = -1;

  for (const [mk, count] of monthCounts.entries()) {
    if (
      count > bestCount ||
      (count === bestCount && mk === startMonth)
    ) {
      bestMonth = mk;
      bestCount = count;
    }
  }
  return bestMonth;
}

export function formatMonthKeyVN(monthKey: string): string {
  const [y, m] = monthKey.split('-');
  if (!y || !m) return monthKey;
  return `Tháng ${Number(m)}/${y}`;
}

/**
 * Xây dựng danh sách toàn bộ các Tháng có dữ liệu tuần học hoặc nhật ký điểm danh.
 */
export function getAvailableSummaryMonths(
  weeks: WeekConfig[],
  logs: DailyLog[]
): AvailableMonthOption[] {
  const sortedWeeks = [...weeks].sort((a, b) => a.weekNumber - b.weekNumber);
  const weekEffectiveDates = new Map<number, string[]>();
  const allStudyDatesByMonth = new Map<string, Set<string>>();

  const registerDate = (isoDate: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return;
    const mk = isoDate.slice(0, 7);
    if (!allStudyDatesByMonth.has(mk)) {
      allStudyDatesByMonth.set(mk, new Set<string>());
    }
    allStudyDatesByMonth.get(mk)!.add(isoDate);
  };

  for (const w of sortedWeeks) {
    const effDates = resolveEffectiveWeekDates(w, logs);
    weekEffectiveDates.set(w.weekNumber, effDates);
    for (const d of effDates) {
      registerDate(d);
    }
    // Đảm bảo tháng của tuần mới tạo (chưa chọn ngày học) vẫn xuất hiện trong dropdown
    if (effDates.length === 0 && /^\d{4}-\d{2}-\d{2}$/.test(w.startDate)) {
      const mk = w.startDate.slice(0, 7);
      if (!allStudyDatesByMonth.has(mk)) {
        allStudyDatesByMonth.set(mk, new Set<string>());
      }
    }
  }

  if (sortedWeeks.length === 0) {
    for (const log of logs) {
      if (isLogGraded(log)) {
        registerDate(log.date);
      }
    }
  }

  const primaryWeeksByMonth = new Map<string, number[]>();
  for (const w of sortedWeeks) {
    const effDates = weekEffectiveDates.get(w.weekNumber) ?? [];
    const primaryMk = resolvePrimaryMonthOfWeek(w, effDates);
    if (!primaryMk) continue;
    if (!allStudyDatesByMonth.has(primaryMk)) {
      allStudyDatesByMonth.set(primaryMk, new Set<string>());
    }
    const list = primaryWeeksByMonth.get(primaryMk) ?? [];
    list.push(w.weekNumber);
    primaryWeeksByMonth.set(primaryMk, list);
  }

  const monthKeys = Array.from(allStudyDatesByMonth.keys()).sort();

  return monthKeys.map((monthKey) => {
    const [yStr, mStr] = monthKey.split('-');
    const studyDates = Array.from(
      allStudyDatesByMonth.get(monthKey) ?? []
    ).sort();

    const overlappingWeeks: Array<{
      week: WeekConfig;
      datesInMonth: string[];
    }> = [];

    for (const w of sortedWeeks) {
      const effDates = weekEffectiveDates.get(w.weekNumber) ?? [];
      const datesInMonth = effDates.filter((d) => d.slice(0, 7) === monthKey);
      if (
        datesInMonth.length > 0 ||
        (effDates.length === 0 && w.startDate.slice(0, 7) === monthKey)
      ) {
        overlappingWeeks.push({ week: w, datesInMonth });
      }
    }

    return {
      monthKey,
      year: Number(yStr),
      month: Number(mStr),
      label: formatMonthKeyVN(monthKey),
      studyDates,
      primaryWeekNumbers: primaryWeeksByMonth.get(monthKey) ?? [],
      overlappingWeeks,
    };
  });
}

function buildDeduplicatedLogMap(logs: DailyLog[]): Map<string, DailyLog> {
  const map = new Map<string, DailyLog>();
  for (const log of logs) {
    if (!log.date || !log.memberId) continue;
    const key = `${log.date}::${log.memberId}`;
    const prev = map.get(key);
    // Ưu tiên bản ghi đã chấm nếu có bản ghi trùng
    if (!prev || (!isLogGraded(prev) && isLogGraded(log))) {
      map.set(key, log);
    }
  }
  return map;
}

function computeAggregateForRows(
  group: GroupId | 'ALL',
  rows: MemberPeriodSummaryRow[]
): PeriodAggregateMetrics {
  let gradedMemberCount = 0;
  let qualifiedMemberCount = 0;
  let eligibleSessionTotal = 0;
  let gradedSessionTotal = 0;

  let attendanceGradedTotal = 0;
  let onTimeCount = 0;
  let lateCount = 0;
  let absentExcusedCount = 0;
  let absentUnexcusedCount = 0;
  let absentTotalCount = 0;

  let attendedCameraGradedTotal = 0;
  let cameraOnCount = 0;
  let cameraOffCount = 0;

  let homeworkGradedTotal = 0;
  let homeworkOnTimeCount = 0;
  let homeworkLateCount = 0;
  let homeworkMissingCount = 0;

  let highlightTotal = 0;
  let approvedHonorTotal = 0;
  let totalIssues = 0;

  for (const r of rows) {
    if (r.gradedDays > 0) gradedMemberCount += 1;
    if (r.isPeriodQualified) qualifiedMemberCount += 1;
    eligibleSessionTotal += r.eligibleDays;
    gradedSessionTotal += r.gradedDays;

    attendanceGradedTotal += r.attendanceGradedDays;
    onTimeCount += r.onTimeCount;
    lateCount += r.lateCount;
    absentExcusedCount += r.absentExcusedCount;
    absentUnexcusedCount += r.absentUnexcusedCount;
    absentTotalCount += r.absentTotalCount;

    attendedCameraGradedTotal += r.attendedCameraGradedDays;
    cameraOnCount += r.cameraOnCount;
    cameraOffCount += r.cameraOffCount;

    homeworkGradedTotal += r.homeworkGradedDays;
    homeworkOnTimeCount += r.homeworkOnTimeCount;
    homeworkLateCount += r.homeworkLateCount;
    homeworkMissingCount += r.homeworkMissingCount;

    highlightTotal += r.highlightCount;
    approvedHonorTotal += r.approvedHonorCount;
    totalIssues += r.totalIssues;
  }

  const memberCount = rows.length;

  return {
    group,
    memberCount,
    gradedMemberCount,
    qualifiedMemberCount,
    qualifiedMemberRate:
      memberCount > 0
        ? Math.round((qualifiedMemberCount / memberCount) * 100)
        : 0,
    eligibleSessionTotal,
    gradedSessionTotal,
    attendanceGradedTotal,
    onTimeCount,
    lateCount,
    absentExcusedCount,
    absentUnexcusedCount,
    absentTotalCount,
    onTimeRate:
      attendanceGradedTotal > 0
        ? Math.round((onTimeCount / attendanceGradedTotal) * 100)
        : 0,
    attendedCameraGradedTotal,
    cameraOnCount,
    cameraOffCount,
    cameraRate:
      attendedCameraGradedTotal > 0
        ? Math.round((cameraOnCount / attendedCameraGradedTotal) * 100)
        : 0,
    homeworkGradedTotal,
    homeworkOnTimeCount,
    homeworkLateCount,
    homeworkMissingCount,
    homeworkRate:
      homeworkGradedTotal > 0
        ? Math.round((homeworkOnTimeCount / homeworkGradedTotal) * 100)
        : 0,
    highlightTotal,
    approvedHonorTotal,
    totalIssues,
  };
}

function evaluateMemberForDates(
  member: Member,
  studyDates: string[],
  logByKey: Map<string, DailyLog>,
  honorWeekNumbers: Set<number>,
  honorsByMemberAndWeek: Map<string, LearningHonorRecord>,
  weekLabelByNumber: Map<number, string>
): MemberPeriodSummaryRow {
  const dailyDetails: MemberPeriodDailyDetail[] = [];
  const eligibleGradedLogs: DailyLog[] = [];

  let eligibleDays = 0;

  for (const date of studyDates) {
    const notJoinedYet = isMemberNotJoinedYet(member, date);
    const inactiveOnDate = isMemberInactiveOnDate(member, date);
    const eligible = !notJoinedYet && !inactiveOnDate;

    if (eligible) {
      eligibleDays += 1;
    }

    const rawLog = logByKey.get(`${date}::${member.id}`) ?? null;
    const validGradedLog =
      eligible && rawLog && isLogGraded(rawLog) ? rawLog : null;

    if (validGradedLog) {
      eligibleGradedLogs.push(validGradedLog);
    }

    dailyDetails.push({
      date,
      log: validGradedLog,
      eligible,
      notJoinedYet,
      inactiveOnDate,
    });
  }

  let attendanceGradedDays = 0;
  let onTimeCount = 0;
  let lateCount = 0;
  let absentExcusedCount = 0;
  let absentUnexcusedCount = 0;

  let attendedCameraGradedDays = 0;
  let cameraOnCount = 0;
  let cameraOffCount = 0;

  let homeworkGradedDays = 0;
  let homeworkOnTimeCount = 0;
  let homeworkLateCount = 0;
  let homeworkMissingCount = 0;

  let highlightCount = 0;
  const notesList: string[] = [];

  for (const log of eligibleGradedLogs) {
    // 1. Điểm danh sáng
    if (log.attendance !== 'Chưa chấm') {
      attendanceGradedDays += 1;
      if (log.attendance === 'Đúng giờ') onTimeCount += 1;
      else if (log.attendance === 'Muộn') lateCount += 1;
      else if (log.attendance === 'Vắng CP') absentExcusedCount += 1;
      else if (log.attendance === 'Vắng') absentUnexcusedCount += 1;
    }

    // 2. Camera: chỉ tính trên các buổi học viên CÓ MẶT (Đúng giờ hoặc Muộn)
    if (
      (log.attendance === 'Đúng giờ' || log.attendance === 'Muộn') &&
      log.camera !== 'Chưa chấm'
    ) {
      attendedCameraGradedDays += 1;
      if (log.camera === 'Có') cameraOnCount += 1;
      else if (log.camera === 'Không') cameraOffCount += 1;
    }

    // 3. Bài tập tối
    if (log.homework !== 'Chưa chấm') {
      homeworkGradedDays += 1;
      if (log.homework === 'Đúng hạn') homeworkOnTimeCount += 1;
      else if (log.homework === 'Muộn' || log.homework === 'Muộn CP') {
        homeworkLateCount += 1;
      } else if (
        log.homework === 'Chưa nộp' ||
        log.homework === 'Không nộp'
      ) {
        homeworkMissingCount += 1;
      }
    }

    // 4. Điểm sáng & ghi chú
    if (log.homeworkFeedback.trim().length > 0) {
      highlightCount += 1;
    }
    if (log.morningNote.trim()) {
      notesList.push(
        `[${formatShortDateVN(log.date)} Sáng] ${log.morningNote.trim()}`
      );
    }
    if (log.generalNote.trim()) {
      notesList.push(
        `[${formatShortDateVN(log.date)}] ${log.generalNote.trim()}`
      );
    }
  }

  const absentTotalCount = absentExcusedCount + absentUnexcusedCount;
  const onTimeRate =
    attendanceGradedDays > 0
      ? Math.round((onTimeCount / attendanceGradedDays) * 100)
      : 0;
  const cameraRate =
    attendedCameraGradedDays > 0
      ? Math.round((cameraOnCount / attendedCameraGradedDays) * 100)
      : 0;
  const homeworkRate =
    homeworkGradedDays > 0
      ? Math.round((homeworkOnTimeCount / homeworkGradedDays) * 100)
      : 0;

  // Tính điểm kỷ luật tổng hợp trên các tiêu chí thực tế đã chấm
  const totalCriteriaChecks =
    attendanceGradedDays + attendedCameraGradedDays + homeworkGradedDays;
  const passedCriteriaChecks =
    onTimeCount + cameraOnCount + homeworkOnTimeCount;
  const disciplineScore =
    totalCriteriaChecks > 0
      ? Math.round((passedCriteriaChecks / totalCriteriaChecks) * 100)
      : 0;

  const totalIssues =
    lateCount +
    absentTotalCount +
    cameraOffCount +
    homeworkLateCount +
    homeworkMissingCount;

  const gradedDays = eligibleGradedLogs.length;
  const ungradedDays = Math.max(0, eligibleDays - gradedDays);

  // Đồng nhất 100% logic Đạt chuẩn với computeWeeklyDashboard
  const isPeriodQualified =
    gradedDays > 0 && eligibleGradedLogs.every(isLogPerfect);

  // Vinh danh thuộc kỳ
  const honorDetails: MemberPeriodSummaryRow['honorDetails'] = [];
  let approvedHonorCount = 0;
  let pendingHonorCount = 0;

  const sortedWeekNums = Array.from(honorWeekNumbers).sort((a, b) => a - b);
  for (const wn of sortedWeekNums) {
    const h = honorsByMemberAndWeek.get(`${wn}::${member.id}`);
    if (!h) continue;
    if (h.nominationStatus === 'approved') {
      approvedHonorCount += 1;
      honorDetails.push({
        weekNumber: wn,
        weekLabel: weekLabelByNumber.get(wn) ?? `Tuần ${wn}`,
        status: 'approved',
        reason: h.reason.trim(),
      });
    } else if (h.nominationStatus === 'pending') {
      pendingHonorCount += 1;
      honorDetails.push({
        weekNumber: wn,
        weekLabel: weekLabelByNumber.get(wn) ?? `Tuần ${wn}`,
        status: 'pending',
        reason: h.reason.trim(),
      });
    }
  }

  // Xác định nhãn vòng đời học viên chính xác trong kỳ đang xem
  const firstDate = studyDates[0] ?? '';
  const lastDate = studyDates[studyDates.length - 1] ?? '';

  let lifecycle: MemberPeriodLifecycle = 'active';
  let lifecycleLabel = 'Đang hoạt động';

  if (eligibleDays === 0 && gradedDays === 0) {
    lifecycle = 'inactive_out';
    if (member.status === 'inactive' && member.inactiveDate) {
      lifecycleLabel = `Nghỉ từ ${formatShortDateVN(member.inactiveDate)}`;
    } else if (firstDate && member.joinedDate > lastDate) {
      lifecycleLabel = `Vào từ ${formatShortDateVN(member.joinedDate)}`;
    } else {
      lifecycleLabel = 'Không hoạt động';
    }
  } else if (
    member.status === 'inactive' &&
    member.inactiveDate &&
    (!firstDate || member.inactiveDate > firstDate)
  ) {
    lifecycle = 'left_mid';
    lifecycleLabel = `Nghỉ từ ${formatShortDateVN(member.inactiveDate)}`;
  } else if (firstDate && member.joinedDate && member.joinedDate > firstDate) {
    lifecycle = 'joined_mid';
    lifecycleLabel = `Vào từ ${formatShortDateVN(member.joinedDate)}`;
  }

  return {
    member,
    lifecycle,
    lifecycleLabel,
    eligibleDays,
    gradedDays,
    ungradedDays,
    attendanceGradedDays,
    onTimeCount,
    lateCount,
    absentExcusedCount,
    absentUnexcusedCount,
    absentTotalCount,
    onTimeRate,
    attendedCameraGradedDays,
    cameraOnCount,
    cameraOffCount,
    cameraRate,
    homeworkGradedDays,
    homeworkOnTimeCount,
    homeworkLateCount,
    homeworkMissingCount,
    homeworkRate,
    highlightCount,
    approvedHonorCount,
    pendingHonorCount,
    honorDetails,
    totalIssues,
    disciplineScore,
    isPeriodQualified,
    notesSummary: notesList.join(' | '),
    dailyDetails,
  };
}

export function computeLearningPeriodSummary(params: {
  mode: SummaryPeriodMode;
  selectedWeekNumber: number;
  selectedMonthKey: string;
  weeks: WeekConfig[];
  members: Member[];
  logs: DailyLog[];
  learningHonors: LearningHonorRecord[];
  groupIds?: GroupId[];
}): LearningPeriodSummaryReport {
  const {
    mode,
    selectedWeekNumber,
    selectedMonthKey,
    weeks,
    members,
    logs,
    learningHonors,
    groupIds,
  } = params;

  const sortedMembers = [...members].sort((a, b) => a.stt - b.stt);
  const logByKey = buildDeduplicatedLogMap(logs);
  const weekLabelByNumber = new Map<number, string>(
    weeks.map((w) => [w.weekNumber, w.label])
  );
  const honorsByMemberAndWeek = new Map<string, LearningHonorRecord>();
  for (const h of learningHonors) {
    honorsByMemberAndWeek.set(`${h.weekNumber}::${h.memberId}`, h);
  }

  let studyDates: string[] = [];
  let honorWeekNumbers = new Set<number>();
  let periodKey = '';
  let periodTitle = '';
  let periodSubtitle = '';
  const monthlyWeekBreakdown: MonthlyWeekBreakdownItem[] = [];

  if (mode === 'week') {
    const targetWeek =
      weeks.find((w) => w.weekNumber === selectedWeekNumber) ?? weeks[0];
    if (targetWeek) {
      studyDates = resolveEffectiveWeekDates(targetWeek, logs);
      honorWeekNumbers = new Set<number>([targetWeek.weekNumber]);
      periodKey = `tuan-${targetWeek.weekNumber}`;
      periodTitle = `${targetWeek.label}${
        targetWeek.topic ? `: ${targetWeek.topic}` : ''
      }`;
      const startLabel = formatDateVN(studyDates[0] ?? targetWeek.startDate);
      const endLabel = formatDateVN(
        studyDates[studyDates.length - 1] ?? targetWeek.endDate
      );
      periodSubtitle = `${startLabel} – ${endLabel} • ${studyDates.length} buổi học`;
    } else {
      periodKey = `tuan-${selectedWeekNumber}`;
      periodTitle = `Tuần ${selectedWeekNumber}`;
      periodSubtitle = 'Chưa có cấu hình tuần học';
    }
  } else {
    const availableMonths = getAvailableSummaryMonths(weeks, logs);
    const targetMonth =
      availableMonths.find((m) => m.monthKey === selectedMonthKey) ??
      availableMonths[availableMonths.length - 1];

    if (targetMonth) {
      studyDates = targetMonth.studyDates;
      honorWeekNumbers = new Set<number>(targetMonth.primaryWeekNumbers);
      periodKey = `thang-${targetMonth.monthKey}`;
      periodTitle = `Tổng Hợp ${targetMonth.label}`;
      const weekNames = targetMonth.overlappingWeeks
        .map((ow) => ow.week.label)
        .join(', ');
      const dateSpanText =
        studyDates.length > 0
          ? `${formatDateVN(studyDates[0])} – ${formatDateVN(
              studyDates[studyDates.length - 1]
            )} • ${studyDates.length} buổi học`
          : 'Chưa có buổi học';
      periodSubtitle = weekNames
        ? `${dateSpanText} (${weekNames})`
        : dateSpanText;

      // Tính bảng diễn biến qua từng tuần nằm trong tháng này
      for (const ow of targetMonth.overlappingWeeks) {
        if (ow.datesInMonth.length === 0) continue;
        const weekHonorSet = new Set<number>([ow.week.weekNumber]);
        const subRows = sortedMembers
          .map((m) =>
            evaluateMemberForDates(
              m,
              ow.datesInMonth,
              logByKey,
              weekHonorSet,
              honorsByMemberAndWeek,
              weekLabelByNumber
            )
          )
          .filter((r) => r.eligibleDays > 0 || r.gradedDays > 0);

        const agg = computeAggregateForRows('ALL', subRows);
        monthlyWeekBreakdown.push({
          weekNumber: ow.week.weekNumber,
          weekLabel: ow.week.label,
          topic: ow.week.topic,
          datesInMonth: ow.datesInMonth,
          rangeText: `${formatShortDateVN(
            ow.datesInMonth[0]
          )} – ${formatShortDateVN(
            ow.datesInMonth[ow.datesInMonth.length - 1]
          )}`,
          memberCount: agg.memberCount,
          qualifiedCount: agg.qualifiedMemberCount,
          qualifiedRate: agg.qualifiedMemberRate,
          onTimeRate: agg.onTimeRate,
          cameraRate: agg.cameraRate,
          homeworkRate: agg.homeworkRate,
          onTimeCount: agg.onTimeCount,
          attendanceGradedCount: agg.attendanceGradedTotal,
          cameraOnCount: agg.cameraOnCount,
          attendedCameraCount: agg.attendedCameraGradedTotal,
          homeworkOnTimeCount: agg.homeworkOnTimeCount,
          homeworkGradedCount: agg.homeworkGradedTotal,
        });
      }
    } else {
      periodKey = `thang-${selectedMonthKey || 'hien-tai'}`;
      periodTitle = selectedMonthKey
        ? `Tổng Hợp ${formatMonthKeyVN(selectedMonthKey)}`
        : 'Tổng Hợp Tháng';
      periodSubtitle = 'Chưa có dữ liệu tháng';
    }
  }

  const allEvaluated = sortedMembers.map((member) =>
    evaluateMemberForDates(
      member,
      studyDates,
      logByKey,
      honorWeekNumbers,
      honorsByMemberAndWeek,
      weekLabelByNumber
    )
  );

  const rows: MemberPeriodSummaryRow[] = [];
  const inactiveExcludedRows: MemberPeriodSummaryRow[] = [];

  for (const r of allEvaluated) {
    if (
      r.eligibleDays > 0 ||
      r.gradedDays > 0 ||
      (studyDates.length === 0 && r.member.status === 'active')
    ) {
      rows.push(r);
    } else {
      inactiveExcludedRows.push(r);
    }
  }

  const resolvedGroups =
    groupIds && groupIds.length > 0
      ? sortGroupIds([...groupIds, ...rows.map((r) => r.member.group)])
      : getGroupIds(
          undefined,
          rows.map((r) => r.member.group)
        );

  const groupAggregates: Record<GroupId, PeriodAggregateMetrics> = {};
  for (const gId of resolvedGroups) {
    groupAggregates[gId] = computeAggregateForRows(
      gId,
      rows.filter((r) => r.member.group === gId)
    );
  }

  const classAggregate = computeAggregateForRows('ALL', rows);

  return {
    mode,
    periodKey,
    periodTitle,
    periodSubtitle,
    studyDates,
    rows,
    inactiveExcludedRows,
    groupAggregates,
    classAggregate,
    monthlyWeekBreakdown,
  };
}
