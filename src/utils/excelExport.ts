import * as XLSX from 'xlsx';
import {
  DailyLog,
  getGroupDisplayName,
  getGroupIds,
  getGroupSheetName,
  GroupId,
  LearningHonorRecord,
  Member,
  WeekConfig,
} from '../types';
import {
  formatDateVN,
  formatShortDateVN,
  getWeekdayVN,
  isLogGraded,
  isMemberActiveInWeek,
  isMemberEligibleOnDate,
  isMemberInactiveOnDate,
  isMemberNotJoinedYet,
} from './analytics';
import {
  LearningPeriodSummaryReport,
  MemberPeriodSummaryRow,
  PeriodAggregateMetrics,
} from './summaryAnalytics';

export interface WeeklySummaryExportRow {
  STT: number;
  Nhóm: string;
  'Họ tên': string;
  'Trạng thái': string;
  'Đúng giờ': number;
  Muộn: number;
  Vắng: number;
  'Tắt cam': number;
  'Nộp bài đúng hạn': number;
  'Tổng lượt lưu ý': number;
  'Vinh danh tuần': string;
  'Ghi chú': string;
}

function getMemberLifecycleLabel(member: Member, week: WeekConfig): string {
  if (member.status === 'inactive') {
    return member.inactiveDate
      ? `Nghỉ từ ${formatShortDateVN(member.inactiveDate)}`
      : 'Không hoạt động';
  }
  const firstDay = week.studyDates[0];
  if (firstDay && member.joinedDate && member.joinedDate > firstDay) {
    return `Mới vào từ ${formatShortDateVN(member.joinedDate)}`;
  }
  return 'Đang hoạt động';
}

export function buildWeeklySummaryRows(
  week: WeekConfig,
  members: Member[],
  logs: DailyLog[],
  groupNames?: Record<GroupId, string>,
  learningHonors: LearningHonorRecord[] = []
): WeeklySummaryExportRow[] {
  const honorByMember = new Map<string, LearningHonorRecord>();
  for (const h of learningHonors) {
    if (h.weekNumber === week.weekNumber) {
      honorByMember.set(h.memberId, h);
    }
  }
  const dateSet = new Set(week.studyDates);
  const weekLogs = logs.filter((l) => dateSet.has(l.date));
  const logsByMember = new Map<string, DailyLog[]>();

  for (const log of weekLogs) {
    const arr = logsByMember.get(log.memberId) ?? [];
    arr.push(log);
    logsByMember.set(log.memberId, arr);
  }

  const orderedMembers = [...members]
    .filter(
      (m) => isMemberActiveInWeek(m, week.studyDates) || logsByMember.has(m.id)
    )
    .sort((a, b) => a.stt - b.stt);

  return orderedMembers.map((member) => {
    const memberLogs = (logsByMember.get(member.id) ?? [])
      .filter((l) => isMemberEligibleOnDate(member, l.date))
      .sort((a, b) => a.date.localeCompare(b.date));

    let onTime = 0;
    let late = 0;
    let absent = 0;
    let cameraOff = 0;
    let homeworkOnTime = 0;
    let totalIssues = 0;
    const notes: string[] = [];

    for (const log of memberLogs) {
      if (log.attendance === 'Đúng giờ') onTime += 1;
      if (log.attendance === 'Muộn') {
        late += 1;
        totalIssues += 1;
      }
      if (log.attendance === 'Vắng' || log.attendance === 'Vắng CP') {
        absent += 1;
        totalIssues += 1;
      }
      if (
        (log.attendance === 'Đúng giờ' || log.attendance === 'Muộn') &&
        log.camera === 'Không'
      ) {
        cameraOff += 1;
        totalIssues += 1;
      }
      if (log.homework === 'Đúng hạn') {
        homeworkOnTime += 1;
      } else if (log.homework !== 'Chưa chấm') {
        totalIssues += 1;
      }

      if (log.morningNote.trim()) {
        notes.push(`[${formatShortDateVN(log.date)} Sáng] ${log.morningNote.trim()}`);
      }
      if (log.generalNote.trim()) {
        notes.push(`[${formatShortDateVN(log.date)}] ${log.generalNote.trim()}`);
      }
    }

    const honor = honorByMember.get(member.id);
    const honorLabel =
      honor?.nominationStatus === 'approved'
        ? 'Được duyệt vinh danh'
        : honor?.nominationStatus === 'pending'
          ? 'Nhóm đề xuất'
          : '';

    return {
      STT: member.stt,
      Nhóm: getGroupDisplayName(member.group, groupNames),
      'Họ tên': member.fullName,
      'Trạng thái': getMemberLifecycleLabel(member, week),
      'Đúng giờ': onTime,
      Muộn: late,
      Vắng: absent,
      'Tắt cam': cameraOff,
      'Nộp bài đúng hạn': homeworkOnTime,
      'Tổng lượt lưu ý': totalIssues,
      'Vinh danh tuần': honorLabel,
      'Ghi chú': notes.join(' | '),
    };
  });
}

