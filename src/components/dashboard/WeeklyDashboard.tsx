import React, { useMemo, useState } from 'react';
import { Maximize2, Minimize2, Presentation } from 'lucide-react';
import {
  AuthLevel,
  DailyLog,
  getGroupDisplayName,
  getGroupIds,
  getGroupPresentationNoteKey,
  GroupId,
  GroupPresentationNoteMap,
  LearningHonorRecord,
  Member,
  UiSettings,
  WeekConfig,
} from '../../types';
import { computeWeeklyDashboard, formatDateVN } from '../../utils/analytics';
import { PhoenixLogo } from '../common/PhoenixLogo';
import {
  PrevWeekHonorBanner,
  PrevWeekHonorEntry,
} from '../common/PrevWeekHonorBanner';
import { DisplayControls } from '../layout/DisplayControls';
import { GroupDetailModal } from './GroupDetailModal';
import { GroupSummaryGrid } from './GroupSummaryGrid';
import { KpiCards } from './KpiCards';
import { LearningHonorBoard } from './LearningHonorBoard';
import { MemberDetailsBoard } from './MemberDetailsBoard';

interface WeeklyDashboardProps {
  members: Member[];
  logs: DailyLog[];
  weeks: WeekConfig[];
  selectedWeek: number;
  onSelectWeek: (weekNumber: number) => void;
  uiSettings: UiSettings;
  groupNotes: GroupPresentationNoteMap;
  learningHonors: LearningHonorRecord[];
  authLevel: AuthLevel;
  onSaveGroupNote: (weekNumber: number, group: GroupId, note: string) => void;
  onUpdateMemberAvatar?: (member: Member, nextAvatarUrl: string) => void;
  onToggleLearningPrevHonors?: () => void;
  onOpenHonorManagement?: () => void;
  canUsePresentation: boolean;
  canViewIndividualDetails: boolean;
  lockedGroup: GroupId | null;
  visibleGroupFilter: GroupId | null;
  isAdmin: boolean;
  isPresentationMode: boolean;
  onTogglePresentation: (next: boolean) => void;
  onNotify: (text: string, tone?: 'success' | 'info') => void;
}

type PresentationFocus = 'all' | 'overview' | 'members';

