import * as XLSX from 'xlsx';
import {
  getGroupDisplayName,
  getGroupIds,
  GroupId,
  Member,
  PtNominationStatus,
  PtWeek,
  PtWeeklyRecord,
} from '../types';
import {
  computePtWeekDashboard,
  formatKm,
  getPtWeekDayColumns,
} from './ptAnalytics';

function getNominationExcelLabel(status: PtNominationStatus): string {
  switch (status) {
    case 'approved':
      return 'Được duyệt vinh danh';
    case 'pending':
      return 'Nhóm đề xuất';
    default:
      return '';
  }
}

export function exportPtWeekToExcel(params: {
  week: PtWeek;
  members: Member[];
  allRecords: PtWeeklyRecord[];
  cohortName: string;
  groupNames?: Record<GroupId, string>;
}): number {
  const { week, members, allRecords, cohortName, groupNames } = params;
  const dayColumns = getPtWeekDayColumns(week.startDate);
  const activeGroupIds = getGroupIds(
    groupNames,
    members.map((m) => m.group)
  );
  const summary = computePtWeekDashboard(
    week,
    undefined,
    members,
    allRecords,
    activeGroupIds
  );

  const headers: string[] = [
    'STT',
    'Nhóm',
    'Tên HV',
    'Mục tiêu cuối khóa',
    ...dayColumns.map((col) => col.fullLabel),
    'Tổng Chạy (km)',
    'Tổng Đạp xe (km)',
    'Tổng Tuần (km)',
    'KQ Đánh Giá',
    'Đề xuất vinh danh',
    'Ghi chú',
  ];

  const aoa: Array<Array<string | number>> = [headers];

  for (const row of summary.rows) {
    const dayCells = dayColumns.map((col) => {
      const entry = row.record.dailyLogs[col.key];
      if (!entry) return 0;
      if (entry.sport === 'bike' && entry.km > 0) {
        return `${formatKm(entry.km)} (Đạp xe)`;
      }
      return entry.km;
    });

    aoa.push([
      row.member.stt,
      getGroupDisplayName(row.member.group, groupNames),
      row.member.fullName,
      row.member.finalGoal || '',
      ...dayCells,
      row.runKm,
      row.bikeKm,
      row.totalKm,
      row.record.status,
      getNominationExcelLabel(row.record.nominationStatus),
      row.record.note || '',
    ]);
  }

  // Khoảng cách 1 dòng trước phần tổng hợp
  aoa.push([]);

  for (const gs of summary.groupSummaries) {
    const label = getGroupDisplayName(gs.group, groupNames);
    aoa.push([
      '',
      label,
      `TỔNG ${label.toUpperCase()}`,
      '',
      ...dayColumns.map(() => ''),
      gs.runKm,
      gs.bikeKm,
      gs.totalKm,
      `Đạt ${gs.achievedCount}/${gs.memberCount} (${gs.achievedRate}%)`,
      '',
      '',
    ]);
  }

  aoa.push([
    '',
    'Toàn lớp',
    'TỔNG TOÀN LỚP',
    '',
    ...dayColumns.map(() => ''),
    summary.classTotal.runKm,
    summary.classTotal.bikeKm,
    summary.classTotal.totalKm,
    `Đạt ${summary.classTotal.achievedCount}/${summary.classTotal.memberCount} (${summary.classTotal.achievedRate}%)`,
    '',
    '',
  ]);

  const sheet = XLSX.utils.aoa_to_sheet(aoa);
  // Chống Spreadsheet Formula Injection cho mọi ô văn bản tự do
  for (const addr of Object.keys(sheet)) {
    if (addr.startsWith('!')) continue;
    const cell = sheet[addr] as XLSX.CellObject;
    if (
      cell &&
      cell.t === 's' &&
      typeof cell.v === 'string' &&
      /^[\s]*[=+\-@\t\r]/.test(cell.v)
    ) {
      cell.v = `'${cell.v}`;
    }
  }
  sheet['!cols'] = [
    { wch: 6 },
    { wch: 12 },
    { wch: 24 },
    { wch: 16 },
    ...dayColumns.map(() => ({ wch: 16 })),
    { wch: 15 },
    { wch: 15 },
    { wch: 15 },
    { wch: 18 },
    { wch: 20 },
    { wch: 36 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, `The_Chat_Tuan_${week.weekNumber}`);

  const safeCohort = (cohortName.trim() || 'NhanSinh')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  const filename = `TheChat_${safeCohort || 'NhanSinh'}_Tuan${week.weekNumber}_${week.startDate}.xlsx`;
  XLSX.writeFile(workbook, filename);

  return summary.rows.length;
}
