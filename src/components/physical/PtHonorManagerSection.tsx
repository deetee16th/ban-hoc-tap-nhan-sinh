import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Bike,
  Check,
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
  getGroupDisplayName,
  getGroupIds,
  getGroupVisualMeta,
  GroupId,
  Member,
  PtNominationStatus,
  PtRecordPatch,
  PtWeek,
  PtWeeklyRecord,
} from '../../types';
import { formatShortDateVN } from '../../utils/analytics';
import { canEditPtRow, canManagePt } from '../../utils/auth';
import {
  computePtKmBreakdown,
  createEmptyPtDailyLogs,
  formatKm,
} from '../../utils/ptAnalytics';
import { copyTextToClipboard } from '../../utils/zaloReport';
import { MemberFunAvatar } from '../common/MemberFunAvatar';
import { getPtStatusPillClass } from './PtStyleHelpers';

interface PtHonorManagerSectionProps {
  ptWeeks: PtWeek[];
  selectedWeekId: string;
  onSelectWeek: (weekId: string) => void;
  members: Member[];
  ptRecords: PtWeeklyRecord[];
  groupNames: Record<GroupId, string>;
  cohortName: string;
  authLevel: AuthLevel;
  lockedGroup: GroupId | null;
  onSaveRecord: (record: PtWeeklyRecord) => Promise<void>;
  onPatchRecord?: (patch: PtRecordPatch) => Promise<void>;
  onSelectMember: (member: Member) => void;
  onNotify: (text: string, tone?: 'success' | 'info') => void;
}

type ReviewQueueFilter = 'all' | 'pending' | 'approved' | 'rejected';

const STATUS_PRIORITY: Record<PtNominationStatus, number> = {
  pending: 0,
  approved: 1,
  rejected: 2,
  none: 3,
};

interface PtHonorRowProps {
  member: Member;
  groupLabel: string;
  record: PtWeeklyRecord;
  runKm: number;
  bikeKm: number;
  canApprove: boolean;
  canNominate: boolean;
  requireConfirmApprove?: boolean;
  onSelectMember: (member: Member) => void;
  onCommitAction: (
    member: Member,
    record: PtWeeklyRecord,
    status: PtNominationStatus,
    note: string
  ) => void;
}

