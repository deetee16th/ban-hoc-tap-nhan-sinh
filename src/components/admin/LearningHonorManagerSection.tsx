import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  Crown,
  Search,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import {
  AuthLevel,
  DailyLog,
  getGroupDisplayName,
  getGroupIds,
  getGroupVisualMeta,
  GroupId,
  LearningHonorRecord,
  Member,
  PtNominationStatus,
  WeekConfig,
} from '../../types';
import {
  formatDateVN,
  isMemberActiveInWeek,
  isMemberEligibleOnDate,
} from '../../utils/analytics';
import {
  canApproveLearningHonor,
  canNominateLearningMember,
} from '../../utils/auth';
import { copyTextToClipboard } from '../../utils/zaloReport';
import { MemberFunAvatar } from '../common/MemberFunAvatar';

interface LearningHonorManagerSectionProps {
  weeks: WeekConfig[];
  selectedWeek: number;
  onSelectWeek: (weekNumber: number) => void;
  members: Member[];
  logs: DailyLog[];
  learningHonors: LearningHonorRecord[];
  groupNames: Record<GroupId, string>;
  cohortName: string;
  authLevel: AuthLevel;
  lockedGroup: GroupId | null;
  onUpsertHonor: (input: {
    weekNumber: number;
    memberId: string;
    nominationStatus: PtNominationStatus;
    reason?: string;
  }) => Promise<void>;
  onNotify: (text: string, tone?: 'success' | 'info') => void;
}

type ReviewQueueFilter = 'all' | 'pending' | 'approved' | 'rejected';

interface MemberWeekLearningSnapshot {
  eligibleDays: number;
  onTimeDays: number;
  cameraOnDays: number;
  homeworkOnTimeDays: number;
  gradedDays: number;
  isWeekQualified: boolean;
  latestHighlight: string;
}

const STATUS_PRIORITY: Record<PtNominationStatus, number> = {
  pending: 0,
  approved: 1,
  rejected: 2,
  none: 3,
};

function computeMemberWeekSnapshot(
  member: Member,
  studyDates: string[],
  logMap: Map<string, DailyLog>
): MemberWeekLearningSnapshot {
  let eligibleDays = 0;
  let onTimeDays = 0;
  let cameraOnDays = 0;
  let homeworkOnTimeDays = 0;
  let gradedDays = 0;
  let latestHighlight = '';

  for (const date of studyDates) {
    if (!isMemberEligibleOnDate(member, date)) continue;
    eligibleDays += 1;
    const log = logMap.get(`${date}::${member.id}`);
    if (!log) continue;

    if (
      log.attendance !== 'Chưa chấm' ||
      log.camera !== 'Chưa chấm' ||
      log.homework !== 'Chưa chấm'
    ) {
      gradedDays += 1;
    }
    if (log.attendance === 'Đúng giờ') onTimeDays += 1;
    if (log.camera === 'Có') cameraOnDays += 1;
    if (log.homework === 'Đúng hạn') homeworkOnTimeDays += 1;
    if (log.homeworkFeedback.trim()) {
      latestHighlight = log.homeworkFeedback.trim();
    }
  }

  const isWeekQualified =
    eligibleDays > 0 &&
    gradedDays === eligibleDays &&
    onTimeDays === eligibleDays &&
    cameraOnDays === eligibleDays &&
    homeworkOnTimeDays === eligibleDays;

  return {
    eligibleDays,
    onTimeDays,
    cameraOnDays,
    homeworkOnTimeDays,
    gradedDays,
    isWeekQualified,
    latestHighlight,
  };
}

interface HonorRowItemProps {
  member: Member;
  groupLabel: string;
  snapshot: MemberWeekLearningSnapshot;
  honor: LearningHonorRecord | undefined;
  canApprove: boolean;
  canNominate: boolean;
  /** Khi ở danh sách chọn bổ sung (chưa đề xuất), yêu cầu xác nhận 2 bước để chống bấm nhầm */
  requireConfirmApprove?: boolean;
  onCommitAction: (
    member: Member,
    status: PtNominationStatus,
    reason: string
  ) => void;
}