export function buildGroupDetailRows(
  week: WeekConfig,
  group: GroupId,
  members: Member[],
  logs: DailyLog[]
): Array<Record<string, string>> {
  const groupMembers = members
    .filter((m) => m.group === group)
    .sort((a, b) => a.stt - b.stt);
  const logByKey = new Map<string, DailyLog>(
    logs.map((l) => [`${l.date}::${l.memberId}`, l])
  );

  const rows: Array<Record<string, string>> = [];

  for (const date of week.studyDates) {
    for (const member of groupMembers) {
      const existing = logByKey.get(`${date}::${member.id}`);

      if (isMemberInactiveOnDate(member, date) && !existing) {
        continue;
      }

      if (isMemberNotJoinedYet(member, date)) {
        rows.push({
          Ngày: formatDateVN(date),
          'Họ tên': member.fullName,
          'Điểm danh': 'Chưa tham gia',
          'Ghi chú sáng': '',
          Camera: 'Chưa tham gia',
          'Bài tập': 'Chưa tham gia',
          'Nhận xét bài': '',
          'Ghi chú chung': `Tham gia từ ${formatDateVN(member.joinedDate)}`,
        });
        continue;
      }

      rows.push({
        Ngày: formatDateVN(date),
        'Họ tên': member.fullName,
        'Điểm danh': existing?.attendance ?? 'Chưa chấm',
        'Ghi chú sáng': existing?.morningNote ?? '',
        Camera: existing?.camera ?? 'Chưa chấm',
        'Bài tập': existing?.homework ?? 'Chưa chấm',
        'Nhận xét bài': existing?.homeworkFeedback ?? '',
        'Ghi chú chung': existing?.generalNote ?? '',
      });
    }
  }

  return rows;
}

export function buildWeekWorkbook(
  week: WeekConfig,
  members: Member[],
  logs: DailyLog[],
  groupNames?: Record<GroupId, string>,
  learningHonors: LearningHonorRecord[] = []
): XLSX.WorkBook {
  const workbook = XLSX.utils.book_new();

  // Sheet 1: Tong_hop_tuan
  const summaryRows = buildWeeklySummaryRows(
    week,
    members,
    logs,
    groupNames,
    learningHonors
  );
  const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
  summarySheet['!cols'] = [
    { wch: 6 },
    { wch: 12 },
    { wch: 24 },
    { wch: 18 },
    { wch: 10 },
    { wch: 8 },
    { wch: 8 },
    { wch: 10 },
    { wch: 16 },
    { wch: 15 },
    { wch: 20 },
    { wch: 44 },
  ];
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Tong_hop_tuan');

  // Sheet 2..N: Nhom_1 .. Nhom_N
  const activeGroupIds = getGroupIds(
    groupNames,
    members.map((m) => m.group)
  );
  for (const groupId of activeGroupIds) {
    const groupRows = buildGroupDetailRows(week, groupId, members, logs);
    const groupSheet = XLSX.utils.json_to_sheet(
      groupRows.length > 0
        ? groupRows
        : [
            {
              Ngày: '',
              'Họ tên': '(Chưa có dữ liệu)',
              'Điểm danh': '',
              'Ghi chú sáng': '',
              Camera: '',
              'Bài tập': '',
              'Nhận xét bài': '',
              'Ghi chú chung': '',
            },
          ]
    );
    groupSheet['!cols'] = [
      { wch: 12 },
      { wch: 24 },
      { wch: 14 },
      { wch: 30 },
      { wch: 12 },
      { wch: 14 },
      { wch: 38 },
      { wch: 30 },
    ];
    XLSX.utils.book_append_sheet(
      workbook,
      groupSheet,
      getGroupSheetName(groupId)
    );
  }

  return workbook;
}