const PtHonorReviewRow: React.FC<PtHonorRowProps> = React.memo(
  ({
    member,
    groupLabel,
    record,
    runKm,
    bikeKm,
    canApprove,
    canNominate,
    requireConfirmApprove = false,
    onSelectMember,
    onCommitAction,
  }) => {
    const status = record.nominationStatus;
    const [noteDraft, setNoteDraft] = useState(record.note);
    const [focused, setFocused] = useState(false);
    const [confirmingDirectApprove, setConfirmingDirectApprove] =
      useState(false);

    useEffect(() => {
      if (!focused) {
        setNoteDraft(record.note);
      }
    }, [record.note, focused]);

    useEffect(() => {
      setConfirmingDirectApprove(false);
    }, [status]);

    const meta = getGroupVisualMeta(member.group);
    const canEditNote =
      canApprove || (canNominate && (status === 'none' || status === 'pending'));

    const handleBlurNote = () => {
      setFocused(false);
      if (noteDraft.trim() !== record.note.trim()) {
        onCommitAction(member, record, status, noteDraft.trim());
      }
    };

    return (
      <div
        className={`rounded-xl border p-3.5 transition-colors ${
          status === 'pending'
            ? 'bg-teal-50/55 border-teal-300'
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
                    ? 'ring-2 ring-teal-500'
                    : 'ring-2 ring-slate-200'
              }
            />
            <div className="min-w-0">
              <button
                type="button"
                onClick={() => onSelectMember(member)}
                title="Bấm xem hành trình các tuần"
                className="font-extrabold text-sm text-slate-900 hover:text-teal-700 hover:underline truncate block text-left"
              >
                <span className="text-slate-400 font-semibold mr-1 tabular-nums">
                  #{member.stt}
                </span>
                {member.fullName}
              </button>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${meta.badgeBg} ${meta.badgeText} ${meta.badgeBorder}`}
                >
                  {groupLabel}
                </span>
                {status === 'pending' && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#177B82] text-white">
                    Chờ BTC duyệt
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

          {/* 2. Weekly PT Performance */}
          <div className="lg:col-span-3 flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
            <span className="font-extrabold text-teal-700">
              Chạy {formatKm(runKm)} km
            </span>
            {bikeKm > 0 && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200 font-bold text-[11px]">
                <Bike className="w-3 h-3" strokeWidth={1.75} />
                <span>+{formatKm(bikeKm)} km</span>
              </span>
            )}
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${getPtStatusPillClass(
                record.status
              )}`}
            >
              {record.status}
            </span>
            {member.finalGoal && (
              <span className="text-[11px] font-semibold text-slate-500">
                • MT {member.finalGoal}
              </span>
            )}
          </div>

          {/* 3. Note / Reason */}
          <div className="lg:col-span-3 min-w-0">
            {canEditNote ? (
              <input
                type="text"
                value={noteDraft}
                onFocus={() => setFocused(true)}
                onBlur={handleBlurNote}
                onChange={(e) => setNoteDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
                placeholder="Ghi chú / lý do vinh danh tuần..."
                aria-label={`Ghi chú vinh danh ${member.fullName}`}
                className="w-full h-9 px-3 rounded-xl bg-surface border border-slate-200 focus:border-[#177B82] text-xs text-slate-900 placeholder:text-slate-400"
              />
            ) : (
              <p className="text-xs text-slate-700 whitespace-normal break-words">
                {record.note || <span className="text-slate-400">—</span>}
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
                          record,
                          'approved',
                          noteDraft.trim()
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
                          record,
                          'pending',
                          noteDraft.trim()
                        )
                      }
                      className="tap-compact h-8 px-2.5 rounded-lg bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 font-bold text-xs inline-flex items-center gap-1"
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
                          record,
                          'approved',
                          noteDraft.trim()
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
                          record,
                          'pending',
                          noteDraft.trim()
                        )
                      }
                      title="Hoàn tác về Chờ duyệt (giữ nguyên đề xuất của nhóm)"
                      className="tap-compact h-8 px-2.5 rounded-lg bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 font-bold text-xs"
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
                          record,
                          'rejected',
                          noteDraft.trim()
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
                      onClick={() =>
                        onCommitAction(member, record, 'none', noteDraft.trim())
                      }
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
                    onCommitAction(member, record, 'pending', noteDraft.trim())
                  }
                  className="tap-compact h-9 px-3.5 rounded-xl bg-[#177B82] hover:bg-[#126268] text-white font-bold text-xs inline-flex items-center gap-1.5"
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
                  onClick={() =>
                    onCommitAction(member, record, 'none', noteDraft.trim())
                  }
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

export const PtHonorManagerSection: React.FC<PtHonorManagerSectionProps> = ({
  ptWeeks,
  selectedWeekId,
  onSelectWeek,
  members,
  ptRecords,
  groupNames,
  cohortName,
  authLevel,
  lockedGroup,
  onSaveRecord,
  onPatchRecord,
  onSelectMember,
  onNotify,
}) => {
  const canApprove = canManagePt(authLevel);
  const [reviewFilter, setReviewFilter] = useState<ReviewQueueFilter>('all');
  const [showManualPicker, setShowManualPicker] = useState(false);
  const [manualGroupFilter, setManualGroupFilter] = useState<'ALL' | GroupId>(
    lockedGroup ?? 'ALL'
  );
  const [manualSearch, setManualSearch] = useState('');

  useEffect(() => {
    setManualGroupFilter(lockedGroup ?? 'ALL');
  }, [lockedGroup]);

  const orderedWeeks = useMemo(
    () => [...ptWeeks].sort((a, b) => a.weekNumber - b.weekNumber),
    [ptWeeks]
  );

  const currentWeek = useMemo(
    () =>
      orderedWeeks.find((w) => w.id === selectedWeekId) ??
      orderedWeeks[orderedWeeks.length - 1],
    [orderedWeeks, selectedWeekId]
  );

  const memberById = useMemo(
    () => new Map<string, Member>(members.map((m) => [m.id, m])),
    [members]
  );

  // Danh sách dòng trong tuần đang chọn (ưu tiên từ ptRecords, bổ sung active member nếu chưa có record)
  const weekRows = useMemo(() => {
    if (!currentWeek) return [];
    const recByMember = new Map<string, PtWeeklyRecord>();
    for (const r of ptRecords) {
      if (r.weekId === currentWeek.id) {
        recByMember.set(r.memberId, r);
      }
    }

    const result: Array<{
      member: Member;
      record: PtWeeklyRecord;
      runKm: number;
      bikeKm: number;
    }> = [];

    const seen = new Set<string>();
    for (const rec of recByMember.values()) {
      const m = memberById.get(rec.memberId);
      if (!m) continue;
      if (lockedGroup && m.group !== lockedGroup) continue;
      seen.add(m.id);
      const km = computePtKmBreakdown(rec.dailyLogs);
      result.push({ member: m, record: rec, runKm: km.runKm, bikeKm: km.bikeKm });
    }

    for (const m of members) {
      if (seen.has(m.id) || m.isActive === false) continue;
      if (lockedGroup && m.group !== lockedGroup) continue;
      result.push({
        member: m,
        record: {
          id: `pt-rec-${currentWeek.id}-${m.id}`,
          weekId: currentWeek.id,
          memberId: m.id,
          dailyLogs: createEmptyPtDailyLogs(),
          totalKm: 0,
          status: 'Chưa đạt',
          note: '',
          isNominated: false,
          nominationStatus: 'none',
          updatedAt: new Date().toISOString(),
        },
        runKm: 0,
        bikeKm: 0,
      });
    }

    return result.sort((a, b) => a.member.stt - b.member.stt);
  }, [currentWeek, ptRecords, memberById, members, lockedGroup]);

  // Hàng đợi ưu tiên: Pending lên hàng đầu -> Approved -> Rejected
  const nominatedQueue = useMemo(() => {
    return weekRows
      .filter((row) => row.record.nominationStatus !== 'none')
      .sort((a, b) => {
        const diff =
          STATUS_PRIORITY[a.record.nominationStatus] -
          STATUS_PRIORITY[b.record.nominationStatus];
        if (diff !== 0) return diff;
        return b.runKm - a.runKm || a.member.stt - b.member.stt;
      });
  }, [weekRows]);

  const unnominatedRows = useMemo(() => {
    const q = manualSearch.trim().toLowerCase();
    return weekRows.filter((row) => {
      if (row.record.nominationStatus !== 'none') return false;
      if (
        !lockedGroup &&
        manualGroupFilter !== 'ALL' &&
        row.member.group !== manualGroupFilter
      ) {
        return false;
      }
      if (q && !row.member.fullName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [weekRows, lockedGroup, manualGroupFilter, manualSearch]);

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const row of nominatedQueue) {
      if (row.record.nominationStatus === 'pending') pending += 1;
      else if (row.record.nominationStatus === 'approved') approved += 1;
      else if (row.record.nominationStatus === 'rejected') rejected += 1;
    }
    return {
      totalNominated: nominatedQueue.length,
      pending,
      approved,
      rejected,
    };
  }, [nominatedQueue]);

  const visibleQueue = useMemo(() => {
    if (reviewFilter === 'all') return nominatedQueue;
    return nominatedQueue.filter(
      (row) => row.record.nominationStatus === reviewFilter
    );
  }, [nominatedQueue, reviewFilter]);

  const groupOfficerSortedRows = useMemo(() => {
    return [...weekRows].sort((a, b) => {
      const diff =
        STATUS_PRIORITY[a.record.nominationStatus] -
        STATUS_PRIORITY[b.record.nominationStatus];
      if (diff !== 0) return diff;
      return a.member.stt - b.member.stt;
    });
  }, [weekRows]);

  const handleCommitAction = async (
    member: Member,
    record: PtWeeklyRecord,
    nominationStatus: PtNominationStatus,
    note: string
  ) => {
    try {
      if (onPatchRecord) {
        const patch: PtRecordPatch = {
          weekId: record.weekId,
          memberId: record.memberId,
          recordId: record.id,
        };
        if (note !== record.note.trim()) {
          patch.note = note;
        }
        if (nominationStatus !== record.nominationStatus) {
          patch.nominationStatus = nominationStatus;
        }
        await onPatchRecord(patch);
      } else {
        await onSaveRecord({
          ...record,
          note,
          nominationStatus,
          isNominated: nominationStatus !== 'none',
        });
      }
      if (nominationStatus === 'approved') {
        onNotify(`Đã duyệt vinh danh Thể Chất: ${member.fullName}`);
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
          : 'Không thể cập nhật trạng thái vinh danh Thể Chất.',
        'info'
      );
    }
  };

  const handleCopyHonorZalo = async () => {
    const approvedRows = nominatedQueue.filter(
      (r) => r.record.nominationStatus === 'approved'
    );
    if (approvedRows.length === 0) {
      onNotify('Chưa có học viên nào được duyệt vinh danh để sao chép.', 'info');
      return;
    }

    const safeCohort = cohortName.trim() || 'Nhân Sinh';
    const weekTitle = currentWeek?.title ?? 'Tuần hiện tại';
    const lines = [
      `VINH DANH THỂ CHẤT — ${safeCohort.toUpperCase()} (${weekTitle.toUpperCase()})`,
      '',
      ...approvedRows.map((row, idx) => {
        const gLabel = getGroupDisplayName(row.member.group, groupNames);
        const kmText = `${formatKm(row.runKm)} km chạy${
          row.bikeKm > 0 ? ` + ${formatKm(row.bikeKm)} km đạp` : ''
        }`;
        const notePart = row.record.note.trim()
          ? ` — ${row.record.note.trim()}`
          : '';
        return `${idx + 1}. ${row.member.fullName} (${gLabel} • ${kmText})${notePart}`;
      }),
    ];

    const ok = await copyTextToClipboard(lines.join('\n'));
    if (ok) {
      onNotify('Đã sao chép danh sách Vinh danh Thể Chất gửi Zalo!');
    } else {
      onNotify('Trình duyệt không hỗ trợ sao chép tự động.', 'info');
    }
  };

  const activeGroupIds = useMemo(
    () =>
      getGroupIds(
        groupNames,
        members.map((m) => m.group)
      ),
    [groupNames, members]
  );

  useEffect(() => {
    if (
      manualGroupFilter !== 'ALL' &&
      !activeGroupIds.includes(manualGroupFilter)
    ) {
      setManualGroupFilter('ALL');
    }
  }, [activeGroupIds, manualGroupFilter]);

  if (!currentWeek) {
    return null;
  }

  return (
    <section className="bg-surface rounded-2xl border border-slate-200 shadow-soft p-4 sm:p-5 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3.5 border-b border-slate-200">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
            <Crown className="w-5 h-5" strokeWidth={1.75} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
                {lockedGroup
                  ? `Đề Xuất Vinh Danh Thể Chất — ${getGroupDisplayName(
                      lockedGroup,
                      groupNames
                    )}`
                  : 'Duyệt Đề Xuất Vinh Danh Thể Chất'}
              </h2>
              {counts.pending > 0 && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-[#177B82] text-white tabular-nums">
                  {counts.pending} chờ duyệt
                </span>
              )}
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300 tabular-nums">
                {counts.approved} đã duyệt
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              {lockedGroup
                ? 'Thành viên đã đề xuất được ghim lên đầu. Bấm "Đề xuất vinh danh" cho gương mặt rèn luyện tiêu biểu của nhóm.'
                : 'Ưu tiên đưa các thành viên được nhóm đề xuất lên hàng đầu để duyệt chính xác, tránh bấm nhầm.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="Chọn tuần thể chất duyệt vinh danh"
            value={currentWeek.id}
            onChange={(e) => onSelectWeek(e.target.value)}
            className="h-10 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-bold text-slate-900 tabular-nums"
          >
            {orderedWeeks.map((w) => (
              <option key={w.id} value={w.id}>
                {w.title} ({formatShortDateVN(w.startDate)} –{' '}
                {formatShortDateVN(w.endDate)})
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
          {/* KHU VỰC 1 (ƯU TIÊN HÀNG ĐẦU): Danh sách đề xuất & chờ duyệt */}
          <div className="space-y-3">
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
                        ? 'bg-[#177B82] border-[#177B82] text-white'
                        : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {visibleQueue.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-5 text-center space-y-2.5">
                <p className="text-sm font-semibold text-slate-700">
                  {counts.totalNominated === 0
                    ? `${currentWeek.title} chưa có nhóm nào gửi đề xuất vinh danh Thể Chất.`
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
                {visibleQueue.map((row) => (
                  <PtHonorReviewRow
                    key={row.member.id}
                    member={row.member}
                    groupLabel={getGroupDisplayName(
                      row.member.group,
                      groupNames
                    )}
                    record={row.record}
                    runKm={row.runKm}
                    bikeKm={row.bikeKm}
                    canApprove={true}
                    canNominate={true}
                    onSelectMember={onSelectMember}
                    onCommitAction={(m, rec, st, note) =>
                      void handleCommitAction(m, rec, st, note)
                    }
                  />
                ))}
              </div>
            )}
          </div>

          {/* KHU VỰC 2 (THU GỌN MẶC ĐỊNH — CHỐNG BẤM NHẦM) */}
          <div className="pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowManualPicker((prev) => !prev)}
              className="tap-compact w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 transition-colors"
            >
              <span className="inline-flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-teal-700" strokeWidth={1.75} />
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

                {unnominatedRows.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-3">
                    Không còn học viên nào chưa đề xuất trong phạm vi đang lọc.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                    {unnominatedRows.map((row) => (
                      <PtHonorReviewRow
                        key={row.member.id}
                        member={row.member}
                        groupLabel={getGroupDisplayName(
                          row.member.group,
                          groupNames
                        )}
                        record={row.record}
                        runKm={row.runKm}
                        bikeKm={row.bikeKm}
                        canApprove={true}
                        canNominate={true}
                        requireConfirmApprove={true}
                        onSelectMember={onSelectMember}
                        onCommitAction={(m, rec, st, note) =>
                          void handleCommitAction(m, rec, st, note)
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
        <div className="space-y-2.5">
          {groupOfficerSortedRows.length === 0 ? (
            <div className="rounded-xl bg-slate-50 border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500">
              Chưa có thành viên hoạt động trong tuần này.
            </div>
          ) : (
            groupOfficerSortedRows.map((row) => (
              <PtHonorReviewRow
                key={row.member.id}
                member={row.member}
                groupLabel={getGroupDisplayName(row.member.group, groupNames)}
                record={row.record}
                runKm={row.runKm}
                bikeKm={row.bikeKm}
                canApprove={false}
                canNominate={canEditPtRow(
                  authLevel,
                  lockedGroup,
                  row.member.group
                )}
                onSelectMember={onSelectMember}
                onCommitAction={(m, rec, st, note) =>
                  void handleCommitAction(m, rec, st, note)
                }
              />
            ))
          )}
        </div>
      )}
    </section>
  );
};