const HonorReviewRow: React.FC<HonorRowItemProps> = React.memo(
  ({
    member,
    groupLabel,
    snapshot,
    honor,
    canApprove,
    canNominate,
    requireConfirmApprove = false,
    onCommitAction,
  }) => {
    const status: PtNominationStatus = honor?.nominationStatus ?? 'none';
    const savedReason = honor?.reason ?? '';
    const [reasonDraft, setReasonDraft] = useState(savedReason);
    const [focused, setFocused] = useState(false);
    const [confirmingDirectApprove, setConfirmingDirectApprove] =
      useState(false);

    useEffect(() => {
      if (!focused) {
        setReasonDraft(savedReason);
      }
    }, [savedReason, focused]);

    useEffect(() => {
      setConfirmingDirectApprove(false);
    }, [status]);

    const meta = getGroupVisualMeta(member.group);

    const canEditReason =
      canApprove || (canNominate && (status === 'none' || status === 'pending'));

    const resolveEffectiveReason = (targetStatus: PtNominationStatus): string => {
      if (targetStatus === 'none') return '';
      const trimmed = reasonDraft.trim();
      if (trimmed) return trimmed;
      if (snapshot.latestHighlight) return snapshot.latestHighlight;
      if (snapshot.isWeekQualified) return 'Đạt chuẩn kỷ luật học tập cả tuần';
      return '';
    };

    const handleBlurReason = () => {
      setFocused(false);
      if (status !== 'none' && reasonDraft.trim() !== savedReason.trim()) {
        onCommitAction(member, status, reasonDraft.trim());
      }
    };

    return (
      <div
        className={`rounded-xl border p-3.5 transition-colors ${
          status === 'pending'
            ? 'bg-emerald-50/45 border-emerald-300'
            : status === 'approved'
              ? 'bg-amber-50/50 border-amber-300'
              : status === 'rejected'
                ? 'bg-slate-50 border-slate-200 opacity-85'
                : 'bg-surface border-slate-200'
        }`}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
          {/* 1. Member + Group */}
          <div className="lg:col-span-3 flex items-center gap-2.5 min-w-0">
            <MemberFunAvatar
              memberId={member.id}
              fullName={member.fullName}
              avatarUrl={member.avatarUrl}
              sizeClass="w-10 h-10"
              ringClass={
                status === 'approved'
                  ? 'ring-2 ring-amber-400'
                  : status === 'pending'
                    ? 'ring-2 ring-emerald-500'
                    : 'ring-2 ring-slate-200'
              }
            />
            <div className="min-w-0">
              <div className="font-extrabold text-sm text-slate-900 truncate">
                <span className="text-slate-400 font-semibold mr-1 tabular-nums">
                  #{member.stt}
                </span>
                {member.fullName}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${meta.badgeBg} ${meta.badgeText} ${meta.badgeBorder}`}
                >
                  {groupLabel}
                </span>
                {status === 'pending' && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-600 text-white">
                    Chờ BHT duyệt
                  </span>
                )}
                {status === 'approved' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300">
                    <Award className="w-3 h-3" strokeWidth={1.85} />
                    <span>Đã duyệt</span>
                  </span>
                )}
                {status === 'rejected' && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700">
                    Chưa duyệt
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* 2. Weekly learning summary */}
          <div className="lg:col-span-3 space-y-1 min-w-0">
            {snapshot.eligibleDays === 0 ? (
              <span className="text-xs text-slate-400">Chưa có buổi học</span>
            ) : snapshot.isWeekQualified ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                <span>Đạt chuẩn cả tuần ({snapshot.eligibleDays} buổi)</span>
              </span>
            ) : (
              <div className="text-xs font-semibold text-slate-700 tabular-nums">
                Đúng giờ {snapshot.onTimeDays}/{snapshot.eligibleDays} • Cam{' '}
                {snapshot.cameraOnDays}/{snapshot.eligibleDays} • Bài{' '}
                {snapshot.homeworkOnTimeDays}/{snapshot.eligibleDays}
              </div>
            )}
            {snapshot.latestHighlight && (
              <p
                className="text-[11px] text-amber-900 line-clamp-2 leading-snug"
                title={snapshot.latestHighlight}
              >
                Điểm sáng: “{snapshot.latestHighlight}”
              </p>
            )}
          </div>

          {/* 3. Reason Input */}
          <div className="lg:col-span-3 min-w-0">
            {canEditReason ? (
              <input
                type="text"
                value={reasonDraft}
                onFocus={() => setFocused(true)}
                onBlur={handleBlurReason}
                onChange={(e) => setReasonDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
                placeholder={
                  snapshot.latestHighlight
                    ? `Mặc định: ${snapshot.latestHighlight}`
                    : 'Nhập lý do đề xuất / ghi nhận...'
                }
                aria-label={`Lý do vinh danh ${member.fullName}`}
                className="w-full h-9 px-3 rounded-xl bg-surface border border-slate-200 focus:border-emerald-600 text-xs text-slate-900 placeholder:text-slate-400"
              />
            ) : (
              <p className="text-xs text-slate-700 whitespace-normal break-words">
                {savedReason || <span className="text-slate-400">—</span>}
              </p>
            )}
          </div>

          {/* 4. Actions */}
          <div className="lg:col-span-3 flex flex-wrap items-center justify-end gap-1.5">
            {canApprove ? (
              requireConfirmApprove && status === 'none' ? (
                confirmingDirectApprove ? (
                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmingDirectApprove(false);
                        onCommitAction(
                          member,
                          'approved',
                          resolveEffectiveReason('approved')
                        );
                      }}
                      className="tap-compact h-8 px-2.5 rounded-lg bg-[#D97706] hover:bg-[#B45309] text-white font-bold text-xs inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" strokeWidth={2} />
                      <span>Xác nhận duyệt</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingDirectApprove(false)}
                      className="tap-compact h-8 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs"
                    >
                      Hủy
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        onCommitAction(
                          member,
                          'pending',
                          resolveEffectiveReason('pending')
                        )
                      }
                      className="tap-compact h-8 px-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 font-bold text-xs inline-flex items-center gap-1"
                    >
                      <Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} />
                      <span>Đưa lên chờ duyệt</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingDirectApprove(true)}
                      className="tap-compact h-8 px-2.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 font-bold text-xs"
                    >
                      Chọn duyệt
                    </button>
                  </>
                )
              ) : (
                <>
                  {status !== 'approved' && (
                    <button
                      type="button"
                      onClick={() =>
                        onCommitAction(
                          member,
                          'approved',
                          resolveEffectiveReason('approved')
                        )
                      }
                      className="tap-compact h-8 px-3 rounded-lg bg-[#D97706] hover:bg-[#B45309] text-white font-bold text-xs inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" strokeWidth={2} />
                      <span>Duyệt vinh danh</span>
                    </button>
                  )}
                  {(status === 'approved' || status === 'rejected') && (
                    <button
                      type="button"
                      onClick={() =>
                        onCommitAction(
                          member,
                          'pending',
                          resolveEffectiveReason('pending')
                        )
                      }
                      title="Hoàn tác về Chờ duyệt (giữ nguyên đề xuất của nhóm)"
                      className="tap-compact h-8 px-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 font-bold text-xs"
                    >
                      Chờ duyệt
                    </button>
                  )}
                  {(status === 'pending' || status === 'approved') && (
                    <button
                      type="button"
                      onClick={() =>
                        onCommitAction(
                          member,
                          'rejected',
                          resolveEffectiveReason('rejected')
                        )
                      }
                      className="tap-compact h-8 px-2.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-xs"
                    >
                      Chưa duyệt
                    </button>
                  )}
                  {status !== 'none' && (
                    <button
                      type="button"
                      onClick={() => onCommitAction(member, 'none', '')}
                      className="tap-compact h-8 px-2.5 rounded-lg bg-surface hover:bg-rose-50 border border-slate-200 text-slate-600 hover:text-rose-700 font-bold text-xs"
                    >
                      Bỏ
                    </button>
                  )}
                </>
              )
            ) : canNominate ? (
              status === 'none' || status === 'rejected' ? (
                <button
                  type="button"
                  onClick={() =>
                    onCommitAction(
                      member,
                      'pending',
                      resolveEffectiveReason('pending')
                    )
                  }
                  className="tap-compact h-9 px-3.5 rounded-xl bg-[#237A56] hover:bg-[#1B6144] text-white font-bold text-xs inline-flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>
                    {status === 'rejected'
                      ? 'Đề xuất lại'
                      : 'Đề xuất vinh danh'}
                  </span>
                </button>
              ) : status === 'pending' ? (
                <button
                  type="button"
                  onClick={() => onCommitAction(member, 'none', '')}
                  className="tap-compact h-8 px-3 rounded-lg bg-surface hover:bg-rose-50 border border-slate-200 text-slate-700 hover:text-rose-700 font-bold text-xs"
                >
                  Hủy đề xuất
                </button>
              ) : null
            ) : null}
          </div>
        </div>
      </div>
    );
  }
);

export const LearningHonorManagerSection: React.FC<
  LearningHonorManagerSectionProps
> = ({
  weeks,
  selectedWeek,
  onSelectWeek,
  members,
  logs,
  learningHonors,
  groupNames,
  cohortName,
  authLevel,
  lockedGroup,
  onUpsertHonor,
  onNotify,
}) => {
  const canApprove = canApproveLearningHonor(authLevel);
  const [reviewFilter, setReviewFilter] = useState<ReviewQueueFilter>('all');
  const [showManualPicker, setShowManualPicker] = useState(false);
  const [manualGroupFilter, setManualGroupFilter] = useState<'ALL' | GroupId>(
    lockedGroup ?? 'ALL'
  );
  const [manualSearch, setManualSearch] = useState('');

  const activeGroupIds = useMemo(
    () =>
      getGroupIds(
        groupNames,
        members.map((m) => m.group)
      ),
    [groupNames, members]
  );

  useEffect(() => {
    setManualGroupFilter(lockedGroup ?? 'ALL');
  }, [lockedGroup]);

  useEffect(() => {
    if (
      !lockedGroup &&
      manualGroupFilter !== 'ALL' &&
      !activeGroupIds.includes(manualGroupFilter)
    ) {
      setManualGroupFilter('ALL');
    }
  }, [activeGroupIds, lockedGroup, manualGroupFilter]);

  const currentWeek = useMemo(
    () => weeks.find((w) => w.weekNumber === selectedWeek) ?? weeks[0],
    [weeks, selectedWeek]
  );

  const studyDates = currentWeek?.studyDates ?? [];

  const scopedMembers = useMemo(() => {
    return members
      .filter((m) => {
        if (lockedGroup && m.group !== lockedGroup) return false;
        return isMemberActiveInWeek(m, studyDates);
      })
      .sort((a, b) => a.stt - b.stt);
  }, [members, lockedGroup, studyDates]);

  const honorByMember = useMemo(() => {
    const map = new Map<string, LearningHonorRecord>();
    for (const h of learningHonors) {
      if (h.weekNumber === selectedWeek) {
        map.set(h.memberId, h);
      }
    }
    return map;
  }, [learningHonors, selectedWeek]);

  const weekLogMap = useMemo(() => {
    const map = new Map<string, DailyLog>();
    const dateSet = new Set(studyDates);
    for (const log of logs) {
      if (log.weekNumber === selectedWeek || dateSet.has(log.date)) {
        map.set(`${log.date}::${log.memberId}`, log);
      }
    }
    return map;
  }, [logs, selectedWeek, studyDates]);

  const snapshotByMember = useMemo(() => {
    const map = new Map<string, MemberWeekLearningSnapshot>();
    for (const member of scopedMembers) {
      map.set(
        member.id,
        computeMemberWeekSnapshot(member, studyDates, weekLogMap)
      );
    }
    return map;
  }, [scopedMembers, studyDates, weekLogMap]);

  // 1. Hàng đợi ưu tiên: Mọi thành viên ĐÃ ĐƯỢC ĐỀ XUẤT / DUYỆT / CHƯA DUYỆT (xếp pending lên đầu!)
  const nominatedQueue = useMemo(() => {
    return scopedMembers
      .filter((m) => {
        const st = honorByMember.get(m.id)?.nominationStatus ?? 'none';
        return st !== 'none';
      })
      .sort((a, b) => {
        const stA = honorByMember.get(a.id)?.nominationStatus ?? 'none';
        const stB = honorByMember.get(b.id)?.nominationStatus ?? 'none';
        const diff = STATUS_PRIORITY[stA] - STATUS_PRIORITY[stB];
        if (diff !== 0) return diff;
        return a.stt - b.stt;
      });
  }, [scopedMembers, honorByMember]);

  // 2. Các thành viên chưa được đề xuất
  const unnominatedMembers = useMemo(() => {
    const q = manualSearch.trim().toLowerCase();
    return scopedMembers.filter((m) => {
      const st = honorByMember.get(m.id)?.nominationStatus ?? 'none';
      if (st !== 'none') return false;
      if (
        !lockedGroup &&
        manualGroupFilter !== 'ALL' &&
        m.group !== manualGroupFilter
      ) {
        return false;
      }
      if (q && !m.fullName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [
    scopedMembers,
    honorByMember,
    lockedGroup,
    manualGroupFilter,
    manualSearch,
  ]);

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const m of nominatedQueue) {
      const st = honorByMember.get(m.id)?.nominationStatus ?? 'none';
      if (st === 'pending') pending += 1;
      else if (st === 'approved') approved += 1;
      else if (st === 'rejected') rejected += 1;
    }
    return {
      totalNominated: nominatedQueue.length,
      pending,
      approved,
      rejected,
    };
  }, [nominatedQueue, honorByMember]);

  const visibleQueue = useMemo(() => {
    if (reviewFilter === 'all') return nominatedQueue;
    return nominatedQueue.filter(
      (m) => (honorByMember.get(m.id)?.nominationStatus ?? 'none') === reviewFilter
    );
  }, [nominatedQueue, reviewFilter, honorByMember]);

  // Với Trưởng nhóm: hiển thị tất cả thành viên nhóm mình, đưa người đã đề xuất/đã duyệt lên đầu!
  const groupOfficerSortedMembers = useMemo(() => {
    return [...scopedMembers].sort((a, b) => {
      const stA = honorByMember.get(a.id)?.nominationStatus ?? 'none';
      const stB = honorByMember.get(b.id)?.nominationStatus ?? 'none';
      const diff = STATUS_PRIORITY[stA] - STATUS_PRIORITY[stB];
      if (diff !== 0) return diff;
      return a.stt - b.stt;
    });
  }, [scopedMembers, honorByMember]);

  const handleCommitAction = async (
    member: Member,
    nominationStatus: PtNominationStatus,
    reason: string
  ) => {
    try {
      await onUpsertHonor({
        weekNumber: selectedWeek,
        memberId: member.id,
        nominationStatus,
        reason,
      });
      if (nominationStatus === 'approved') {
        onNotify(`Đã duyệt vinh danh học tập: ${member.fullName}`);
      } else if (nominationStatus === 'pending') {
        onNotify(`Đã chuyển ${member.fullName} về chờ duyệt`, 'info');
      } else if (nominationStatus === 'rejected') {
        onNotify(`Đã chuyển ${member.fullName} sang chưa duyệt`, 'info');
      } else {
        onNotify(`Đã bỏ đề xuất ${member.fullName}`, 'info');
      }
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : 'Không thể cập nhật trạng thái vinh danh.',
        'info'
      );
    }
  };

  const handleCopyHonorZalo = async () => {
    const approvedItems = nominatedQueue
      .map((member) => ({
        member,
        honor: honorByMember.get(member.id),
      }))
      .filter(
        (item): item is { member: Member; honor: LearningHonorRecord } =>
          item.honor !== undefined && item.honor.nominationStatus === 'approved'
      );

    if (approvedItems.length === 0) {
      onNotify('Chưa có học viên nào được duyệt vinh danh để sao chép.', 'info');
      return;
    }

    const safeCohort = cohortName.trim() || 'Nhân Sinh';
    const weekTitle = currentWeek?.label ?? `Tuần ${selectedWeek}`;
    const lines = [
      `VINH DANH HỌC TẬP — ${safeCohort.toUpperCase()} (${weekTitle.toUpperCase()})`,
      currentWeek?.topic ? `Chủ đề: ${currentWeek.topic}` : '',
      '',
      ...approvedItems.map((item, idx) => {
        const gLabel = getGroupDisplayName(item.member.group, groupNames);
        const reasonPart = item.honor.reason.trim()
          ? ` - ${item.honor.reason.trim()}`
          : '';
        return `${idx + 1}. ${item.member.fullName} (${gLabel})${reasonPart}`;
      }),
    ].filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''));

    const ok = await copyTextToClipboard(lines.join('\n'));
    if (ok) {
      onNotify('Đã sao chép danh sách Vinh danh Học tập gửi Zalo!');
    } else {
      onNotify('Trình duyệt không hỗ trợ sao chép tự động.', 'info');
    }
  };

  const emptySnapshot: MemberWeekLearningSnapshot = {
    eligibleDays: 0,
    onTimeDays: 0,
    cameraOnDays: 0,
    homeworkOnTimeDays: 0,
    gradedDays: 0,
    isWeekQualified: false,
    latestHighlight: '',
  };

  if (!currentWeek) {
    return null;
  }

  return (
    <section className="bg-surface rounded-2xl border border-slate-200 shadow-soft p-4 sm:p-5 space-y-4">
      {/* Top Title + Week Selector + Copy Zalo */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3.5 border-b border-slate-200">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
            <Crown className="w-5 h-5" strokeWidth={1.75} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
                {lockedGroup
                  ? `Đề Xuất Vinh Danh Học Tập — ${getGroupDisplayName(
                      lockedGroup,
                      groupNames
                    )}`
                  : 'Duyệt Đề Xuất Vinh Danh Học Tập'}
              </h2>
              {counts.pending > 0 && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-emerald-600 text-white tabular-nums">
                  {counts.pending} chờ duyệt
                </span>
              )}
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300 tabular-nums">
                {counts.approved} đã duyệt
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              {lockedGroup
                ? 'Những thành viên đã đề xuất được ghim lên đầu. Bấm "Đề xuất vinh danh" cho học viên tiêu biểu của nhóm trong tuần.'
                : 'Ưu tiên hiển thị các học viên được nhóm đề xuất lên hàng đầu để duyệt chính xác, tránh bấm nhầm.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="Chọn tuần quản lý vinh danh"
            value={selectedWeek}
            onChange={(e) => onSelectWeek(Number(e.target.value))}
            className="h-10 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-bold text-slate-900 tabular-nums"
          >
            {weeks.map((w) => (
              <option key={w.weekNumber} value={w.weekNumber}>
                {w.label} ({formatDateVN(w.startDate)} – {formatDateVN(w.endDate)})
              </option>
            ))}
          </select>

          {counts.approved > 0 && (
            <button
              type="button"
              onClick={() => void handleCopyHonorZalo()}
              className="h-10 px-3.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 font-bold text-xs inline-flex items-center gap-1.5"
            >
              <ClipboardCopy className="w-4 h-4" strokeWidth={1.75} />
              <span>Copy gửi Zalo</span>
            </button>
          )}
        </div>
      </div>

      {canApprove ? (
        <>
          {/* KHU VỰC 1 (ƯU TIÊN HÀNG ĐẦU): Danh sách thành viên được đề xuất & chờ duyệt */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  {
                    id: 'all' as ReviewQueueFilter,
                    label: `Tất cả đề xuất (${counts.totalNominated})`,
                  },
                  {
                    id: 'pending' as ReviewQueueFilter,
                    label: `Chờ duyệt (${counts.pending})`,
                  },
                  {
                    id: 'approved' as ReviewQueueFilter,
                    label: `Đã duyệt (${counts.approved})`,
                  },
                  ...(counts.rejected > 0
                    ? [
                        {
                          id: 'rejected' as ReviewQueueFilter,
                          label: `Chưa duyệt (${counts.rejected})`,
                        },
                      ]
                    : []),
                ].map((tab) => {
                  const active = reviewFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setReviewFilter(tab.id)}
                      className={`tap-compact h-8 px-3 rounded-xl border text-xs font-bold tabular-nums transition-colors ${
                        active
                          ? 'bg-[#237A56] border-[#237A56] text-white'
                          : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {visibleQueue.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-5 text-center space-y-2.5">
                <p className="text-sm font-semibold text-slate-700">
                  {counts.totalNominated === 0
                    ? `Tuần ${selectedWeek} chưa có nhóm nào gửi đề xuất vinh danh.`
                    : 'Không có học viên nào thuộc trạng thái đang lọc.'}
                </p>
                {counts.totalNominated === 0 && !showManualPicker && (
                  <button
                    type="button"
                    onClick={() => setShowManualPicker(true)}
                    className="tap-compact inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 font-bold text-xs transition-colors"
                  >
                    <UserPlus className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>Tự chọn 1 học viên xứng đáng từ danh sách lớp</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                {visibleQueue.map((member) => (
                  <HonorReviewRow
                    key={member.id}
                    member={member}
                    groupLabel={getGroupDisplayName(member.group, groupNames)}
                    snapshot={snapshotByMember.get(member.id) ?? emptySnapshot}
                    honor={honorByMember.get(member.id)}
                    canApprove={true}
                    canNominate={true}
                    onCommitAction={(m, status, reason) =>
                      void handleCommitAction(m, status, reason)
                    }
                  />
                ))}
              </div>
            )}
          </div>

          {/* KHU VỰC 2 (THU GỌN MẶC ĐỊNH — CHỐNG BẤM NHẦM): Chọn thêm ngoài danh sách đề xuất */}
          <div className="pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowManualPicker((prev) => !prev)}
              className="tap-compact w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 transition-colors"
            >
              <span className="inline-flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-emerald-700" strokeWidth={1.75} />
                <span>
                  Chọn thêm học viên ngoài danh sách đề xuất (chỉ dùng khi chưa có ai đề xuất hoặc cần bổ sung)
                </span>
              </span>
              {showManualPicker ? (
                <ChevronUp className="w-4 h-4 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 shrink-0" />
              )}
            </button>

            {showManualPicker && (
              <div className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <select
                    aria-label="Lọc nhóm chọn thêm"
                    value={manualGroupFilter}
                    onChange={(e) =>
                      setManualGroupFilter(e.target.value as 'ALL' | GroupId)
                    }
                    className="h-9 px-3 rounded-xl bg-surface border border-slate-200 text-xs font-bold text-slate-800"
                  >
                    <option value="ALL">
                      Tất cả {activeGroupIds.length} nhóm
                    </option>
                    {activeGroupIds.map((g) => (
                      <option key={g} value={g}>
                        {getGroupDisplayName(g, groupNames)}
                      </option>
                    ))}
                  </select>

                  <div className="relative sm:w-64">
                    <Search
                      className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                      strokeWidth={1.75}
                    />
                    <input
                      type="text"
                      value={manualSearch}
                      onChange={(e) => setManualSearch(e.target.value)}
                      placeholder="Tìm tên học viên để đề xuất / duyệt..."
                      className="w-full h-9 pl-8 pr-7 rounded-xl bg-surface border border-slate-200 text-xs text-slate-900"
                    />
                    {manualSearch && (
                      <button
                        type="button"
                        onClick={() => setManualSearch('')}
                        aria-label="Xóa tìm kiếm"
                        className="tap-compact absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </button>
                    )}
                  </div>
                </div>

                {unnominatedMembers.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-3">
                    Không còn học viên nào chưa đề xuất trong phạm vi đang lọc.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                    {unnominatedMembers.map((member) => (
                      <HonorReviewRow
                        key={member.id}
                        member={member}
                        groupLabel={getGroupDisplayName(
                          member.group,
                          groupNames
                        )}
                        snapshot={
                          snapshotByMember.get(member.id) ?? emptySnapshot
                        }
                        honor={honorByMember.get(member.id)}
                        canApprove={true}
                        canNominate={true}
                        requireConfirmApprove={true}
                        onCommitAction={(m, status, reason) =>
                          void handleCommitAction(m, status, reason)
                        }
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      ) : (
        /* Giao diện cho Trưởng nhóm (nhom1 - nhom4): ưu tiên người đã đề xuất lên đầu nhóm */
        <div className="space-y-2.5">
          {groupOfficerSortedMembers.length === 0 ? (
            <div className="rounded-xl bg-slate-50 border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500">
              Chưa có thành viên hoạt động trong tuần này.
            </div>
          ) : (
            groupOfficerSortedMembers.map((member) => (
              <HonorReviewRow
                key={member.id}
                member={member}
                groupLabel={getGroupDisplayName(member.group, groupNames)}
                snapshot={snapshotByMember.get(member.id) ?? emptySnapshot}
                honor={honorByMember.get(member.id)}
                canApprove={false}
                canNominate={canNominateLearningMember(
                  authLevel,
                  lockedGroup,
                  member.group
                )}
                onCommitAction={(m, status, reason) =>
                  void handleCommitAction(m, status, reason)
                }
              />
            ))
          )}
        </div>
      )}
    </section>
  );
};
