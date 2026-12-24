import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Award,
  BookOpenCheck,
  Calendar,
  CalendarRange,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCopy,
  Clock,
  FileSpreadsheet,
  Lock,
  MessageSquareShare,
  Search,
  Sparkles,
  TrendingUp,
  UserMinus,
  Users,
  Video,
} from 'lucide-react';
import {
  AuthLevel,
  DailyLog,
  getGroupDisplayName,
  getGroupGridColsClass,
  getGroupIds,
  getGroupNumber,
  getGroupVisualMeta,
  GroupId,
  LearningHonorRecord,
  Member,
  UiSettings,
  WeekConfig,
} from '../../types';
import { canAccessAllGroups } from '../../utils/auth';
import {
  buildPeriodSummaryZaloText,
  copyPeriodSummaryForGoogleSheets,
  copyTextToClipboard,
  exportPeriodSummaryToExcel,
} from '../../utils/excelExport';
import {
  computeLearningPeriodSummary,
  getAvailableSummaryMonths,
  MemberPeriodSummaryRow,
  PeriodAggregateMetrics,
  resolveEffectiveWeekDates,
  resolvePrimaryMonthOfWeek,
  SummaryPeriodMode,
} from '../../utils/summaryAnalytics';
import { MemberFunAvatar } from '../common/MemberFunAvatar';
import { MemberPeriodDiaryModal } from './MemberPeriodDiaryModal';

interface LearningSummaryTabProps {
  members: Member[];
  logs: DailyLog[];
  weeks: WeekConfig[];
  learningHonors: LearningHonorRecord[];
  selectedWeek: number;
  onSelectWeek: (weekNumber: number) => void;
  uiSettings: UiSettings;
  authLevel: AuthLevel;
  lockedGroup: GroupId | null;
  onNotify: (text: string, tone?: 'success' | 'info') => void;
}

type ResultFilterMode =
  | 'all'
  | 'qualified'
  | 'has_issues'
  | 'honored'
  | 'highlighted';

type SortOption = 'stt' | 'group' | 'discipline_desc' | 'issues_desc';