export const WeeklyDashboard: React.FC<WeeklyDashboardProps> = ({
  members,
  logs,
  weeks,
  selectedWeek,
  onSelectWeek,
  uiSettings,
  groupNotes,
  learningHonors,
  authLevel,
  onSaveGroupNote,
  onUpdateMemberAvatar,
  onToggleLearningPrevHonors,
  onOpenHonorManagement,
  canUsePresentation,
  canViewIndividualDetails,
  lockedGroup,
  visibleGroupFilter,
  isAdmin,
  isPresentationMode,
  onTogglePresentation,
  onNotify,
}) => {
  const [focusView, setFocusView] = useState<PresentationFocus>('all');
  const [detailGroup, setDetailGroup] = useState<GroupId | null>(null);

  const currentWeek = useMemo(
    () => weeks.find((w) => w.weekNumber === selectedWeek) ?? weeks[0],
    [weeks, selectedWeek]
  );

  const prevWeek = useMemo(() => {
    const sorted = [...weeks].sort((a, b) => a.weekNumber - b.weekNumber);
    const idx = sorted.findIndex((w) => w.weekNumber === selectedWeek);
    return idx > 0 ? sorted[idx - 1] : undefined;
  }, [weeks, selectedWeek]);

  const prevWeekHonorEntries = useMemo<PrevWeekHonorEntry[]>(() => {
    if (!prevWeek) return [];
    const memberById = new Map<string, Member>(members.map((m) => [m.id, m]));
    const list: PrevWeekHonorEntry[] = [];
    for (const h of learningHonors) {
      if (
        h.weekNumber !== prevWeek.weekNumber ||
        h.nominationStatus !== 'approved'
      ) {
        continue;
      }
      const member = memberById.get(h.memberId);
      if (!member) continue;
      list.push({
        member,
        groupLabel: getGroupDisplayName(member.group, uiSettings.groupNames),
        subtitle:
          h.reason.trim() || 'Đạt chuẩn kỷ luật & lan tỏa năng lượng tích cực',
      });
    }
    return list.sort((a, b) => a.member.stt - b.member.stt);
  }, [prevWeek, learningHonors, members, uiSettings.groupNames]);

  const canToggleLearningPrevHonors =
    authLevel === 'admin' || authLevel === 'banhoctap';

  const activeGroupIds = useMemo(
    () =>
      getGroupIds(
        uiSettings.groupNames,
        members.map((m) => m.group)
      ),
    [uiSettings.groupNames, members]
  );

  const stats = useMemo(
    () =>
      computeWeeklyDashboard(
        members,
        logs,
        selectedWeek,
        currentWeek?.studyDates,
        activeGroupIds
      ),
    [members, logs, selectedWeek, currentWeek, activeGroupIds]
  );

  const visibleGroupSummaries = useMemo(() => {
    if (!visibleGroupFilter) return stats.groupSummaries;
    return stats.groupSummaries.filter((g) => g.group === visibleGroupFilter);
  }, [stats.groupSummaries, visibleGroupFilter]);

  const canClickGroup = (groupId: GroupId): boolean => {
    if (visibleGroupFilter && visibleGroupFilter !== groupId) return false;
    return true;
  };

  const handleSelectGroupCard = (groupId: GroupId) => {
    if (!canClickGroup(groupId)) return;
    setDetailGroup(groupId);
  };

  const showOverview = !isPresentationMode || focusView !== 'members';
  const showMembers =
    canViewIndividualDetails &&
    (!isPresentationMode || focusView !== 'overview');

  const activeGroupNote =
    detailGroup && currentWeek
      ? groupNotes[
          getGroupPresentationNoteKey(currentWeek.weekNumber, detailGroup)
        ] ?? ''
      : '';

  return (
    <div
      className={`space-y-6 animate-fade-in ${
        isPresentationMode
          ? 'max-w-[1440px] mx-auto px-4 sm:px-8 py-6 sm:py-8 min-h-screen'
          : ''
      }`}
    >
      {/* Banner Vinh Danh Tuần Trước (Ban Học Tập — Admin & BHT được quyền ẩn/hiện) */}
      {!isPresentationMode && onToggleLearningPrevHonors && (
        <PrevWeekHonorBanner
          division="learning"
          prevWeekLabel={prevWeek?.label ?? null}
          entries={prevWeekHonorEntries}
          isVisibleToClass={uiSettings.showLearningPrevHonors}
          canToggleVisibility={canToggleLearningPrevHonors}
          onToggleVisibility={onToggleLearningPrevHonors}
          onManageHonors={onOpenHonorManagement}
        />
      )}

      {/* Header / Presentation Bar */}
      {isPresentationMode && canUsePresentation ? (
        <div className="rounded-2xl bg-gradient-to-r from-[#1D6A4A] via-[#237A56] to-[#177B82] dark:from-[#16362A] dark:via-[#1C4738] dark:to-[#183E42] text-white border border-[#1B6144] dark:border-[#2B5D4A] shadow-soft p-5 sm:p-7">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-4 min-w-0">
              <PhoenixLogo size="lg" />
              <div className="space-y-1.5 min-w-0">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-[#FEF0D4] text-xs font-bold uppercase tracking-wider">
                  <Presentation className="w-3.5 h-3.5" />
                  <span>Chế độ trình chiếu Zoom</span>
                </div>
                <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
                  {uiSettings.appName} —{' '}
                  {currentWeek?.label ?? `Tuần ${selectedWeek}`}
                </h1>
                {currentWeek && (
                  <p className="text-white/90 text-base sm:text-lg font-medium tabular-nums">
                    {currentWeek.topic} ({formatDateVN(currentWeek.startDate)} –{' '}
                    {formatDateVN(currentWeek.endDate)})
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <DisplayControls variant="inverted" compact />

              <select
                aria-label="Chọn tuần trình chiếu"
                value={selectedWeek}
                onChange={(e) => onSelectWeek(Number(e.target.value))}
                className="h-10 px-3.5 rounded-xl bg-white/15 hover:bg-white/20 text-white border border-white/25 font-bold text-sm cursor-pointer"
              >
                {weeks.map((w) => (
                  <option
                    key={w.weekNumber}
                    value={w.weekNumber}
                    className="bg-surface text-slate-900"
                  >
                    {w.label}
                  </option>
                ))}
              </select>

              <div className="inline-flex rounded-xl bg-white/10 p-1 border border-white/20">
                {[
                  { id: 'all', label: 'Toàn cảnh' },
                  { id: 'overview', label: 'KPI & Các Nhóm' },
                  { id: 'members', label: 'Danh sách cá nhân' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFocusView(opt.id as PresentationFocus)}
                    className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                      focusView === opt.id
                        ? 'bg-white text-[#1B6144]'
                        : 'text-white/80 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  setFocusView('all');
                  onTogglePresentation(false);
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FEF0D4] hover:bg-[#FDDFA5] text-[#1C1917] font-extrabold text-sm transition-colors"
              >
                <Minimize2 className="w-4 h-4" />
                <span>Thoát trình chiếu (Esc)</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gradient-to-br from-surface via-surface to-emerald-50/55 rounded-2xl border border-slate-200 shadow-soft p-4 sm:p-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-teal-700">
              Báo cáo tuần
            </p>
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 mt-1 tracking-tight">
              {currentWeek
                ? `${currentWeek.label}${currentWeek.topic ? `: ${currentWeek.topic}` : ''}`
                : weeks.length === 0
                  ? 'Chưa có tuần học nào được tạo'
                  : `Tuần ${selectedWeek}`}
            </h1>
            {currentWeek && (
              <p className="text-sm text-slate-500 mt-1 tabular-nums">
                {formatDateVN(currentWeek.startDate)} –{' '}
                {formatDateVN(currentWeek.endDate)} •{' '}
                {currentWeek.studyDates.length} buổi học • {stats.totalMembers}{' '}
                thành viên hoạt động
              </p>
            )}
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 w-full md:w-auto">
            <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 min-w-0 w-full sm:w-auto">
              <label
                htmlFor="dashboard-week-select"
                className="text-sm font-semibold text-slate-600 shrink-0"
              >
                Tuần học:
              </label>
              <select
                id="dashboard-week-select"
                value={selectedWeek}
                disabled={weeks.length === 0}
                onChange={(e) => onSelectWeek(Number(e.target.value))}
                className="w-full sm:w-auto max-w-full min-w-0 px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 font-bold text-sm min-h-[40px] disabled:opacity-60"
              >
                {weeks.length === 0 ? (
                  <option value={selectedWeek}>Chưa có tuần học</option>
                ) : (
                  weeks.map((w) => (
                    <option key={w.weekNumber} value={w.weekNumber}>
                      {w.label}
                      {w.topic ? ` — ${w.topic}` : ''}
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* Chỉ hiện trên tablet (md) — desktop (lg+) đã có nút cố định trên Sub-Nav */}
            {canUsePresentation && (
              <button
                type="button"
                onClick={() => onTogglePresentation(true)}
                className="hidden md:inline-flex lg:hidden items-center justify-center gap-2 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm min-h-[40px] transition-colors"
              >
                <Presentation className="w-4 h-4" />
                <span>Trình chiếu Zoom</span>
                <Maximize2 className="w-3.5 h-3.5 opacity-80" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Empty state if 0 weeks or week has 0 logs */}
      {weeks.length === 0 ? (
        <div className="bg-surface rounded-2xl border border-slate-200 p-8 sm:p-10 text-center space-y-3">
          <h2 className="text-lg font-bold text-slate-800">
            Chưa có tuần học nào được khởi tạo
          </h2>
          <p className="text-sm text-slate-500 max-w-lg mx-auto">
            Ban Học Tập hoặc Quản trị viên có thể tạo tuần học đầu tiên tại mục Quản lý Tuần học trong tab Quản Lý Lớp.
          </p>
          {canViewIndividualDetails && onOpenHonorManagement && (
            <button
              type="button"
              onClick={onOpenHonorManagement}
              className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm transition-colors"
            >
              Mở Quản Lý Lớp để tạo tuần học
            </button>
          )}
        </div>
      ) : (
        stats.totalLogs === 0 && (
          <div className="bg-surface rounded-2xl border border-slate-200 p-8 sm:p-10 text-center">
            <h2 className="text-lg font-bold text-slate-800">
              Chưa có dữ liệu điểm danh cho{' '}
              {currentWeek?.label ?? `Tuần ${selectedWeek}`}
            </h2>
            <p className="text-sm text-slate-500 mt-1.5 max-w-lg mx-auto">
              Số liệu sẽ tự động cập nhật ngay khi cán sự chấm điểm ở tab Sổ Theo Dõi Ngày.
            </p>
          </div>
        )
      )}

      {/* 4 KPI Cards + Tổng kết 4 nhóm (Clickable Cards) */}
      {showOverview && (
        <>
          <KpiCards
            stats={stats}
            showPercentage={uiSettings.showPercentage}
            presentationMode={isPresentationMode}
          />

          {uiSettings.showGroupSummary ? (
            <GroupSummaryGrid
              summaries={visibleGroupSummaries}
              groupNames={uiSettings.groupNames}
              showPercentage={uiSettings.showPercentage}
              restrictedSingleGroup={Boolean(visibleGroupFilter)}
              presentationMode={isPresentationMode}
              canClickGroup={canClickGroup}
              onSelectGroup={handleSelectGroupCard}
            />
          ) : isAdmin ? (
            <div className="rounded-2xl bg-slate-50 border border-slate-200 px-4 py-3 text-xs sm:text-sm text-slate-600">
              Phần <strong>Tổng kết các nhóm</strong> đang được tắt trong mục{' '}
              <em>Cấu hình Giao diện &amp; Hiển thị</em> (Tab Quản Lý Lớp).
            </div>
          ) : null}

          <LearningHonorBoard
            week={currentWeek}
            weekNumber={selectedWeek}
            members={members}
            learningHonors={learningHonors}
            groupNames={uiSettings.groupNames}
            cohortName={uiSettings.cohortName || 'Nhân Sinh'}
            authLevel={authLevel}
            lockedGroup={lockedGroup}
            visibleGroupFilter={visibleGroupFilter}
            presentationMode={isPresentationMode}
            onOpenHonorManagement={onOpenHonorManagement}
            onNotify={onNotify}
          />
        </>
      )}

      {/* Danh sách chi tiết cá nhân: CHỈ hiển thị cho admin và banhoctap */}
      {showMembers && (
        <MemberDetailsBoard
          qualifiedByGroup={stats.qualifiedByGroup}
          totalQualified={stats.qualifiedCount}
          attentionList={stats.attentionList}
          groupNames={uiSettings.groupNames}
          weekLabel={currentWeek?.label ?? `Tuần ${selectedWeek}`}
          presentationMode={isPresentationMode}
        />
      )}

      {/* Modal Chi Tiết Nhóm — Hiển thị Gương mặt thân quen & Ghi chú trình bày */}
      <GroupDetailModal
        isOpen={Boolean(detailGroup)}
        group={detailGroup}
        week={currentWeek}
        members={members}
        logs={logs}
        groupNames={uiSettings.groupNames}
        presentationNote={activeGroupNote}
        showPrivateNotes={authLevel !== 'guest'}
        showPresentationNoteSection={
          authLevel !== 'guest' && authLevel !== 'banthechat'
        }
        canEditPresentationNote={canViewIndividualDetails}
        canEditAvatars={
          authLevel === 'admin' ||
          authLevel === 'banhoctap' ||
          authLevel === 'group' ||
          authLevel === 'group_officer'
        }
        lockedGroup={lockedGroup}
        onUpdateMemberAvatar={onUpdateMemberAvatar}
        onSavePresentationNote={(weekNumber, groupId, note) => {
          onSaveGroupNote(weekNumber, groupId, note);
          onNotify('Đã lưu ghi chú trình bày cho nhóm!');
        }}
        onNotify={onNotify}
        onClose={() => setDetailGroup(null)}
      />
    </div>
  );
};