function sanitizeExcelText(value: string): string {
  return escapeSpreadsheetFormula(value ?? '');
}

export function exportWeekToExcel(
  week: WeekConfig,
  members: Member[],
  logs: DailyLog[],
  groupNames?: Record<GroupId, string>,
  learningHonors: LearningHonorRecord[] = []
): number {
  const workbook = buildWeekWorkbook(
    week,
    members,
    logs,
    groupNames,
    learningHonors
  );
  // Chống Spreadsheet Formula Injection cho mọi ô văn bản tự do trước khi xuất .xlsx
  for (const sheetName of workbook.SheetNames) {
    const ws = workbook.Sheets[sheetName];
    for (const addr of Object.keys(ws)) {
      if (addr.startsWith('!')) continue;
      const cell = ws[addr] as XLSX.CellObject;
      if (cell && cell.t === 's' && typeof cell.v === 'string') {
        cell.v = sanitizeExcelText(cell.v);
      }
    }
  }
  const filename = `lop-nhan-sinh-tuan-${week.weekNumber}.xlsx`;
  XLSX.writeFile(workbook, filename);
  return buildWeeklySummaryRows(
    week,
    members,
    logs,
    groupNames,
    learningHonors
  ).length;
}

function escapeSpreadsheetFormula(raw: string): string {
  if (/^[\s]*[=+\-@\t\r]/.test(raw)) {
    return `'${raw}`;
  }
  return raw;
}

function sanitizeTsvCell(value: string | number): string {
  if (typeof value === 'number') return String(value);
  const cleaned = String(value ?? '')
    .replace(/\t/g, ' ')
    .replace(/\r?\n/g, ' ')
    .trim();
  return escapeSpreadsheetFormula(cleaned);
}