function computeCustomSubsetAggregate(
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
    group: 'ALL',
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

interface SummaryDesktopRowProps {
  row: MemberPeriodSummaryRow;
  groupLabel: string;
  showPercentage: boolean;
  onInspect: (row: MemberPeriodSummaryRow) => void;
}

const SummaryDesktopRow: React.FC<SummaryDesktopRowProps> = React.memo(
  ({ row, groupLabel, showPercentage, onInspect }) => {
    const { member } = row;
    const gMeta = getGroupVisualMeta(member.group);
    const borderLeft = gMeta.borderLeft;
    const isExcluded = row.lifecycle === 'inactive_out';

    return (
      <tr
        onClick={() => onInspect(row)}
        className={`border-b border-slate-200/80 border-l-[3px] ${borderLeft} cursor-pointer transition-colors hover:bg-slate-50/90 ${
          isExcluded ? 'opacity-65' : ''
        }`}
      >
        {/* STT */}
        <td className="px-2.5 py-2.5 text-center text-xs font-bold text-slate-500 tabular-nums">
          {member.stt}
        </td>

        {/* Học viên */}
        <td className="px-3 py-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <MemberFunAvatar
              memberId={member.id}
              fullName={member.fullName}
              avatarUrl={member.avatarUrl}
              sizeClass="w-8 h-8"
              ringClass="ring-1 ring-slate-200"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-sm font-bold text-slate-900 truncate">
                  {member.fullName}
                </span>
                {member.role !== 'Thành viên' && (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                    {member.role}
                  </span>
                )}
              </div>
              {row.lifecycle !== 'active' && (
                <div className="text-[11px] font-semibold text-amber-700 leading-tight mt-0.5">
                  {row.lifecycleLabel}
                </div>
              )}
            </div>
          </div>
        </td>

        {/* Nhóm */}
        <td className="px-2.5 py-2.5 whitespace-nowrap">
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold border ${gMeta.badgeBg} ${gMeta.badgeText} ${gMeta.badgeBorder}`}
          >
            {groupLabel}
          </span>
        </td>

        {/* Buổi học */}
        <td className="px-2.5 py-2.5 text-center tabular-nums whitespace-nowrap">
          <div className="text-xs font-extrabold text-slate-800">
            {row.gradedDays}/{row.eligibleDays}
          </div>
          {row.ungradedDays > 0 && row.eligibleDays > 0 && (
            <div className="text-[10px] font-semibold text-slate-400">
              Còn {row.ungradedDays}
            </div>
          )}
        </td>

        {/* Điểm danh sáng */}
        <td className="px-2.5 py-2.5 tabular-nums">
          {row.attendanceGradedDays === 0 ? (
            <span className="text-xs text-slate-400">—</span>
          ) : (
            <div className="space-y-0.5">
              <div className="text-xs font-extrabold text-slate-900">
                {showPercentage
                  ? `${row.onTimeRate}%`
                  : `${row.onTimeCount}/${row.attendanceGradedDays}`}
                <span className="ml-1 text-[11px] font-semibold text-slate-500">
                  {showPercentage
                    ? `(${row.onTimeCount}/${row.attendanceGradedDays})`
                    : `(${row.onTimeRate}%)`}
                </span>
              </div>
              {(row.lateCount > 0 || row.absentTotalCount > 0) && (
                <div className="flex flex-wrap gap-1">
                  {row.lateCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                      {row.lateCount} muộn
                    </span>
                  )}
                  {row.absentExcusedCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-sky-50 text-sky-800 border border-sky-200">
                      {row.absentExcusedCount} vắng CP
                    </span>
                  )}
                  {row.absentUnexcusedCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
                      {row.absentUnexcusedCount} vắng KP
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </td>

        {/* Camera (khi có mặt) */}
        <td className="px-2.5 py-2.5 tabular-nums">
          {row.attendedCameraGradedDays === 0 ? (
            <span className="text-xs text-slate-400">—</span>
          ) : (
            <div className="space-y-0.5">
              <div className="text-xs font-extrabold text-slate-900">
                {showPercentage
                  ? `${row.cameraRate}%`
                  : `${row.cameraOnCount}/${row.attendedCameraGradedDays}`}
                <span className="ml-1 text-[11px] font-semibold text-slate-500">
                  {showPercentage
                    ? `(${row.cameraOnCount}/${row.attendedCameraGradedDays})`
                    : `(${row.cameraRate}%)`}
                </span>
              </div>
              {row.cameraOffCount > 0 && (
                <div>
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
                    {row.cameraOffCount} tắt cam
                  </span>
                </div>
              )}
            </div>
          )}
        </td>

        {/* Bài tập tối */}
        <td className="px-2.5 py-2.5 tabular-nums">
          {row.homeworkGradedDays === 0 ? (
            <span className="text-xs text-slate-400">—</span>
          ) : (
            <div className="space-y-0.5">
              <div className="text-xs font-extrabold text-slate-900">
                {showPercentage
                  ? `${row.homeworkRate}%`
                  : `${row.homeworkOnTimeCount}/${row.homeworkGradedDays}`}
                <span className="ml-1 text-[11px] font-semibold text-slate-500">
                  {showPercentage
                    ? `(${row.homeworkOnTimeCount}/${row.homeworkGradedDays})`
                    : `(${row.homeworkRate}%)`}
                </span>
              </div>
              {(row.homeworkLateCount > 0 || row.homeworkMissingCount > 0) && (
                <div className="flex flex-wrap gap-1">
                  {row.homeworkLateCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                      {row.homeworkLateCount} muộn
                    </span>
                  )}
                  {row.homeworkMissingCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
                      {row.homeworkMissingCount} thiếu
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </td>

        {/* Ghi nhận (Vinh danh & Điểm sáng) */}
        <td className="px-2.5 py-2.5">
          {row.approvedHonorCount === 0 &&
          row.pendingHonorCount === 0 &&
          row.highlightCount === 0 ? (
            <span className="text-xs text-slate-400">—</span>
          ) : (
            <div className="flex flex-wrap gap-1 tabular-nums">
              {row.approvedHonorCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300">
                  <Award className="w-3 h-3 text-amber-700" strokeWidth={1.75} />
                  {row.approvedHonorCount > 1
                    ? `Vinh danh ×${row.approvedHonorCount}`
                    : 'Vinh danh'}
                </span>
              )}
              {row.approvedHonorCount === 0 && row.pendingHonorCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                  Đề xuất
                </span>
              )}
              {row.highlightCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-teal-50 text-teal-800 border border-teal-200">
                  <Sparkles className="w-3 h-3" strokeWidth={1.75} />
                  {row.highlightCount} điểm sáng
                </span>
              )}
            </div>
          )}
        </td>

        {/* Kết quả kỳ */}
        <td className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums">
          {row.gradedDays === 0 ? (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-500 border border-slate-200">
              Chưa chấm
            </span>
          ) : row.isPeriodQualified ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-200">
              <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} />
              Đạt chuẩn
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-800 border border-rose-200">
              <AlertTriangle className="w-3.5 h-3.5" strokeWidth={1.75} />
              {row.totalIssues} lưu ý
            </span>
          )}
        </td>
      </tr>
    );
  }
);

export const LearningSummaryTab: React.FC<LearningSummaryTabProps> = ({
  members,
  logs,
  weeks,
  learningHonors,
  selectedWeek,
  onSelectWeek,
  uiSettings,
  authLevel,
  lockedGroup,
  onNotify,
}) => {
  const isFullClassRole = canAccessAllGroups(authLevel);
  // Cán sự nhóm chỉ xem danh sách cá nhân của đúng nhóm mình phụ trách để bảo toàn quyền riêng tư học viên nhóm khác
  const lockedMemberListGroup: GroupId | null = !isFullClassRole
    ? lockedGroup
    : null;
  // Cán sự nhóm vẫn được xem dải tổng kết 4 nhóm nếu Admin bật allowGroupOfficerViewOtherGroups
  const canSeeFourGroupOverview =
    isFullClassRole || uiSettings.allowGroupOfficerViewOtherGroups;

  const [periodMode, setPeriodMode] = useState<SummaryPeriodMode>('week');

  const sortedWeeks = useMemo(
    () => [...weeks].sort((a, b) => a.weekNumber - b.weekNumber),
    [weeks]
  );

  const availableMonths = useMemo(
    () => getAvailableSummaryMonths(weeks, logs),
    [weeks, logs]
  );

  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(() => {
    const currentWeekObj =
      weeks.find((w) => w.weekNumber === selectedWeek) ??
      weeks[weeks.length - 1];
    if (currentWeekObj) {
      const mk = resolvePrimaryMonthOfWeek(
        currentWeekObj,
        resolveEffectiveWeekDates(currentWeekObj, logs)
      );
      if (mk) return mk;
    }
    return availableMonths[availableMonths.length - 1]?.monthKey ?? '';
  });

  // Tự động đồng bộ tháng hợp lệ khi dữ liệu Supabase tải về
  useEffect(() => {
    if (availableMonths.length === 0) return;
    const exists = availableMonths.some(
      (m) => m.monthKey === selectedMonthKey
    );
    if (!exists) {
      const currentWeekObj =
        weeks.find((w) => w.weekNumber === selectedWeek) ??
        weeks[weeks.length - 1];
      const preferredMk = currentWeekObj
        ? resolvePrimaryMonthOfWeek(
            currentWeekObj,
            resolveEffectiveWeekDates(currentWeekObj, logs)
          )
        : '';
      const matched = availableMonths.find((m) => m.monthKey === preferredMk);
      setSelectedMonthKey(
        matched?.monthKey ??
          availableMonths[availableMonths.length - 1].monthKey
      );
    }
  }, [availableMonths, selectedMonthKey, weeks, selectedWeek, logs]);

  const [groupFilter, setGroupFilter] = useState<'ALL' | GroupId>(() =>
    lockedMemberListGroup ? lockedMemberListGroup : 'ALL'
  );

  useEffect(() => {
    if (lockedMemberListGroup) {
      setGroupFilter(lockedMemberListGroup);
    }
  }, [lockedMemberListGroup]);

  const [resultFilter, setResultFilter] = useState<ResultFilterMode>('all');
  const [sortBy, setSortBy] = useState<SortOption>('stt');
  const [searchTerm, setSearchTerm] = useState('');
  const [showInactiveOut, setShowInactiveOut] = useState(false);
  const [inspectingMemberId, setInspectingMemberId] = useState<string | null>(
    null
  );

  const activeGroupIds = useMemo(
    () =>
      getGroupIds(
        uiSettings.groupNames,
        members.map((m) => m.group)
      ),
    [uiSettings.groupNames, members]
  );

  useEffect(() => {
    if (
      !lockedMemberListGroup &&
      groupFilter !== 'ALL' &&
      !activeGroupIds.includes(groupFilter)
    ) {
      setGroupFilter('ALL');
    }
  }, [activeGroupIds, groupFilter, lockedMemberListGroup]);

  const report = useMemo(
    () =>
      computeLearningPeriodSummary({
        mode: periodMode,
        selectedWeekNumber: selectedWeek,
        selectedMonthKey,
        weeks,
        members,
        logs,
        learningHonors,
        groupIds: activeGroupIds,
      }),
    [
      periodMode,
      selectedWeek,
      selectedMonthKey,
      weeks,
      members,
      logs,
      learningHonors,
      activeGroupIds,
    ]
  );

  // KPI trên đỉnh phản ánh phạm vi đang xem (Cả lớp hoặc 1 Nhóm cụ thể)
  const activeKpiAggregate: PeriodAggregateMetrics = useMemo(() => {
    if (groupFilter !== 'ALL') {
      return report.groupAggregates[groupFilter] ?? report.classAggregate;
    }
    return report.classAggregate;
  }, [groupFilter, report]);

  const scopedBaseRows = useMemo(() => {
    const combined = showInactiveOut
      ? [...report.rows, ...report.inactiveExcludedRows]
      : report.rows;
    if (lockedMemberListGroup) {
      return combined.filter((r) => r.member.group === lockedMemberListGroup);
    }
    return combined;
  }, [
    report.rows,
    report.inactiveExcludedRows,
    showInactiveOut,
    lockedMemberListGroup,
  ]);

  const excludedCountInScope = useMemo(() => {
    if (lockedMemberListGroup) {
      return report.inactiveExcludedRows.filter(
        (r) => r.member.group === lockedMemberListGroup
      ).length;
    }
    return report.inactiveExcludedRows.length;
  }, [report.inactiveExcludedRows, lockedMemberListGroup]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();

    const list = scopedBaseRows.filter((row) => {
      if (groupFilter !== 'ALL' && row.member.group !== groupFilter) {
        return false;
      }
      if (resultFilter === 'qualified' && !row.isPeriodQualified) {
        return false;
      }
      if (resultFilter === 'has_issues' && row.totalIssues === 0) {
        return false;
      }
      if (
        resultFilter === 'honored' &&
        row.approvedHonorCount === 0 &&
        row.pendingHonorCount === 0
      ) {
        return false;
      }
      if (resultFilter === 'highlighted' && row.highlightCount === 0) {
        return false;
      }
      if (q && !row.member.fullName.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === 'stt') {
      sorted.sort((a, b) => a.member.stt - b.member.stt);
    } else if (sortBy === 'group') {
      sorted.sort((a, b) => {
        const gDiff =
          getGroupNumber(a.member.group) - getGroupNumber(b.member.group);
        if (gDiff !== 0) return gDiff;
        return a.member.stt - b.member.stt;
      });
    } else if (sortBy === 'discipline_desc') {
      sorted.sort((a, b) => {
        if (a.isPeriodQualified !== b.isPeriodQualified) {
          return a.isPeriodQualified ? -1 : 1;
        }
        if (b.disciplineScore !== a.disciplineScore) {
          return b.disciplineScore - a.disciplineScore;
        }
        if (b.gradedDays !== a.gradedDays) {
          return b.gradedDays - a.gradedDays;
        }
        return a.member.stt - b.member.stt;
      });
    } else if (sortBy === 'issues_desc') {
      sorted.sort((a, b) => {
        if (b.totalIssues !== a.totalIssues) {
          return b.totalIssues - a.totalIssues;
        }
        return a.member.stt - b.member.stt;
      });
    }

    return sorted;
  }, [scopedBaseRows, groupFilter, resultFilter, searchTerm, sortBy]);

  const footerAggregate = useMemo(
    () =>
      computeCustomSubsetAggregate(
        filteredRows.filter((r) => r.lifecycle !== 'inactive_out')
      ),
    [filteredRows]
  );

  const inspectingRow = useMemo(() => {
    if (!inspectingMemberId) return null;
    return (
      report.rows.find((r) => r.member.id === inspectingMemberId) ??
      report.inactiveExcludedRows.find(
        (r) => r.member.id === inspectingMemberId
      ) ??
      null
    );
  }, [inspectingMemberId, report.rows, report.inactiveExcludedRows]);

  const handleInspectRow = useCallback((row: MemberPeriodSummaryRow) => {
    setInspectingMemberId(row.member.id);
  }, []);

  // Điều hướng nhanh Tuần / Tháng trước - sau
  const currentWeekIdx = sortedWeeks.findIndex(
    (w) => w.weekNumber === selectedWeek
  );
  const currentMonthIdx = availableMonths.findIndex(
    (m) => m.monthKey === selectedMonthKey
  );

  const handleStepPeriod = (delta: -1 | 1) => {
    if (periodMode === 'week') {
      const nextWeek = sortedWeeks[currentWeekIdx + delta];
      if (nextWeek) {
        onSelectWeek(nextWeek.weekNumber);
      }
    } else {
      const nextMonth = availableMonths[currentMonthIdx + delta];
      if (nextMonth) {
        setSelectedMonthKey(nextMonth.monthKey);
      }
    }
  };

  const canStepPrev =
    periodMode === 'week' ? currentWeekIdx > 0 : currentMonthIdx > 0;
  const canStepNext =
    periodMode === 'week'
      ? currentWeekIdx >= 0 && currentWeekIdx < sortedWeeks.length - 1
      : currentMonthIdx >= 0 && currentMonthIdx < availableMonths.length - 1;

  // Phạm vi xuất dữ liệu: Cán sự nhóm khóa theo nhóm phụ trách; BHT/Admin xuất theo bộ lọc nhóm hiện tại (hoặc cả lớp)
  const effectiveExportGroupFilter: GroupId | null = lockedMemberListGroup
    ? lockedMemberListGroup
    : groupFilter === 'ALL'
      ? null
      : groupFilter;

  const handleExportExcel = () => {
    const count = exportPeriodSummaryToExcel({
      report,
      members,
      logs,
      cohortName: uiSettings.cohortName,
      groupNames: uiSettings.groupNames,
      lockedGroupFilter: effectiveExportGroupFilter,
    });
    onNotify(
      `Đã xuất file Excel tổng hợp (${count} học viên — ${report.periodTitle}).`,
      'success'
    );
  };

  const handleCopySheets = async () => {
    const ok = await copyPeriodSummaryForGoogleSheets(
      report,
      uiSettings.groupNames,
      effectiveExportGroupFilter
    );
    if (ok) {
      onNotify(
        'Đã sao chép bảng tổng hợp (dán trực tiếp Ctrl+V vào Google Sheets).',
        'success'
      );
    } else {
      onNotify('Không thể truy cập bộ nhớ tạm trình duyệt.', 'info');
    }
  };

  const handleCopyZalo = async () => {
    const text = buildPeriodSummaryZaloText({
      report,
      cohortName: uiSettings.cohortName,
      groupNames: uiSettings.groupNames,
      lockedGroupFilter: effectiveExportGroupFilter,
    });
    const ok = await copyTextToClipboard(text);
    if (ok) {
      onNotify('Đã sao chép bản tóm tắt tổng hợp để gửi Zalo.', 'success');
    } else {
      onNotify('Không thể truy cập bộ nhớ tạm trình duyệt.', 'info');
    }
  };

  const showPct = uiSettings.showPercentage;

  return (
    <div className="space-y-5 animate-fade-in">
      {/* ===================================================================
          1. THANH ĐIỀU KHIỂN KỲ TỔNG HỢP (THEO TUẦN / THEO THÁNG) & XUẤT FILE
         =================================================================== */}
      <section className="rounded-2xl bg-gradient-to-br from-surface via-surface to-emerald-50/50 border border-slate-200 shadow-soft p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
          {/* Title & Period Subtitle */}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
                {report.periodTitle}
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                {periodMode === 'week' ? 'Tổng hợp Tuần' : 'Tổng hợp Tháng'}
              </span>
              {lockedMemberListGroup && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-teal-50 text-teal-800 border border-teal-200">
                  <Lock className="w-3 h-3" strokeWidth={1.75} />
                  <span>
                    Danh sách:{' '}
                    {getGroupDisplayName(
                      lockedMemberListGroup,
                      uiSettings.groupNames
                    )}
                  </span>
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm font-medium text-slate-500 mt-1">
              {report.periodSubtitle}
            </p>
          </div>

          {/* Period Mode Toggle + Selector */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Segmented Mode Switcher: Theo Tuần | Theo Tháng */}
            <div
              role="tablist"
              aria-label="Chế độ kỳ tổng hợp"
              className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200"
            >
              <button
                type="button"
                role="tab"
                aria-selected={periodMode === 'week'}
                onClick={() => setPeriodMode('week')}
                className={`h-8 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                  periodMode === 'week'
                    ? 'bg-gradient-to-r from-[#237A56] to-[#1E8468] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Theo tuần</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={periodMode === 'month'}
                onClick={() => setPeriodMode('month')}
                className={`h-8 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                  periodMode === 'month'
                    ? 'bg-gradient-to-r from-[#237A56] to-[#1E8468] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <CalendarRange className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Theo tháng</span>
              </button>
            </div>

            {/* Period Dropdown with Prev / Next buttons */}
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleStepPeriod(-1)}
                disabled={!canStepPrev}
                aria-label="Kỳ trước"
                className="w-9 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:pointer-events-none text-slate-700 border border-slate-200 flex items-center justify-center transition-colors"
              >
                <ChevronLeft className="w-4 h-4" strokeWidth={1.75} />
              </button>

              {periodMode === 'week' ? (
                <select
                  aria-label="Chọn tuần tổng hợp"
                  value={selectedWeek}
                  onChange={(e) => onSelectWeek(Number(e.target.value))}
                  className="h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {sortedWeeks.map((w) => (
                    <option key={w.weekNumber} value={w.weekNumber}>
                      {w.label}
                      {w.topic ? ` — ${w.topic}` : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  aria-label="Chọn tháng tổng hợp"
                  value={selectedMonthKey}
                  onChange={(e) => setSelectedMonthKey(e.target.value)}
                  className="h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {availableMonths.length === 0 ? (
                    <option value="">Chưa có dữ liệu tháng</option>
                  ) : (
                    availableMonths.map((m) => (
                      <option key={m.monthKey} value={m.monthKey}>
                        {m.label} ({m.studyDates.length} buổi)
                      </option>
                    ))
                  )}
                </select>
              )}

              <button
                type="button"
                onClick={() => handleStepPeriod(1)}
                disabled={!canStepNext}
                aria-label="Kỳ tiếp theo"
                className="w-9 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:pointer-events-none text-slate-700 border border-slate-200 flex items-center justify-center transition-colors"
              >
                <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>
          </div>
        </div>

        {/* Export & Quick Copy Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200/80">
          <div className="text-xs font-medium text-slate-500">
            Phạm vi đang xem:{' '}
            <strong className="font-bold text-slate-800">
              {groupFilter === 'ALL'
                ? `Cả lớp (${report.classAggregate.memberCount} học viên)`
                : `${getGroupDisplayName(groupFilter, uiSettings.groupNames)} (${
                    report.groupAggregates[groupFilter].memberCount
                  } học viên)`}
            </strong>{' '}
            • Bấm vào từng học viên để xem nhật ký chi tiết các buổi.
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyZalo}
              className="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <MessageSquareShare className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Copy tóm tắt Zalo</span>
            </button>
            <button
              type="button"
              onClick={handleCopySheets}
              className="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <ClipboardCopy className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Copy Google Sheets</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="h-9 px-3.5 rounded-xl bg-gradient-to-r from-[#237A56] to-[#1E8468] hover:opacity-95 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-opacity shadow-sm"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Xuất Excel (.xlsx)</span>
            </button>
          </div>
        </div>
      </section>

      {/* ===================================================================
          2. 4 THẺ CHỈ SỐ KPI TRONG KỲ (THEO PHẠM VI ĐANG XEM)
         =================================================================== */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {/* KPI 1: Đạt chuẩn trọn kỳ */}
        <div className="rounded-2xl bg-surface border border-slate-200 border-t-[3px] border-t-emerald-500 shadow-soft p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-500">
              Đạt chuẩn trọn kỳ
            </span>
            <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />
            </span>
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums">
            {showPct
              ? `${activeKpiAggregate.qualifiedMemberRate}%`
              : `${activeKpiAggregate.qualifiedMemberCount}/${activeKpiAggregate.memberCount}`}
          </div>
          <div className="mt-1 text-xs font-medium text-slate-500 tabular-nums">
            {showPct
              ? `${activeKpiAggregate.qualifiedMemberCount}/${activeKpiAggregate.memberCount} học viên hoàn thành 100%`
              : `Tương đương ${activeKpiAggregate.qualifiedMemberRate}% học viên`}
          </div>
        </div>

        {/* KPI 2: Vào lớp đúng giờ */}
        <div className="rounded-2xl bg-surface border border-slate-200 border-t-[3px] border-t-teal-500 shadow-soft p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-500">
              Vào lớp đúng giờ
            </span>
            <span className="w-8 h-8 rounded-xl bg-sky-50 text-sky-700 border border-sky-200 flex items-center justify-center">
              <Clock className="w-4 h-4" strokeWidth={1.75} />
            </span>
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums">
            {showPct
              ? `${activeKpiAggregate.onTimeRate}%`
              : `${activeKpiAggregate.onTimeCount}/${activeKpiAggregate.attendanceGradedTotal}`}
          </div>
          <div className="mt-1 text-xs font-medium text-slate-500 tabular-nums">
            Muộn: {activeKpiAggregate.lateCount} • Vắng:{' '}
            {activeKpiAggregate.absentTotalCount} lượt
          </div>
        </div>

        {/* KPI 3: Bật Camera (khi có mặt) */}
        <div className="rounded-2xl bg-surface border border-slate-200 border-t-[3px] border-t-sky-500 shadow-soft p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-500">
              Bật camera (có mặt)
            </span>
            <span className="w-8 h-8 rounded-xl bg-teal-50 text-teal-700 border border-teal-200 flex items-center justify-center">
              <Video className="w-4 h-4" strokeWidth={1.75} />
            </span>
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums">
            {showPct
              ? `${activeKpiAggregate.cameraRate}%`
              : `${activeKpiAggregate.cameraOnCount}/${activeKpiAggregate.attendedCameraGradedTotal}`}
          </div>
          <div className="mt-1 text-xs font-medium text-slate-500 tabular-nums">
            Tắt cam khi có mặt: {activeKpiAggregate.cameraOffCount} lượt
          </div>
        </div>

        {/* KPI 4: Nộp bài đúng hạn */}
        <div className="rounded-2xl bg-surface border border-slate-200 border-t-[3px] border-t-amber-500 shadow-soft p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-500">
              Nộp bài đúng hạn
            </span>
            <span className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center">
              <BookOpenCheck className="w-4 h-4" strokeWidth={1.75} />
            </span>
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums">
            {showPct
              ? `${activeKpiAggregate.homeworkRate}%`
              : `${activeKpiAggregate.homeworkOnTimeCount}/${activeKpiAggregate.homeworkGradedTotal}`}
          </div>
          <div className="mt-1 text-xs font-medium text-slate-500 tabular-nums">
            Muộn: {activeKpiAggregate.homeworkLateCount} • Thiếu:{' '}
            {activeKpiAggregate.homeworkMissingCount} • Điểm sáng:{' '}
            {activeKpiAggregate.highlightTotal}
          </div>
        </div>
      </section>

      {/* ===================================================================
          3. TỔNG KẾT SO SÁNH CÁC NHÓM TRONG KỲ (KHÔNG XẾP HẠNG)
         =================================================================== */}
      {uiSettings.showGroupSummary && canSeeFourGroupOverview && (
        <section className="rounded-2xl bg-surface border border-slate-200 p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-700" strokeWidth={1.75} />
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                Tổng kết {activeGroupIds.length} nhóm trong kỳ
              </h2>
            </div>
            {isFullClassRole && (
              <span className="text-xs font-medium text-slate-500">
                Chạm vào thẻ nhóm để lọc nhanh danh sách bên dưới
              </span>
            )}
          </div>

          <div className={`grid gap-3 ${getGroupGridColsClass(activeGroupIds.length)}`}>
            {activeGroupIds.map((gId) => {
              const gAgg = report.groupAggregates[gId];
              if (!gAgg) return null;
              const gMeta = getGroupVisualMeta(gId);
              const gName = getGroupDisplayName(gId, uiSettings.groupNames);
              const isSelected = groupFilter === gId;
              const clickable = isFullClassRole;

              return (
                <div
                  key={gId}
                  role={clickable ? 'button' : undefined}
                  tabIndex={clickable ? 0 : undefined}
                  onClick={() => {
                    if (!clickable) return;
                    setGroupFilter((prev) => (prev === gId ? 'ALL' : gId));
                  }}
                  onKeyDown={(e) => {
                    if (!clickable) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setGroupFilter((prev) => (prev === gId ? 'ALL' : gId));
                    }
                  }}
                  className={`rounded-xl border p-3.5 transition-colors ${
                    clickable ? 'cursor-pointer' : ''
                  } ${
                    isSelected
                      ? 'bg-emerald-50/70 border-emerald-400 ring-1 ring-emerald-400'
                      : 'bg-slate-50/70 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2.5 h-2.5 rounded-full ${gMeta.accentBar}`}
                      />
                      <span className="text-sm font-extrabold text-slate-900">
                        {gName}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-slate-500 tabular-nums">
                      {gAgg.memberCount} HV
                    </span>
                  </div>

                  <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs tabular-nums">
                    <div>
                      <div className="text-[11px] font-semibold text-slate-500">
                        Đạt chuẩn
                      </div>
                      <div className="font-extrabold text-emerald-700">
                        {gAgg.qualifiedMemberCount}/{gAgg.memberCount} (
                        {gAgg.qualifiedMemberRate}%)
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-semibold text-slate-500">
                        Đúng giờ
                      </div>
                      <div className="font-extrabold text-slate-800">
                        {gAgg.onTimeRate}%{' '}
                        <span className="font-medium text-slate-500">
                          ({gAgg.onTimeCount}/{gAgg.attendanceGradedTotal})
                        </span>
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-semibold text-slate-500">
                        Mở cam
                      </div>
                      <div className="font-extrabold text-slate-800">
                        {gAgg.cameraRate}%{' '}
                        <span className="font-medium text-slate-500">
                          ({gAgg.cameraOnCount}/{gAgg.attendedCameraGradedTotal})
                        </span>
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-semibold text-slate-500">
                        Bài đúng hạn
                      </div>
                      <div className="font-extrabold text-slate-800">
                        {gAgg.homeworkRate}%{' '}
                        <span className="font-medium text-slate-500">
                          ({gAgg.homeworkOnTimeCount}/{gAgg.homeworkGradedTotal})
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ===================================================================
          4. DIỄN BIẾN QUA CÁC TUẦN TRONG THÁNG (CHỈ HIỆN KHI XEM THEO THÁNG)
         =================================================================== */}
      {periodMode === 'month' &&
        canSeeFourGroupOverview &&
        report.monthlyWeekBreakdown.length > 0 && (
          <section className="rounded-2xl bg-surface border border-slate-200 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp
                  className="w-4 h-4 text-emerald-700"
                  strokeWidth={1.75}
                />
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                  Diễn biến nhịp kỷ luật qua từng tuần trong tháng
                </h2>
              </div>
              <span className="text-xs font-medium text-slate-500">
                Chỉ tính các buổi học nằm đúng trong tháng đang chọn • Bấm vào
                tuần để mở chi tiết tuần đó
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
              {report.monthlyWeekBreakdown.map((wb) => (
                <button
                  key={wb.weekNumber}
                  type="button"
                  onClick={() => {
                    onSelectWeek(wb.weekNumber);
                    setPeriodMode('week');
                  }}
                  className="text-left rounded-xl bg-slate-50/80 hover:bg-emerald-50/50 border border-slate-200 hover:border-emerald-300 p-3.5 transition-colors space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-extrabold text-slate-900">
                      {wb.weekLabel}
                    </span>
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-surface text-slate-600 border border-slate-200 tabular-nums">
                      {wb.datesInMonth.length} buổi ({wb.rangeText})
                    </span>
                  </div>
                  {wb.topic && (
                    <div className="text-xs font-medium text-slate-500 truncate">
                      {wb.topic}
                    </div>
                  )}
                  <div className="space-y-1.5 pt-1 tabular-nums">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-600">
                        Đạt chuẩn tuần
                      </span>
                      <span className="font-extrabold text-emerald-700">
                        {wb.qualifiedCount}/{wb.memberCount} ({wb.qualifiedRate}
                        %)
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-600"
                        style={{ width: `${wb.qualifiedRate}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 pt-0.5">
                      <span>Đúng giờ {wb.onTimeRate}%</span>
                      <span>Cam {wb.cameraRate}%</span>
                      <span>Bài {wb.homeworkRate}%</span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

      {/* ===================================================================
          5. DANH SÁCH TỔNG HỢP HỌC VIÊN CẢ LỚP (BỘ LỌC + BẢNG + MOBILE CARDS)
         =================================================================== */}
      <section className="rounded-2xl bg-surface border border-slate-200 overflow-hidden">
        {/* Filter & Search Toolbar */}
        <div className="p-4 sm:p-5 border-b border-slate-200 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            {/* Group Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {isFullClassRole ? (
                <>
                  <button
                    type="button"
                    onClick={() => setGroupFilter('ALL')}
                    className={`h-9 px-3 rounded-xl text-xs font-bold border transition-colors tabular-nums ${
                      groupFilter === 'ALL'
                        ? 'bg-[#237A56] text-white border-[#237A56]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Cả lớp ({report.classAggregate.memberCount})
                  </button>
                  {activeGroupIds.map((gId) => {
                    const gName = getGroupDisplayName(
                      gId,
                      uiSettings.groupNames
                    );
                    const gCount =
                      report.groupAggregates[gId]?.memberCount ?? 0;
                    const active = groupFilter === gId;
                    return (
                      <button
                        key={gId}
                        type="button"
                        onClick={() => setGroupFilter(gId)}
                        className={`h-9 px-3 rounded-xl text-xs font-bold border transition-colors tabular-nums ${
                          active
                            ? 'bg-[#237A56] text-white border-[#237A56]'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {gName} ({gCount})
                      </button>
                    );
                  })}
                </>
              ) : (
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-50 text-teal-900 border border-teal-200 text-xs font-bold">
                  <Lock className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>
                    Danh sách học viên{' '}
                    {lockedMemberListGroup
                      ? getGroupDisplayName(
                          lockedMemberListGroup,
                          uiSettings.groupNames
                        )
                      : 'nhóm phụ trách'}
                  </span>
                </div>
              )}
            </div>

            {/* Search + Sort + Inactive Toggle */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:flex-initial sm:w-56">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.75}
                />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Tìm tên học viên..."
                  className="w-full h-9 pl-9 pr-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="relative inline-flex items-center">
                <ArrowUpDown
                  className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none"
                  strokeWidth={1.75}
                />
                <select
                  aria-label="Sắp xếp danh sách"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="h-9 pl-8 pr-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="stt">Thứ tự STT</option>
                  <option value="group">Theo Nhóm</option>
                  <option value="discipline_desc">Kỷ luật (Cao → Thấp)</option>
                  <option value="issues_desc">Lượt lưu ý (Nhiều → Ít)</option>
                </select>
              </div>

              {excludedCountInScope > 0 && (
                <button
                  type="button"
                  onClick={() => setShowInactiveOut((prev) => !prev)}
                  className={`h-9 px-3 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition-colors tabular-nums ${
                    showInactiveOut
                      ? 'bg-amber-50 text-amber-900 border-amber-300'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <UserMinus className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>
                    {showInactiveOut
                      ? `Đang hiện HV ngoài kỳ (${excludedCountInScope})`
                      : `HV ngoài kỳ (+${excludedCountInScope})`}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Quick Result Filter Chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'Tất cả trạng thái' },
                { id: 'qualified', label: 'Đạt chuẩn trọn kỳ' },
                { id: 'has_issues', label: 'Có lượt lưu ý' },
                { id: 'honored', label: 'Được vinh danh / đề xuất' },
                { id: 'highlighted', label: 'Có Điểm sáng bài tập' },
              ] as Array<{ id: ResultFilterMode; label: string }>
            ).map((chip) => {
              const active = resultFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setResultFilter(chip.id)}
                  className={`h-7 px-2.5 rounded-lg text-xs font-bold border transition-colors ${
                    active
                      ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                      : 'bg-surface text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}

            <span className="ml-auto text-xs font-semibold text-slate-500 tabular-nums">
              Hiển thị {filteredRows.length} học viên
            </span>
          </div>
        </div>

        {/* Empty State */}
        {filteredRows.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-bold text-slate-700">
              Không tìm thấy học viên phù hợp với bộ lọc đang chọn.
            </p>
            <button
              type="button"
              onClick={() => {
                if (isFullClassRole) setGroupFilter('ALL');
                setResultFilter('all');
                setSearchTerm('');
              }}
              className="h-9 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors"
            >
              Đặt lại bộ lọc
            </button>
          </div>
        ) : (
          <>
            {/* DESKTOP MASTER TABLE */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">
                    <th className="px-2.5 py-3 text-center w-11">STT</th>
                    <th className="px-3 py-3 min-w-[190px]">Học viên</th>
                    <th className="px-2.5 py-3 w-24">Nhóm</th>
                    <th className="px-2.5 py-3 text-center w-16">Buổi</th>
                    <th className="px-2.5 py-3 w-36">Điểm danh sáng</th>
                    <th className="px-2.5 py-3 w-32">Camera (có mặt)</th>
                    <th className="px-2.5 py-3 w-36">Bài tập tối</th>
                    <th className="px-2.5 py-3 w-36">Ghi nhận</th>
                    <th className="px-3 py-3 text-right w-28">Kết quả kỳ</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map((row) => (
                    <SummaryDesktopRow
                      key={row.member.id}
                      row={row}
                      groupLabel={getGroupDisplayName(
                        row.member.group,
                        uiSettings.groupNames
                      )}
                      showPercentage={showPct}
                      onInspect={handleInspectRow}
                    />
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100/90 border-t-2 border-slate-300 text-xs font-extrabold text-slate-900 tabular-nums">
                    <td className="px-2.5 py-3 text-center">—</td>
                    <td className="px-3 py-3" colSpan={2}>
                      TỔNG HỢP DANH SÁCH ({footerAggregate.memberCount} HỌC VIÊN)
                    </td>
                    <td className="px-2.5 py-3 text-center">
                      {footerAggregate.gradedSessionTotal}/
                      {footerAggregate.eligibleSessionTotal}
                    </td>
                    <td className="px-2.5 py-3">
                      {footerAggregate.onTimeCount}/
                      {footerAggregate.attendanceGradedTotal} (
                      {footerAggregate.onTimeRate}%)
                    </td>
                    <td className="px-2.5 py-3">
                      {footerAggregate.cameraOnCount}/
                      {footerAggregate.attendedCameraGradedTotal} (
                      {footerAggregate.cameraRate}%)
                    </td>
                    <td className="px-2.5 py-3">
                      {footerAggregate.homeworkOnTimeCount}/
                      {footerAggregate.homeworkGradedTotal} (
                      {footerAggregate.homeworkRate}%)
                    </td>
                    <td className="px-2.5 py-3">
                      {footerAggregate.approvedHonorTotal > 0 && (
                        <span className="mr-2 text-amber-800">
                          {footerAggregate.approvedHonorTotal} vinh danh
                        </span>
                      )}
                      {footerAggregate.highlightTotal > 0 && (
                        <span className="text-teal-800">
                          {footerAggregate.highlightTotal} điểm sáng
                        </span>
                      )}
                      {footerAggregate.approvedHonorTotal === 0 &&
                        footerAggregate.highlightTotal === 0 &&
                        '—'}
                    </td>
                    <td className="px-3 py-3 text-right text-emerald-800">
                      Đạt: {footerAggregate.qualifiedMemberCount}/
                      {footerAggregate.memberCount} (
                      {footerAggregate.qualifiedMemberRate}%)
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* MOBILE & TABLET CARDS */}
            <div className="lg:hidden divide-y divide-slate-200">
              {filteredRows.map((row) => {
                const { member } = row;
                const gMeta = getGroupVisualMeta(member.group);
                const gLabel = getGroupDisplayName(
                  member.group,
                  uiSettings.groupNames
                );
                const borderLeft = gMeta.borderLeft;

                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => handleInspectRow(row)}
                    className={`w-full text-left p-3.5 border-l-[3px] ${borderLeft} hover:bg-slate-50 transition-colors space-y-2.5`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <MemberFunAvatar
                          memberId={member.id}
                          fullName={member.fullName}
                          avatarUrl={member.avatarUrl}
                          sizeClass="w-9 h-9"
                          ringClass="ring-1 ring-slate-200"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-bold text-slate-400 tabular-nums">
                              #{member.stt}
                            </span>
                            <span className="text-sm font-extrabold text-slate-900 truncate">
                              {member.fullName}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[11px] font-bold border ${gMeta.badgeBg} ${gMeta.badgeText} ${gMeta.badgeBorder}`}
                            >
                              {gLabel}
                            </span>
                            <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                              {row.gradedDays}/{row.eligibleDays} buổi
                            </span>
                            {row.lifecycle !== 'active' && (
                              <span className="text-[11px] font-semibold text-amber-700">
                                • {row.lifecycleLabel}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0 tabular-nums">
                        {row.gradedDays === 0 ? (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-500 border border-slate-200">
                            Chưa chấm
                          </span>
                        ) : row.isPeriodQualified ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-200">
                            <CheckCircle2
                              className="w-3 h-3"
                              strokeWidth={1.75}
                            />
                            Đạt chuẩn
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
                            {row.totalIssues} lưu ý
                          </span>
                        )}
                      </div>
                    </div>

                    {/* 3-Column Metrics Mini Grid */}
                    <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 border border-slate-200/80 px-2.5 py-2 text-xs tabular-nums">
                      <div>
                        <div className="text-[10px] font-bold text-slate-500 uppercase">
                          Đúng giờ
                        </div>
                        <div className="font-extrabold text-slate-900">
                          {row.attendanceGradedDays === 0
                            ? '—'
                            : `${row.onTimeCount}/${row.attendanceGradedDays} (${row.onTimeRate}%)`}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-bold text-slate-500 uppercase">
                          Mở cam
                        </div>
                        <div className="font-extrabold text-slate-900">
                          {row.attendedCameraGradedDays === 0
                            ? '—'
                            : `${row.cameraOnCount}/${row.attendedCameraGradedDays} (${row.cameraRate}%)`}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-bold text-slate-500 uppercase">
                          Bài tập
                        </div>
                        <div className="font-extrabold text-slate-900">
                          {row.homeworkGradedDays === 0
                            ? '—'
                            : `${row.homeworkOnTimeCount}/${row.homeworkGradedDays} (${row.homeworkRate}%)`}
                        </div>
                      </div>
                    </div>

                    {/* Issue / Honor Chips on Mobile */}
                    {(row.lateCount > 0 ||
                      row.absentTotalCount > 0 ||
                      row.cameraOffCount > 0 ||
                      row.homeworkLateCount > 0 ||
                      row.homeworkMissingCount > 0 ||
                      row.approvedHonorCount > 0 ||
                      row.highlightCount > 0) && (
                      <div className="flex flex-wrap gap-1 tabular-nums">
                        {row.approvedHonorCount > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300">
                            <Award className="w-3 h-3" strokeWidth={1.75} />
                            Vinh danh
                          </span>
                        )}
                        {row.highlightCount > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-teal-50 text-teal-800 border border-teal-200">
                            <Sparkles className="w-3 h-3" strokeWidth={1.75} />
                            {row.highlightCount} điểm sáng
                          </span>
                        )}
                        {row.lateCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            {row.lateCount} muộn
                          </span>
                        )}
                        {row.absentTotalCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded text-[11px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
                            {row.absentTotalCount} vắng
                          </span>
                        )}
                        {row.cameraOffCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded text-[11px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
                            {row.cameraOffCount} tắt cam
                          </span>
                        )}
                        {row.homeworkLateCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            {row.homeworkLateCount} bài muộn
                          </span>
                        )}
                        {row.homeworkMissingCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded text-[11px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
                            {row.homeworkMissingCount} thiếu bài
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}

              {/* Mobile Total Footer */}
              <div className="p-3.5 bg-slate-100/90 text-xs font-bold text-slate-800 space-y-1 tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold">
                    TỔNG ({footerAggregate.memberCount} HV)
                  </span>
                  <span className="font-extrabold text-emerald-800">
                    Đạt chuẩn: {footerAggregate.qualifiedMemberCount}/
                    {footerAggregate.memberCount} (
                    {footerAggregate.qualifiedMemberRate}%)
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                  <span>Đúng giờ: {footerAggregate.onTimeRate}%</span>
                  <span>Mở cam: {footerAggregate.cameraRate}%</span>
                  <span>Bài đúng hạn: {footerAggregate.homeworkRate}%</span>
                </div>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Portaled Personal Period Diary Modal */}
      <MemberPeriodDiaryModal
        row={inspectingRow}
        periodTitle={report.periodTitle}
        periodSubtitle={report.periodSubtitle}
        groupDisplayName={
          inspectingRow
            ? getGroupDisplayName(
                inspectingRow.member.group,
                uiSettings.groupNames
              )
            : ''
        }
        onClose={() => setInspectingMemberId(null)}
      />
    </div>
  );
};