export function buildWeekSummaryTsv(
  week: WeekConfig,
  members: Member[],
  logs: DailyLog[],
  groupNames?: Record<GroupId, string>,
  learningHonors: LearningHonorRecord[] = []
): string {
  const rows = buildWeeklySummaryRows(
    week,
    members,
    logs,
    groupNames,
    learningHonors
  );
  const headers: Array<keyof WeeklySummaryExportRow> = [
    'STT',
    'Nhóm',
    'Họ tên',
    'Trạng thái',
    'Đúng giờ',
    'Muộn',
    'Vắng',
    'Tắt cam',
    'Nộp bài đúng hạn',
    'Tổng lượt lưu ý',
    'Vinh danh tuần',
    'Ghi chú',
  ];

  const lines = [
    headers.join('\t'),
    ...rows.map((row) =>
      headers.map((header) => sanitizeTsvCell(row[header])).join('\t')
    ),
  ];

  return lines.join('\n');
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export async function copyWeekSummaryForGoogleSheets(
  week: WeekConfig,
  members: Member[],
  logs: DailyLog[],
  groupNames?: Record<GroupId, string>,
  learningHonors: LearningHonorRecord[] = []
): Promise<boolean> {
  const tsv = buildWeekSummaryTsv(
    week,
    members,
    logs,
    groupNames,
    learningHonors
  );
  return copyTextToClipboard(tsv);
}

// ============================================================================
// Xuất Tổng Hợp Học Tập Cả Lớp (Theo Tuần & Theo Tháng)
// ============================================================================

export interface PeriodSummaryExportRow {
  STT: number | string;
  Nhóm: string;
  'Họ tên': string;
  'Trạng thái': string;
  'Buổi đã chấm': number;
  'Buổi đủ ĐK': number;
  'Đúng giờ': number;
  'Tỷ lệ Đúng giờ (%)': number;
  Muộn: number;
  'Vắng CP': number;
  'Vắng KP': number;
  'Mở cam': number;
  'Tỷ lệ Mở cam (%)': number;
  'Tắt cam': number;
  'Bài đúng hạn': number;
  'Tỷ lệ Bài đúng hạn (%)': number;
  'Bài muộn': number;
  'Thiếu bài': number;
  'Điểm sáng': number;
  'Vinh danh': string;
  'Tổng lưu ý': number;
  'Kết quả kỳ': string;
  'Ghi chú': string;
}

function formatRowHonorText(row: MemberPeriodSummaryRow): string {
  const approved = row.honorDetails.filter((h) => h.status === 'approved');
  const pending = row.honorDetails.filter((h) => h.status === 'pending');

  if (approved.length > 0) {
    const labels = approved.map((h) => h.weekLabel).join(', ');
    return approved.length === 1
      ? `Được duyệt (${labels})`
      : `${approved.length} lần (${labels})`;
  }
  if (pending.length > 0) {
    const labels = pending.map((h) => h.weekLabel).join(', ');
    return `Nhóm đề xuất (${labels})`;
  }
  return '';
}

function formatRowResultText(row: MemberPeriodSummaryRow): string {
  if (row.gradedDays === 0) return 'Chưa chấm';
  if (row.isPeriodQualified) return 'Đạt chuẩn';
  if (row.totalIssues > 0) return `Cần lưu ý (${row.totalIssues})`;
  return 'Đã chấm';
}

function buildAggregateSummaryExportRow(
  label: string,
  groupName: string,
  agg: PeriodAggregateMetrics
): PeriodSummaryExportRow {
  return {
    STT: '',
    Nhóm: groupName,
    'Họ tên': label,
    'Trạng thái': `${agg.memberCount} học viên`,
    'Buổi đã chấm': agg.gradedSessionTotal,
    'Buổi đủ ĐK': agg.eligibleSessionTotal,
    'Đúng giờ': agg.onTimeCount,
    'Tỷ lệ Đúng giờ (%)': agg.onTimeRate,
    Muộn: agg.lateCount,
    'Vắng CP': agg.absentExcusedCount,
    'Vắng KP': agg.absentUnexcusedCount,
    'Mở cam': agg.cameraOnCount,
    'Tỷ lệ Mở cam (%)': agg.cameraRate,
    'Tắt cam': agg.cameraOffCount,
    'Bài đúng hạn': agg.homeworkOnTimeCount,
    'Tỷ lệ Bài đúng hạn (%)': agg.homeworkRate,
    'Bài muộn': agg.homeworkLateCount,
    'Thiếu bài': agg.homeworkMissingCount,
    'Điểm sáng': agg.highlightTotal,
    'Vinh danh':
      agg.approvedHonorTotal > 0 ? `${agg.approvedHonorTotal} lượt duyệt` : '',
    'Tổng lưu ý': agg.totalIssues,
    'Kết quả kỳ': `Đạt chuẩn: ${agg.qualifiedMemberCount}/${agg.memberCount} (${agg.qualifiedMemberRate}%)`,
    'Ghi chú': '',
  };
}

export function buildPeriodSummaryExportRows(
  report: LearningPeriodSummaryReport,
  groupNames?: Record<GroupId, string>,
  lockedGroupFilter?: GroupId | null
): PeriodSummaryExportRow[] {
  const sourceRows = lockedGroupFilter
    ? report.rows.filter((r) => r.member.group === lockedGroupFilter)
    : report.rows;

  const memberExportRows: PeriodSummaryExportRow[] = sourceRows.map((row) => ({
    STT: row.member.stt,
    Nhóm: getGroupDisplayName(row.member.group, groupNames),
    'Họ tên': row.member.fullName,
    'Trạng thái': row.lifecycleLabel,
    'Buổi đã chấm': row.gradedDays,
    'Buổi đủ ĐK': row.eligibleDays,
    'Đúng giờ': row.onTimeCount,
    'Tỷ lệ Đúng giờ (%)': row.onTimeRate,
    Muộn: row.lateCount,
    'Vắng CP': row.absentExcusedCount,
    'Vắng KP': row.absentUnexcusedCount,
    'Mở cam': row.cameraOnCount,
    'Tỷ lệ Mở cam (%)': row.cameraRate,
    'Tắt cam': row.cameraOffCount,
    'Bài đúng hạn': row.homeworkOnTimeCount,
    'Tỷ lệ Bài đúng hạn (%)': row.homeworkRate,
    'Bài muộn': row.homeworkLateCount,
    'Thiếu bài': row.homeworkMissingCount,
    'Điểm sáng': row.highlightCount,
    'Vinh danh': formatRowHonorText(row),
    'Tổng lưu ý': row.totalIssues,
    'Kết quả kỳ': formatRowResultText(row),
    'Ghi chú': row.notesSummary,
  }));

  if (lockedGroupFilter) {
    const grpAgg = report.groupAggregates[lockedGroupFilter];
    if (grpAgg) {
      const grpName = getGroupDisplayName(lockedGroupFilter, groupNames);
      memberExportRows.push(
        buildAggregateSummaryExportRow(
          `TỔNG ${grpName.toUpperCase()}`,
          grpName,
          grpAgg
        )
      );
    }
  } else {
    const activeGroupIds = getGroupIds(
      groupNames,
      Object.keys(report.groupAggregates)
    );
    for (const g of activeGroupIds) {
      const grpAgg = report.groupAggregates[g];
      if (!grpAgg) continue;
      const grpName = getGroupDisplayName(g, groupNames);
      memberExportRows.push(
        buildAggregateSummaryExportRow(
          `TỔNG ${grpName.toUpperCase()}`,
          grpName,
          grpAgg
        )
      );
    }
    memberExportRows.push(
      buildAggregateSummaryExportRow(
        'TỔNG CẢ LỚP',
        'Cả lớp',
        report.classAggregate
      )
    );
  }

  return memberExportRows;
}

function buildPeriodGroupDetailRows(
  studyDates: string[],
  group: GroupId,
  members: Member[],
  logs: DailyLog[]
): Array<Record<string, string>> {
  const groupMembers = members
    .filter((m) => m.group === group)
    .sort((a, b) => a.stt - b.stt);

  const logByKey = new Map<string, DailyLog>();
  for (const log of logs) {
    if (!log.date || !log.memberId) continue;
    const key = `${log.date}::${log.memberId}`;
    const prev = logByKey.get(key);
    if (!prev || (!isLogGraded(prev) && isLogGraded(log))) {
      logByKey.set(key, log);
    }
  }

  const rows: Array<Record<string, string>> = [];

  for (const date of studyDates) {
    const dateLabel = `${getWeekdayVN(date)} ${formatDateVN(date)}`.trim();
    for (const member of groupMembers) {
      const existing = logByKey.get(`${date}::${member.id}`);

      if (isMemberInactiveOnDate(member, date) && !existing) {
        continue;
      }

      if (isMemberNotJoinedYet(member, date)) {
        rows.push({
          Ngày: dateLabel,
          'Họ tên': member.fullName,
          'Điểm danh': 'Chưa tham gia',
          'Ghi chú sáng': '',
          Camera: 'Chưa tham gia',
          'Bài tập': 'Chưa tham gia',
          'Nhận xét bài': '',
          'Ghi chú chung': `Tham gia từ ${formatDateVN(member.joinedDate)}`,
        });
        continue;
      }

      rows.push({
        Ngày: dateLabel,
        'Họ tên': member.fullName,
        'Điểm danh': existing?.attendance ?? 'Chưa chấm',
        'Ghi chú sáng': existing?.morningNote ?? '',
        Camera: existing?.camera ?? 'Chưa chấm',
        'Bài tập': existing?.homework ?? 'Chưa chấm',
        'Nhận xét bài': existing?.homeworkFeedback ?? '',
        'Ghi chú chung': existing?.generalNote ?? '',
      });
    }
  }

  return rows;
}

function slugifyVietnamese(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function exportPeriodSummaryToExcel(params: {
  report: LearningPeriodSummaryReport;
  members: Member[];
  logs: DailyLog[];
  cohortName?: string;
  groupNames?: Record<GroupId, string>;
  lockedGroupFilter?: GroupId | null;
}): number {
  const {
    report,
    members,
    logs,
    cohortName = 'Nhân Sinh',
    groupNames,
    lockedGroupFilter = null,
  } = params;

  const workbook = XLSX.utils.book_new();

  const summaryRows = buildPeriodSummaryExportRows(
    report,
    groupNames,
    lockedGroupFilter
  );
  const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
  summarySheet['!cols'] = [
    { wch: 6 },
    { wch: 13 },
    { wch: 24 },
    { wch: 18 },
    { wch: 12 },
    { wch: 11 },
    { wch: 10 },
    { wch: 16 },
    { wch: 8 },
    { wch: 9 },
    { wch: 9 },
    { wch: 9 },
    { wch: 16 },
    { wch: 9 },
    { wch: 12 },
    { wch: 18 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 22 },
    { wch: 11 },
    { wch: 24 },
    { wch: 46 },
  ];
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Tong_hop_ca_lop');

  const activeGroupIds = getGroupIds(
    groupNames,
    members.map((m) => m.group)
  );
  const targetGroups = lockedGroupFilter ? [lockedGroupFilter] : activeGroupIds;
  for (const groupId of targetGroups) {
    const groupRows = buildPeriodGroupDetailRows(
      report.studyDates,
      groupId,
      members,
      logs
    );
    const groupSheet = XLSX.utils.json_to_sheet(
      groupRows.length > 0
        ? groupRows
        : [
            {
              Ngày: '',
              'Họ tên': '(Chưa có dữ liệu)',
              'Điểm danh': '',
              'Ghi chú sáng': '',
              Camera: '',
              'Bài tập': '',
              'Nhận xét bài': '',
              'Ghi chú chung': '',
            },
          ]
    );
    groupSheet['!cols'] = [
      { wch: 15 },
      { wch: 24 },
      { wch: 14 },
      { wch: 30 },
      { wch: 12 },
      { wch: 14 },
      { wch: 38 },
      { wch: 30 },
    ];
    XLSX.utils.book_append_sheet(
      workbook,
      groupSheet,
      getGroupSheetName(groupId)
    );
  }

  for (const sheetName of workbook.SheetNames) {
    const ws = workbook.Sheets[sheetName];
    for (const addr of Object.keys(ws)) {
      if (addr.startsWith('!')) continue;
      const cell = ws[addr] as XLSX.CellObject;
      if (cell && cell.t === 's' && typeof cell.v === 'string') {
        cell.v = sanitizeExcelText(cell.v);
      }
    }
  }

  const cohortSlug = slugifyVietnamese(cohortName) || 'nhan-sinh';
  const groupSuffix = lockedGroupFilter
    ? `-${lockedGroupFilter.toLowerCase()}`
    : '';
  const filename = `tong-hop-hoc-tap-${cohortSlug}-${report.periodKey}${groupSuffix}.xlsx`;
  XLSX.writeFile(workbook, filename);

  return lockedGroupFilter
    ? report.rows.filter((r) => r.member.group === lockedGroupFilter).length
    : report.rows.length;
}

export async function copyPeriodSummaryForGoogleSheets(
  report: LearningPeriodSummaryReport,
  groupNames?: Record<GroupId, string>,
  lockedGroupFilter?: GroupId | null
): Promise<boolean> {
  const rows = buildPeriodSummaryExportRows(
    report,
    groupNames,
    lockedGroupFilter
  );
  const headers: Array<keyof PeriodSummaryExportRow> = [
    'STT',
    'Nhóm',
    'Họ tên',
    'Trạng thái',
    'Buổi đã chấm',
    'Buổi đủ ĐK',
    'Đúng giờ',
    'Tỷ lệ Đúng giờ (%)',
    'Muộn',
    'Vắng CP',
    'Vắng KP',
    'Mở cam',
    'Tỷ lệ Mở cam (%)',
    'Tắt cam',
    'Bài đúng hạn',
    'Tỷ lệ Bài đúng hạn (%)',
    'Bài muộn',
    'Thiếu bài',
    'Điểm sáng',
    'Vinh danh',
    'Tổng lưu ý',
    'Kết quả kỳ',
    'Ghi chú',
  ];

  const lines = [
    headers.join('\t'),
    ...rows.map((row) =>
      headers.map((header) => sanitizeTsvCell(row[header])).join('\t')
    ),
  ];

  return copyTextToClipboard(lines.join('\n'));
}

export function buildPeriodSummaryZaloText(params: {
  report: LearningPeriodSummaryReport;
  cohortName?: string;
  groupNames?: Record<GroupId, string>;
  lockedGroupFilter?: GroupId | null;
}): string {
  const {
    report,
    cohortName = 'Nhân Sinh',
    groupNames,
    lockedGroupFilter = null,
  } = params;

  const agg = lockedGroupFilter
    ? report.groupAggregates[lockedGroupFilter]
    : report.classAggregate;

  const scopeLabel = lockedGroupFilter
    ? `${getGroupDisplayName(lockedGroupFilter, groupNames)} (${agg.memberCount} học viên)`
    : `Cả lớp (${agg.memberCount} học viên)`;

  const lines: string[] = [
    `BÁO CÁO TỔNG HỢP HỌC TẬP — ${cohortName.trim().toUpperCase()}`,
    `Kỳ: ${report.periodTitle}`,
    `Thời gian: ${report.periodSubtitle}`,
    `Phạm vi: ${scopeLabel}`,
    '------------------------------',
    `1. CHỈ SỐ KỶ LUẬT HỌC TẬP:`,
    `- Đạt chuẩn trọn kỳ: ${agg.qualifiedMemberCount}/${agg.memberCount} HV (${agg.qualifiedMemberRate}%)`,
    `- Vào lớp đúng giờ: ${agg.onTimeCount}/${agg.attendanceGradedTotal} lượt (${agg.onTimeRate}%)`,
    `- Bật camera (khi có mặt): ${agg.cameraOnCount}/${agg.attendedCameraGradedTotal} lượt (${agg.cameraRate}%)`,
    `- Nộp bài đúng hạn: ${agg.homeworkOnTimeCount}/${agg.homeworkGradedTotal} lượt (${agg.homeworkRate}%)`,
  ];

  if (!lockedGroupFilter) {
    const activeGroupIds = getGroupIds(
      groupNames,
      Object.keys(report.groupAggregates)
    );
    lines.push('', `2. TỔNG KẾT ${activeGroupIds.length} NHÓM:`);
    for (const g of activeGroupIds) {
      const ga = report.groupAggregates[g];
      if (!ga) continue;
      const grpName = getGroupDisplayName(g, groupNames);
      lines.push(
        `- ${grpName}: Đạt chuẩn ${ga.qualifiedMemberCount}/${ga.memberCount} (${ga.qualifiedMemberRate}%) | Đúng giờ ${ga.onTimeRate}% | Cam ${ga.cameraRate}% | Bài ${ga.homeworkRate}%`
      );
    }
  }

  if (
    !lockedGroupFilter &&
    report.mode === 'month' &&
    report.monthlyWeekBreakdown.length > 0
  ) {
    lines.push('', '3. DIỄN BIẾN QUA CÁC TUẦN TRONG THÁNG:');
    for (const wb of report.monthlyWeekBreakdown) {
      lines.push(
        `- ${wb.weekLabel} (${wb.rangeText}): Đạt chuẩn ${wb.qualifiedCount}/${wb.memberCount} (${wb.qualifiedRate}%) | Đúng giờ ${wb.onTimeRate}% | Bài ${wb.homeworkRate}%`
      );
    }
  }

  const scopedRows = lockedGroupFilter
    ? report.rows.filter((r) => r.member.group === lockedGroupFilter)
    : report.rows;
  const honoredRows = scopedRows.filter((r) => r.approvedHonorCount > 0);

  if (honoredRows.length > 0) {
    lines.push('', 'VINH DANH HỌC TẬP TRONG KỲ:');
    for (const r of honoredRows) {
      const grpName = getGroupDisplayName(r.member.group, groupNames);
      const weekText = r.honorDetails
        .filter((h) => h.status === 'approved')
        .map((h) => h.weekLabel)
        .join(', ');
      lines.push(`- ${r.member.fullName} (${grpName}) — ${weekText}`);
    }
  }

  return lines.join('\n');
}
