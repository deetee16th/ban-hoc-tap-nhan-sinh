import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BarChart2,
  Bike,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Edit3,
  FileSpreadsheet,
  Filter,
  Footprints,
  KeyRound,
  Loader2,
  Plus,
  Presentation,
  RefreshCw,
  Search,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {
  AuthLevel,
  getGroupDisplayName,
  getGroupIds,
  GroupId,
  Member,
  PT_STATUS_OPTIONS,
  PtDayEntry,
  PtDayKey,
  PtEvaluationStatus,
  PtNominationStatus,
  PtRecordPatch,
  PtSportType,
  PtWeek,
  PtWeeklyRecord,
} from '../../types';
import { formatShortDateVN } from '../../utils/analytics';
import {
  canEditPtRow,
  canManagePt,
  canSeeGameshowButton,
} from '../../utils/auth';
import {
  computePtKmBreakdown,
  computePtWeekDashboard,
  formatKm,
  formatUpdatedTimestampVN,
  getPtWeekDayColumns,
  parseKmInput,
} from '../../utils/ptAnalytics';
import { exportPtWeekToExcel } from '../../utils/ptExcelExport';
import {
  PrevWeekHonorBanner,
  PrevWeekHonorEntry,
} from '../common/PrevWeekHonorBanner';
import { PtDayKmCell } from './PtDayKmCell';
import {
  getPtGroupAccentBg,
  getPtGroupLeftBorder,
  getPtGroupPill,
  getPtStatusPillClass,
} from './PtStyleHelpers';

interface PtTrackerViewProps {
  ptWeeks: PtWeek[];
  selectedWeekId: string;
  onSelectWeek: (weekId: string) => void;
  members: Member[];
  ptRecords: PtWeeklyRecord[];
  authLevel: AuthLevel;
  lockedGroup: GroupId | null;
  cohortName: string;
  groupNames: Record<GroupId, string>;
  showPhysicalPrevHonors: boolean;
  onTogglePhysicalPrevHonors: () => void;
  onOpenHonorManagement?: () => void;
  onSelectMember: (member: Member) => void;
  onOpenCreateWeek: () => void;
  onOpenEditWeek: (week: PtWeek) => void;
  onSyncMembers: (weekId: string) => Promise<void>;
  onClickGameshow: () => void;
  onOpenPresentation: () => void;
  onOpenLogin: () => void;
  onSaveRecord: (record: PtWeeklyRecord) => Promise<void>;
  onPatchRecord: (patch: PtRecordPatch) => Promise<void>;
  onNotify: (text: string, tone?: 'success' | 'info') => void;
}

type MobileEntryMode = 'member' | 'quick_day';

function getTodayLocalIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getCurrentTimeHHmm(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

const NoteInputCell: React.FC<{
  value: string;
  canEdit: boolean;
  onCommit: (nextNote: string) => void;
}> = React.memo(({ value, canEdit, onCommit }) => {
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);
  const timerRef = useRef<number | null>(null);
  const lastCommittedRef = useRef(value);

  useEffect(() => {
    lastCommittedRef.current = value;
    if (!focused) {
      setDraft(value);
    }
  }, [value, focused]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  if (!canEdit) {
    return (
      <div className="text-xs text-slate-700 whitespace-normal break-words leading-snug">
        {value || <span className="text-slate-400">—</span>}
      </div>
    );
  }

  const flush = (val: string) => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (val !== lastCommittedRef.current) {
      lastCommittedRef.current = val;
      onCommit(val);
    }
  };

  return (
    <input
      type="text"
      value={draft}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        flush(draft);
      }}
      onChange={(e) => {
        const val = e.target.value;
        setDraft(val);
        if (timerRef.current) window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => flush(val), 600);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
      placeholder="Thêm ghi chú..."
      aria-label="Ghi chú tuần"
      className="w-full min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-50 focus:bg-surface border border-slate-200 focus:border-[#177B82] text-xs text-slate-900 placeholder:text-slate-400"
    />
  );
});

const QuickDayRowInput: React.FC<{
  entry: PtDayEntry;
  canEdit: boolean;
  onCommit: (nextEntry: PtDayEntry) => void;
}> = React.memo(({ entry, canEdit, onCommit }) => {
  const [draft, setDraft] = useState(() =>
    entry.km > 0 ? formatKm(entry.km) : ''
  );
  const [focused, setFocused] = useState(false);
  const timerRef = useRef<number | null>(null);
  const lastRef = useRef<PtDayEntry>(entry);

  useEffect(() => {
    lastRef.current = entry;
    if (!focused) {
      setDraft(entry.km > 0 ? formatKm(entry.km) : '');
    }
  }, [entry, focused]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const isBike = entry.sport === 'bike';

  if (!canEdit) {
    return (
      <div
        className={`h-9 px-3 rounded-xl border inline-flex items-center gap-1.5 text-xs font-bold tabular-nums shrink-0 ${
          isBike && entry.km > 0
            ? 'bg-sky-50 text-sky-900 border-sky-300'
            : entry.km > 0
              ? 'bg-teal-50 text-teal-800 border-teal-200'
              : 'bg-slate-50 text-slate-400 border-slate-200'
        }`}
      >
        {isBike && entry.km > 0 && (
          <Bike className="w-3.5 h-3.5 text-sky-600" strokeWidth={1.75} />
        )}
        <span>{entry.km > 0 ? `${formatKm(entry.km)} km` : '0 km'}</span>
      </div>
    );
  }

  const flush = (val: string, sport: PtSportType) => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const km = parseKmInput(val);
    const effectiveSport: PtSportType =
      val.trim() === '' || km === 0 ? 'run' : sport;
    if (km !== lastRef.current.km || effectiveSport !== lastRef.current.sport) {
      const next = { km, sport: effectiveSport };
      lastRef.current = next;
      onCommit(next);
    }
  };

  const toggleSport = () => {
    const nextSport: PtSportType = entry.sport === 'bike' ? 'run' : 'bike';
    const km = parseKmInput(draft);
    const next = { km, sport: nextSport };
    lastRef.current = next;
    onCommit(next);
  };

  return (
    <div className="flex items-center gap-1.5 shrink-0">
      <input
        type="text"
        inputMode="decimal"
        value={draft}
        onFocus={(e) => {
          setFocused(true);
          e.currentTarget.select();
        }}
        onBlur={() => {
          setFocused(false);
          const parsed = parseKmInput(draft);
          setDraft(parsed > 0 ? formatKm(parsed) : '');
          flush(draft, entry.sport);
        }}
        onChange={(e) => {
          const val = e.target.value;
          if (!/^[0-9.,]*$/.test(val)) return;
          setDraft(val);
          if (timerRef.current) window.clearTimeout(timerRef.current);
          timerRef.current = window.setTimeout(
            () => flush(val, entry.sport),
            600
          );
        }}
        placeholder="0"
        aria-label="Nhập số km trong ngày"
        className={`w-16 h-10 px-2 rounded-xl border text-center text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#177B82] ${
          isBike
            ? 'bg-sky-50 border-sky-300 text-sky-900'
            : 'bg-slate-50 border-slate-200 text-slate-900'
        }`}
      />
      <button
        type="button"
        onClick={toggleSport}
        aria-label={isBike ? 'Đang chọn Đạp xe' : 'Đang chọn Chạy/Đi bộ'}
        className={`tap-compact h-10 px-2.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1 transition-colors ${
          isBike
            ? 'bg-[#2A72A3] border-[#2A72A3] text-white'
            : 'bg-teal-50 border-teal-200 text-teal-800'
        }`}
      >
        {isBike ? (
          <>
            <Bike className="w-4 h-4" strokeWidth={1.75} />
            <span>Đạp</span>
          </>
        ) : (
          <>
            <Footprints className="w-4 h-4" strokeWidth={1.75} />
            <span>Chạy</span>
          </>
        )}
      </button>
    </div>
  );
});

export const PtTrackerView: React.FC<PtTrackerViewProps> = ({
  ptWeeks,
  selectedWeekId,
  onSelectWeek,
  members,
  ptRecords,
  authLevel,
  lockedGroup,
  cohortName,
  groupNames,
  showPhysicalPrevHonors,
  onTogglePhysicalPrevHonors,
  onOpenHonorManagement,
  onSelectMember,
  onOpenCreateWeek,
  onOpenEditWeek,
  onSyncMembers,
  onClickGameshow,
  onOpenPresentation,
  onOpenLogin,
  onPatchRecord,
  onNotify,
}) => {
  const isCommittee = canManagePt(authLevel);
  const showGameshow = canSeeGameshowButton(authLevel);
  const canEditAnyGroup =
    isCommittee || authLevel === 'group' || authLevel === 'group_officer';

  const [groupFilter, setGroupFilter] = useState<'ALL' | GroupId>(
    () => lockedGroup ?? 'ALL'
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [onlyNominated, setOnlyNominated] = useState(false);
  const [mobileMode, setMobileMode] = useState<MobileEntryMode>('member');
  const [quickDayKey, setQuickDayKey] = useState<PtDayKey>('d1');
  const [mobileActionsOpen, setMobileActionsOpen] = useState(false);
  const [syncingMembers, setSyncingMembers] = useState(false);
  const [saveState, setSaveState] = useState<{
    status: 'idle' | 'saving' | 'saved';
    timeLabel: string;
  }>({ status: 'idle', timeLabel: '' });

  const actionsMenuRef = useRef<HTMLDivElement | null>(null);
  const todayIso = useMemo(() => getTodayLocalIso(), []);

  // Tự động lọc theo nhóm khi đăng nhập bằng tài khoản Nhóm 1 - Nhóm 4
  useEffect(() => {
    if (lockedGroup) {
      setGroupFilter(lockedGroup);
    } else {
      setGroupFilter('ALL');
    }
  }, [lockedGroup]);

  useEffect(() => {
    if (!mobileActionsOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        actionsMenuRef.current &&
        !actionsMenuRef.current.contains(event.target as Node)
      ) {
        setMobileActionsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [mobileActionsOpen]);

  const orderedWeeks = useMemo(
    () => [...ptWeeks].sort((a, b) => a.weekNumber - b.weekNumber),
    [ptWeeks]
  );

  const weekIndex = orderedWeeks.findIndex((w) => w.id === selectedWeekId);
  const currentWeek =
    (weekIndex >= 0
      ? orderedWeeks[weekIndex]
      : orderedWeeks[orderedWeeks.length - 1]) ?? undefined;
  const prevWeek = weekIndex > 0 ? orderedWeeks[weekIndex - 1] : undefined;

  const prevWeekHonorEntries = useMemo<PrevWeekHonorEntry[]>(() => {
    if (!prevWeek) return [];
    const memberById = new Map<string, Member>(members.map((m) => [m.id, m]));
    const list: PrevWeekHonorEntry[] = [];
    for (const rec of ptRecords) {
      if (rec.weekId !== prevWeek.id || rec.nominationStatus !== 'approved') {
        continue;
      }
      const member = memberById.get(rec.memberId);
      if (!member) continue;
      const km = computePtKmBreakdown(rec.dailyLogs);
      const kmText = `Chạy ${formatKm(km.runKm)} km${
        km.bikeKm > 0 ? ` • Đạp ${formatKm(km.bikeKm)} km` : ''
      }`;
      list.push({
        member,
        groupLabel: getGroupDisplayName(member.group, groupNames),
        subtitle: rec.note.trim() ? `${kmText} — ${rec.note.trim()}` : kmText,
      });
    }
    return list.sort((a, b) => a.member.stt - b.member.stt);
  }, [prevWeek, ptRecords, members, groupNames]);

  const activeGroupIds = useMemo(
    () =>
      getGroupIds(
        groupNames,
        members.map((m) => m.group)
      ),
    [groupNames, members]
  );

  useEffect(() => {
    if (groupFilter !== 'ALL' && !activeGroupIds.includes(groupFilter)) {
      setGroupFilter('ALL');
    }
  }, [activeGroupIds, groupFilter]);

  const summary = useMemo(
    () =>
      computePtWeekDashboard(
        currentWeek,
        prevWeek,
        members,
        ptRecords,
        activeGroupIds
      ),
    [currentWeek, prevWeek, members, ptRecords, activeGroupIds]
  );

  const dayColumns = useMemo(
    () => (currentWeek ? getPtWeekDayColumns(currentWeek.startDate) : []),
    [currentWeek]
  );

  // Tự động chọn đúng ngày hôm nay cho chế độ "Nhập nhanh 1 ngày" nếu rơi vào tuần đang xem
  useEffect(() => {
    if (dayColumns.length === 0) return;
    const matchedToday = dayColumns.find((c) => c.date === todayIso);
    setQuickDayKey(matchedToday ? matchedToday.key : 'd1');
  }, [currentWeek?.id, dayColumns, todayIso]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return summary.rows.filter((row) => {
      if (groupFilter !== 'ALL' && row.member.group !== groupFilter) {
        return false;
      }
      if (onlyNominated && row.record.nominationStatus === 'none') {
        return false;
      }
      if (q && !row.member.fullName.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [summary.rows, groupFilter, onlyNominated, searchTerm]);

  const visibleGroups = useMemo(
    () => (groupFilter === 'ALL' ? activeGroupIds : [groupFilter]),
    [groupFilter, activeGroupIds]
  );

  // Điều hướng bàn phím kiểu Excel (Enter / Mũi tên lên / xuống chuyển dòng cùng ngày)
  const editableRowOrder = useMemo(() => {
    const list: string[] = [];
    for (const gId of visibleGroups) {
      for (const row of filteredRows) {
        if (
          row.member.group === gId &&
          canEditPtRow(authLevel, lockedGroup, row.member.group)
        ) {
          list.push(row.record.id);
        }
      }
    }
    return list;
  }, [visibleGroups, filteredRows, authLevel, lockedGroup]);

  const handleNavigateRow = useCallback(
    (currentRecordId: string, deltaRow: number, dayKey: PtDayKey) => {
      const idx = editableRowOrder.indexOf(currentRecordId);
      if (idx < 0) return;
      const targetId = editableRowOrder[idx + deltaRow];
      if (!targetId) return;
      const el = document.getElementById(`pt-km-${targetId}-${dayKey}`);
      if (el instanceof HTMLInputElement) {
        el.focus();
        el.select();
      }
    },
    [editableRowOrder]
  );

  const persistPatchQuietly = async (patch: PtRecordPatch, errMsg: string) => {
    setSaveState((prev) => ({ ...prev, status: 'saving' }));
    try {
      await onPatchRecord(patch);
      setSaveState({ status: 'saved', timeLabel: getCurrentTimeHHmm() });
    } catch (err) {
      setSaveState((prev) => ({ ...prev, status: 'idle' }));
      onNotify(err instanceof Error ? err.message : errMsg, 'info');
    }
  };

  const handleUpdateDay = (
    record: PtWeeklyRecord,
    dayKey: PtDayKey,
    nextEntry: PtDayEntry
  ) => {
    void persistPatchQuietly(
      {
        weekId: record.weekId,
        memberId: record.memberId,
        recordId: record.id,
        patchDays: { [dayKey]: nextEntry },
      },
      'Không thể lưu số km.'
    );
  };

  const handleUpdateStatus = (
    record: PtWeeklyRecord,
    status: PtEvaluationStatus
  ) => {
    void persistPatchQuietly(
      {
        weekId: record.weekId,
        memberId: record.memberId,
        recordId: record.id,
        status,
      },
      'Không thể lưu trạng thái.'
    );
  };

  const handleUpdateNote = (record: PtWeeklyRecord, note: string) => {
    void persistPatchQuietly(
      {
        weekId: record.weekId,
        memberId: record.memberId,
        recordId: record.id,
        note,
      },
      'Không thể lưu ghi chú.'
    );
  };

  const handleUpdateNomination = async (
    record: PtWeeklyRecord,
    nominationStatus: PtNominationStatus,
    memberName: string
  ) => {
    setSaveState((prev) => ({ ...prev, status: 'saving' }));
    try {
      await onPatchRecord({
        weekId: record.weekId,
        memberId: record.memberId,
        recordId: record.id,
        nominationStatus,
      });
      setSaveState({ status: 'saved', timeLabel: getCurrentTimeHHmm() });
      const label =
        nominationStatus === 'approved'
          ? `Đã duyệt vinh danh ${memberName}`
          : nominationStatus === 'pending'
            ? `Đã chuyển ${memberName} về chờ duyệt`
            : nominationStatus === 'rejected'
              ? `Đã chuyển ${memberName} sang chưa duyệt`
              : `Đã bỏ đề xuất ${memberName}`;
      onNotify(label);
    } catch (err) {
      setSaveState((prev) => ({ ...prev, status: 'idle' }));
      onNotify(
        err instanceof Error
          ? err.message
          : 'Không thể cập nhật trạng thái vinh danh.',
        'info'
      );
    }
  };

  const handleSyncClick = async () => {
    if (!currentWeek || syncingMembers) return;
    setSyncingMembers(true);
    setMobileActionsOpen(false);
    try {
      await onSyncMembers(currentWeek.id);
    } finally {
      setSyncingMembers(false);
    }
  };

  const handleExportExcel = () => {
    if (!currentWeek) return;
    setMobileActionsOpen(false);
    const count = exportPtWeekToExcel({
      week: currentWeek,
      members,
      allRecords: ptRecords,
      cohortName,
      groupNames,
    });
    onNotify(
      `Đã xuất Excel Thể Chất ${currentWeek.title} (${count} học viên).`
    );
  };

  const renderNominationControl = (
    record: PtWeeklyRecord,
    member: Member,
    isMobileCard = false
  ) => {
    const rowEditable = canEditPtRow(authLevel, lockedGroup, member.group);
    const nomStatus = record.nominationStatus;

    if (isCommittee) {
      if (nomStatus === 'none') {
        return (
          <button
            type="button"
            onClick={() =>
              void handleUpdateNomination(record, 'pending', member.fullName)
            }
            className={`${
              isMobileCard ? 'w-full py-2.5 text-sm' : 'px-2 py-1 text-[11px]'
            } tap-compact inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 hover:border-teal-500 text-slate-700 font-bold transition-colors`}
          >
            <Sparkles className="w-3.5 h-3.5 text-teal-600" strokeWidth={1.75} />
            <span>Đề xuất</span>
          </button>
        );
      }

      return (
        <div
          className={`flex ${isMobileCard ? 'flex-col gap-2' : 'flex-col gap-1'}`}
        >
          {nomStatus === 'approved' ? (
            <span className="inline-flex items-center justify-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border bg-amber-100 text-amber-900 border-amber-300">
              <Award className="w-3 h-3 shrink-0" strokeWidth={1.75} />
              <span>Duyệt vinh danh</span>
            </span>
          ) : nomStatus === 'rejected' ? (
            <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[11px] font-bold border bg-slate-100 text-slate-600 border-slate-300">
              Chưa duyệt
            </span>
          ) : (
            <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[11px] font-bold border bg-teal-50 text-teal-800 border-teal-200">
              Đề xuất chờ duyệt
            </span>
          )}

          <div className="flex flex-wrap items-center justify-center gap-1">
            {nomStatus !== 'approved' && (
              <button
                type="button"
                onClick={() =>
                  void handleUpdateNomination(
                    record,
                    'approved',
                    member.fullName
                  )
                }
                title="Duyệt vinh danh"
                className="tap-compact flex-1 px-1.5 py-0.5 rounded-md bg-[#D97706] hover:bg-[#B45309] text-white font-bold text-[10px]"
              >
                Duyệt
              </button>
            )}
            {(nomStatus === 'approved' || nomStatus === 'rejected') && (
              <button
                type="button"
                onClick={() =>
                  void handleUpdateNomination(
                    record,
                    'pending',
                    member.fullName
                  )
                }
                title="Hoàn tác về Chờ duyệt (giữ nguyên đề xuất của nhóm)"
                className="tap-compact flex-1 px-1.5 py-0.5 rounded-md bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 font-bold text-[10px]"
              >
                Chờ duyệt
              </button>
            )}
            {nomStatus !== 'rejected' && (
              <button
                type="button"
                onClick={() =>
                  void handleUpdateNomination(
                    record,
                    'rejected',
                    member.fullName
                  )
                }
                title="Chưa duyệt"
                className="tap-compact flex-1 px-1.5 py-0.5 rounded-md bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-[10px]"
              >
                Chưa duyệt
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                void handleUpdateNomination(record, 'none', member.fullName)
              }
              title="Bỏ đề xuất"
              className="tap-compact px-1.5 py-0.5 rounded-md border border-slate-200 text-slate-500 hover:text-rose-600 font-bold text-[10px]"
            >
              Bỏ
            </button>
          </div>
        </div>
      );
    }

    if (rowEditable) {
      if (nomStatus === 'approved') {
        return (
          <span className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded-full text-[11px] font-bold border bg-amber-100 text-amber-900 border-amber-300">
            <Award className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
            <span>Duyệt vinh danh</span>
          </span>
        );
      }
      if (nomStatus === 'rejected') {
        return (
          <span className="inline-flex items-center justify-center px-2 py-1 rounded-full text-[11px] font-bold border bg-slate-100 text-slate-600 border-slate-300">
            Chưa duyệt
          </span>
        );
      }

      const isPending = nomStatus === 'pending';
      return (
        <button
          type="button"
          onClick={() =>
            void handleUpdateNomination(
              record,
              isPending ? 'none' : 'pending',
              member.fullName
            )
          }
          className={`${
            isMobileCard
              ? 'w-full py-2.5 text-sm'
              : 'w-full px-2 py-1 text-[11px]'
          } tap-compact inline-flex items-center justify-center gap-1 rounded-lg border font-bold transition-colors ${
            isPending
              ? 'bg-[#177B82] border-[#177B82] text-white'
              : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-teal-500'
          }`}
        >
          {isPending ? (
            <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
          ) : (
            <Sparkles
              className="w-3.5 h-3.5 text-teal-600 shrink-0"
              strokeWidth={1.75}
            />
          )}
          <span>
            {isPending
              ? 'Đã đề xuất'
              : isMobileCard
                ? 'Đề xuất vinh danh'
                : 'Đề xuất'}
          </span>
        </button>
      );
    }

    // Read-only (Public / Other group)
    if (nomStatus === 'approved') {
      return (
        <span className="inline-flex items-center justify-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border bg-amber-100 text-amber-900 border-amber-300">
          <Award className="w-3 h-3 shrink-0" strokeWidth={1.75} />
          <span>Duyệt vinh danh</span>
        </span>
      );
    }
    if (nomStatus === 'pending') {
      return (
        <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[11px] font-semibold border bg-slate-100 text-slate-600 border-slate-200">
          Chờ BTC duyệt
        </span>
      );
    }
    return <span className="text-slate-400 text-xs">—</span>;
  };

  const isViewingNonEditableGroup =
    Boolean(lockedGroup) &&
    groupFilter !== 'ALL' &&
    groupFilter !== lockedGroup;

  const handleReadOnlyCellNudge = useCallback(() => {
    if (authLevel === 'guest') {
      onNotify(
        'Bạn đang ở chế độ Xem công khai. Vui lòng Đăng nhập Cán sự để nhập số KM.',
        'info'
      );
      onOpenLogin();
    } else if (authLevel === 'banhoctap') {
      onNotify(
        'Tài khoản Ban Học Tập chỉ có quyền xem bên Ban Thể Chất.',
        'info'
      );
    } else if (lockedGroup) {
      onNotify(
        `Tài khoản của bạn chỉ được nhập liệu cho ${getGroupDisplayName(
          lockedGroup,
          groupNames
        )}.`,
        'info'
      );
    }
  }, [authLevel, lockedGroup, groupNames, onNotify, onOpenLogin]);

  const pendingNominationCount = useMemo(
    () =>
      summary.rows.filter((r) => r.record.nominationStatus === 'pending')
        .length,
    [summary.rows]
  );

  return (
    <div className="w-full max-w-full min-w-0 space-y-3.5">
      {/* Banner Vinh Danh Tuần Trước (Ban Thể Chất — Admin & BTC được quyền ẩn/hiện) */}
      <PrevWeekHonorBanner
        division="physical"
        prevWeekLabel={prevWeek?.title ?? null}
        entries={prevWeekHonorEntries}
        isVisibleToClass={showPhysicalPrevHonors}
        canToggleVisibility={isCommittee}
        onToggleVisibility={onTogglePhysicalPrevHonors}
        onClickMember={onSelectMember}
      />

      {/* Thanh ưu tiên nhắc duyệt khi có thành viên được các nhóm đề xuất vinh danh */}
      {isCommittee && pendingNominationCount > 0 && (
        <div className="rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
          <div className="flex items-center gap-2 text-amber-950 font-semibold">
            <Award className="w-4 h-4 text-amber-700 shrink-0" strokeWidth={1.85} />
            <span className="tabular-nums">
              Có <strong>{pendingNominationCount} học viên</strong> được các nhóm đề xuất vinh danh trong{' '}
              <strong>{currentWeek?.title ?? 'tuần này'}</strong> đang chờ Ban Thể Chất duyệt.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setOnlyNominated((prev) => !prev)}
              className="tap-compact h-8 px-3 rounded-lg bg-surface hover:bg-amber-100 border border-amber-300 text-amber-900 font-bold text-xs"
            >
              {onlyNominated ? 'Hiện cả bảng' : 'Lọc trên bảng'}
            </button>
            {onOpenHonorManagement && (
              <button
                type="button"
                onClick={onOpenHonorManagement}
                className="tap-compact h-8 px-3 rounded-lg bg-[#D97706] hover:bg-[#B45309] text-white font-bold text-xs"
              >
                Mở bảng Duyệt ưu tiên →
              </button>
            )}
          </div>
        </div>
      )}

      {/* Banner nhắc Đăng nhập rõ ràng khi đang ở chế độ Xem công khai */}
      {authLevel === 'guest' && (
        <div className="rounded-xl bg-teal-50 border border-teal-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
          <span className="font-medium text-teal-900">
            Đang ở <strong>Chế độ Xem công khai</strong> (chỉ xem số liệu). Để nhập số KM và đánh giá, hãy đăng nhập tài khoản Cán sự.
          </span>
          <button
            type="button"
            onClick={onOpenLogin}
            className="tap-compact inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#177B82] hover:bg-[#126268] text-white font-bold text-xs shrink-0"
          >
            <KeyRound className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Đăng nhập để nhập KM</span>
          </button>
        </div>
      )}
      {/* Top Toolbar: Week Selector + Quiet Auto-save Indicator + Actions */}
      <section className="w-full min-w-0 rounded-2xl bg-surface border border-slate-200 shadow-soft p-3 sm:p-4 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 min-w-0">
          {/* Week Selector + Live Auto-save status */}
          <div className="flex flex-wrap items-center gap-2 min-w-0 w-full lg:w-auto">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-teal-700 shrink-0">
              <Calendar className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span className="hidden sm:inline">Tuần:</span>
            </div>
            <select
              aria-label="Chọn tuần thể chất"
              value={currentWeek?.id ?? ''}
              onChange={(e) => onSelectWeek(e.target.value)}
              disabled={orderedWeeks.length === 0}
              className="flex-1 sm:flex-initial min-w-0 w-full sm:w-auto max-w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-bold text-slate-900 tabular-nums truncate"
            >
              {orderedWeeks.length === 0 ? (
                <option value="">Chưa có tuần nào</option>
              ) : (
                orderedWeeks.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.title} ({formatShortDateVN(w.startDate)} -{' '}
                    {formatShortDateVN(w.endDate)})
                  </option>
                ))
              )}
            </select>

            {/* Quiet Inline Auto-Save Status (thay cho toast spam khi gõ số KM) */}
            {saveState.status === 'saving' && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-600" />
                <span>Đang lưu...</span>
              </span>
            )}
            {saveState.status === 'saved' && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 tabular-nums">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                <span>Đã lưu tự động {saveState.timeLabel}</span>
              </span>
            )}
          </div>

          {/* Action Buttons (Admin & Ban Thể Chất) */}
          {isCommittee && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenCreateWeek}
                className="h-10 px-3.5 rounded-xl bg-[#177B82] hover:bg-[#126268] text-white font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 transition-colors"
              >
                <Plus className="w-4 h-4" strokeWidth={1.75} />
                <span>Tuần mới</span>
              </button>

              {/* Desktop inline actions */}
              {currentWeek && (
                <div className="hidden lg:flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenEditWeek(currentWeek)}
                    className="h-10 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 font-bold text-xs inline-flex items-center gap-1.5"
                  >
                    <Edit3 className="w-4 h-4" strokeWidth={1.75} />
                    <span>Sửa ngày tuần</span>
                  </button>

                  <button
                    type="button"
                    disabled={syncingMembers}
                    onClick={() => void handleSyncClick()}
                    className="h-10 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`w-4 h-4 ${syncingMembers ? 'animate-spin' : ''}`}
                      strokeWidth={1.75}
                    />
                    <span>Đồng bộ thành viên mới</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportExcel}
                    className="h-10 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 font-bold text-xs inline-flex items-center gap-1.5"
                  >
                    <FileSpreadsheet
                      className="w-4 h-4 text-emerald-600"
                      strokeWidth={1.75}
                    />
                    <span>Xuất Excel</span>
                  </button>

                  {showGameshow && (
                    <button
                      type="button"
                      onClick={onClickGameshow}
                      className="lg:hidden h-10 px-3 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 font-bold text-xs inline-flex items-center gap-1.5"
                    >
                      <Trophy className="w-4 h-4" strokeWidth={1.75} />
                      <span>Đấu Trường</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onOpenPresentation}
                    className="lg:hidden h-10 px-3 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white font-bold text-xs inline-flex items-center gap-1.5"
                  >
                    <Presentation className="w-4 h-4" strokeWidth={1.75} />
                    <span>Trình chiếu</span>
                  </button>
                </div>
              )}

              {/* Mobile & Tablet Portrait compact Actions dropdown (< 1024px) */}
              {currentWeek && (
                <div className="relative lg:hidden" ref={actionsMenuRef}>
                  <button
                    type="button"
                    onClick={() => setMobileActionsOpen((prev) => !prev)}
                    aria-expanded={mobileActionsOpen}
                    className="h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 font-bold text-xs inline-flex items-center gap-1.5"
                  >
                    <span>Thao tác</span>
                    <ChevronDown className="w-4 h-4" strokeWidth={1.75} />
                  </button>

                  {mobileActionsOpen && (
                    <div className="absolute right-0 mt-1.5 w-56 rounded-xl bg-surface border border-slate-200 shadow-elevated p-1.5 z-40 space-y-1">
                      <button
                        type="button"
                        onClick={() => {
                          setMobileActionsOpen(false);
                          onOpenEditWeek(currentWeek);
                        }}
                        className="w-full px-3 py-2 rounded-lg text-left text-xs font-bold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-2"
                      >
                        <Edit3 className="w-4 h-4" strokeWidth={1.75} />
                        <span>Sửa ngày tuần</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSyncClick()}
                        className="w-full px-3 py-2 rounded-lg text-left text-xs font-bold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-2"
                      >
                        <RefreshCw className="w-4 h-4" strokeWidth={1.75} />
                        <span>Đồng bộ thành viên mới</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleExportExcel}
                        className="w-full px-3 py-2 rounded-lg text-left text-xs font-bold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-2"
                      >
                        <FileSpreadsheet
                          className="w-4 h-4 text-emerald-600"
                          strokeWidth={1.75}
                        />
                        <span>Xuất Excel (.xlsx)</span>
                      </button>
                      {showGameshow && (
                        <button
                          type="button"
                          onClick={() => {
                            setMobileActionsOpen(false);
                            onClickGameshow();
                          }}
                          className="w-full px-3 py-2 rounded-lg text-left text-xs font-bold text-amber-800 hover:bg-amber-50 inline-flex items-center gap-2 border-t border-slate-200"
                        >
                          <Trophy className="w-4 h-4" strokeWidth={1.75} />
                          <span>Đấu Trường Vinh Danh</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 2 Class KPIs + Dynamic Group Progress Cards */}
        <div
          className={`grid grid-cols-2 gap-2.5 ${
            activeGroupIds.length <= 2
              ? 'lg:grid-cols-4'
              : activeGroupIds.length === 3
                ? 'lg:grid-cols-5'
                : 'lg:grid-cols-6'
          }`}
        >
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Tổng KM Toàn Lớp
            </div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1 tabular-nums">
              <span className="text-lg sm:text-xl font-extrabold text-teal-700">
                {formatKm(summary.classTotal.runKm)} km
              </span>
              {summary.classTotal.bikeKm > 0 && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-800 border border-sky-200">
                  <Bike className="w-3 h-3" strokeWidth={1.75} />
                  <span>+{formatKm(summary.classTotal.bikeKm)}</span>
                </span>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Tỷ Lệ Đạt Toàn Lớp
            </div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 tabular-nums">
              <span className="text-lg sm:text-xl font-extrabold text-slate-900">
                {summary.classTotal.achievedCount}/
                {summary.classTotal.memberCount}
              </span>
              <span className="text-xs font-bold text-teal-700">
                ({summary.classTotal.achievedRate}%)
              </span>
            </div>
          </div>

          {/* 4-Group Interactive Progress Cards on Desktop (Click to filter group!) */}
          {summary.groupSummaries.map((gs) => {
            const isSelected = groupFilter === gs.group;
            return (
              <button
                key={gs.group}
                type="button"
                onClick={() =>
                  setGroupFilter((prev) =>
                    prev === gs.group ? 'ALL' : gs.group
                  )
                }
                className={`hidden lg:flex flex-col justify-between text-left rounded-xl border p-3 transition-colors ${
                  isSelected
                    ? 'bg-teal-50 border-teal-400 ring-1 ring-teal-400'
                    : 'bg-slate-50/70 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center justify-between gap-1 w-full">
                  <span className="text-xs font-extrabold text-slate-800 truncate">
                    {getGroupDisplayName(gs.group, groupNames)}
                  </span>
                  <span className="text-xs font-extrabold text-teal-700 tabular-nums">
                    {gs.achievedCount}/{gs.memberCount} ({gs.achievedRate}%)
                  </span>
                </div>
                <div className="my-1.5 h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${getPtGroupAccentBg(gs.group)}`}
                    style={{ width: `${gs.achievedRate}%` }}
                  />
                </div>
                <div className="text-[11px] font-semibold text-slate-600 tabular-nums truncate w-full">
                  Chạy {formatKm(gs.runKm)} km
                  {gs.bikeKm > 0 ? ` • Đạp ${formatKm(gs.bikeKm)} km` : ''}
                </div>
              </button>
            );
          })}
        </div>

        {/* Search, Helper Tip & Nomination Filter */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative flex-1 sm:max-w-xs">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                strokeWidth={1.75}
              />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Tìm tên học viên..."
                className="w-full h-10 pl-9 pr-8 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  aria-label="Xóa tìm kiếm"
                  className="tap-compact absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" strokeWidth={1.75} />
                </button>
              )}
            </div>

            <span className="hidden xl:inline-flex items-center gap-1.5 text-xs text-slate-500">
              <BarChart2 className="w-3.5 h-3.5 text-teal-600" strokeWidth={1.75} />
              <span>
                Bấm vào tên học viên để xem hành trình các tuần
                {canEditAnyGroup ? ' • Enter/Mũi tên xuống ô kế, phím X để Đạp xe' : ''}
              </span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isCommittee && (
              <button
                type="button"
                onClick={() => setOnlyNominated((prev) => !prev)}
                className={`h-10 px-3.5 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors ${
                  onlyNominated
                    ? 'bg-[#D97706] border-[#D97706] text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-amber-400'
                }`}
              >
                <Filter className="w-4 h-4" strokeWidth={1.75} />
                <span className="tabular-nums">
                  Đề xuất vinh danh ({summary.classTotal.nominatedCount})
                </span>
              </button>
            )}

            {/* Mobile & iPad Portrait View / Entry Mode Toggle (< 1024px) */}
            {canEditAnyGroup && (
              <div className="lg:hidden grid grid-cols-2 p-0.5 rounded-xl border border-slate-200 bg-slate-100 w-full sm:w-auto min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileMode('member')}
                  className={`min-w-0 h-9 px-2.5 rounded-lg text-xs font-bold truncate transition-colors ${
                    mobileMode === 'member'
                      ? 'bg-surface text-teal-800 border border-slate-200'
                      : 'text-slate-600'
                  }`}
                >
                  Xem theo Thành viên
                </button>
                <button
                  type="button"
                  onClick={() => setMobileMode('quick_day')}
                  className={`min-w-0 h-9 px-2.5 rounded-lg text-xs font-bold truncate transition-colors ${
                    mobileMode === 'quick_day'
                      ? 'bg-[#177B82] text-white'
                      : 'text-slate-600'
                  }`}
                >
                  Nhập nhanh 1 ngày
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Sticky Group Filter Bar (linh hoạt theo số nhóm hiện có) */}
      <div className="sticky top-[6.5rem] lg:top-[7rem] z-20 w-full min-w-0 bg-canvas py-2 border-b border-slate-200">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible min-w-0">
          <button
            type="button"
            onClick={() => setGroupFilter('ALL')}
            className={`tap-compact shrink-0 h-9 sm:h-10 px-3.5 sm:px-4 rounded-xl border text-xs font-bold whitespace-nowrap transition-colors ${
              groupFilter === 'ALL'
                ? 'bg-[#177B82] border-[#177B82] text-white'
                : 'bg-surface border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Tất cả
          </button>

          {activeGroupIds.map((g) => {
            const active = groupFilter === g;
            const label = getGroupDisplayName(g, groupNames);
            return (
              <button
                key={g}
                type="button"
                onClick={() => setGroupFilter(g)}
                className={`tap-compact shrink-0 h-9 sm:h-10 px-3.5 sm:px-4 rounded-xl border text-xs font-bold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#177B82] border-[#177B82] text-white'
                    : 'bg-surface border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Nhắc nhẹ khi Cán sự nhóm đang chuyển sang xem nhóm khác ở chế độ chỉ đọc */}
      {isViewingNonEditableGroup && lockedGroup && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-amber-900">
            Bạn đang xem{' '}
            <strong>{getGroupDisplayName(groupFilter as GroupId, groupNames)}</strong>{' '}
            ở chế độ chỉ đọc.
          </span>
          <button
            type="button"
            onClick={() => setGroupFilter(lockedGroup)}
            className="tap-compact px-3 py-1 rounded-lg bg-[#177B82] text-white font-bold"
          >
            Về {getGroupDisplayName(lockedGroup, groupNames)} để nhập liệu
          </button>
        </div>
      )}

      {/* Empty State */}
      {!currentWeek ? (
        <div className="rounded-2xl bg-surface border border-dashed border-slate-300 p-8 text-center space-y-3">
          <Users
            className="w-10 h-10 text-teal-600 mx-auto"
            strokeWidth={1.75}
          />
          <h2 className="text-lg font-bold text-slate-900">
            Chưa có tuần rèn luyện thể chất nào
          </h2>
          <p className="text-sm text-slate-500">
            {isCommittee
              ? 'Bấm nút "Tuần mới" để khởi tạo tuần theo dõi đầu tiên (Thứ 6 - Thứ 5).'
              : 'Ban Thể Chất sẽ sớm mở tuần theo dõi mới.'}
          </p>
        </div>
      ) : (
        <>
          {/* DESKTOP & IPAD LANDSCAPE/PRO 14-COLUMN TABLE (>= 1024px, cột Ghi chú có độ rộng chuẩn không bao giờ bị ép bẹp) */}
          <section className="hidden lg:block w-full min-w-0 rounded-2xl bg-surface border border-slate-200 shadow-soft overflow-x-auto">
            <table className="w-full min-w-[996px] table-fixed border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <th className="py-2.5 px-1 w-[34px] xl:w-[40px] text-center">
                    STT
                  </th>
                  <th className="py-2.5 px-2 w-[134px] xl:w-[175px] 2xl:w-[215px] text-left">
                    Họ và Tên
                  </th>
                  <th className="py-2.5 px-1 w-[48px] xl:w-[60px] text-center">
                    Mục tiêu
                  </th>
                  {dayColumns.map((col) => {
                    const isToday = col.date === todayIso;
                    return (
                      <th
                        key={col.key}
                        className={`py-2 px-0.5 xl:px-1 w-[53px] xl:w-[66px] 2xl:w-[76px] text-center leading-tight ${
                          isToday ? 'bg-teal-50 text-teal-800' : ''
                        }`}
                      >
                        <div className="inline-flex items-center gap-0.5">
                          <span>{col.weekday}</span>
                          {isToday && (
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-teal-600"
                              title="Hôm nay"
                            />
                          )}
                        </div>
                        <div className="text-[10px] font-medium text-slate-500 tabular-nums">
                          {col.shortDate}
                        </div>
                      </th>
                    );
                  })}
                  <th className="py-2.5 px-1.5 xl:px-2 w-[68px] xl:w-[84px] text-right">
                    Tổng Tuần
                  </th>
                  <th className="py-2.5 px-1 xl:px-1.5 w-[90px] xl:w-[106px] text-center">
                    KQ Đánh Giá
                  </th>
                  <th className="py-2.5 px-1 xl:px-1.5 w-[96px] xl:w-[114px] text-center">
                    Vinh danh
                  </th>
                  <th className="py-2.5 px-2 w-[155px] xl:w-[195px] 2xl:w-[250px] text-left">
                    Ghi chú
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-200">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={14}
                      className="py-10 px-4 text-center text-sm text-slate-500"
                    >
                      Không tìm thấy học viên phù hợp với bộ lọc hiện tại.
                    </td>
                  </tr>
                ) : (
                  visibleGroups.map((gId) => {
                    const groupRows = filteredRows.filter(
                      (r) => r.member.group === gId
                    );
                    const gs = summary.groupSummaries.find(
                      (item) => item.group === gId
                    );
                    if (groupRows.length === 0) return null;

                    return (
                      <React.Fragment key={gId}>
                        {/* Group Section Header */}
                        <tr className="bg-slate-50/80">
                          <td colSpan={14} className="py-1.5 px-3">
                            <div className="flex items-center justify-between">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getPtGroupPill(gId)}`}
                              >
                                {getGroupDisplayName(gId, groupNames)} (
                                {groupRows.length} HV)
                              </span>
                              {gs && (
                                <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                                  Đạt {gs.achievedCount}/{gs.memberCount} (
                                  {gs.achievedRate}%) • Chạy:{' '}
                                  {formatKm(gs.runKm)} km
                                  {gs.bikeKm > 0
                                    ? ` • Đạp xe: ${formatKm(gs.bikeKm)} km`
                                    : ''}
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>

                        {groupRows.map((row) => {
                          const rowEditable = canEditPtRow(
                            authLevel,
                            lockedGroup,
                            row.member.group
                          );
                          const updatedLabel = formatUpdatedTimestampVN(
                            row.record.updatedAt
                          );
                          return (
                            <tr
                              key={row.record.id}
                              title={`Cập nhật ${updatedLabel}`}
                              className={`${getPtGroupLeftBorder(gId)} bg-surface hover:bg-slate-50/80`}
                            >
                              <td className="py-2 px-1.5 text-center font-bold text-slate-500 tabular-nums">
                                {row.member.stt}
                              </td>

                              <td className="py-2 px-2">
                                <button
                                  type="button"
                                  onClick={() => onSelectMember(row.member)}
                                  title={`Bấm xem biểu đồ hành trình cá nhân • Cập nhật ${updatedLabel}`}
                                  className="text-left font-bold text-slate-900 hover:text-teal-700 hover:underline whitespace-normal break-words leading-snug"
                                >
                                  {row.member.fullName}
                                </button>
                              </td>

                              <td className="py-2 px-1 text-center font-semibold text-slate-600 tabular-nums">
                                {row.member.finalGoal || '—'}
                              </td>

                              {dayColumns.map((col) => (
                                <td key={col.key} className="py-1.5 px-0.5">
                                  <PtDayKmCell
                                    cellId={`pt-km-${row.record.id}-${col.key}`}
                                    dayKey={col.key}
                                    isToday={col.date === todayIso}
                                    entry={row.record.dailyLogs[col.key]}
                                    canEdit={rowEditable}
                                    onReadOnlyClick={handleReadOnlyCellNudge}
                                    onNavigateRow={(delta, dKey) =>
                                      handleNavigateRow(
                                        row.record.id,
                                        delta,
                                        dKey
                                      )
                                    }
                                    onCommit={(nextEntry) =>
                                      handleUpdateDay(
                                        row.record,
                                        col.key,
                                        nextEntry
                                      )
                                    }
                                  />
                                </td>
                              ))}

                              <td className="py-2 px-2 text-right tabular-nums">
                                <div className="font-extrabold text-teal-700">
                                  {formatKm(row.runKm)} km
                                </div>
                                {row.bikeKm > 0 && (
                                  <div className="inline-flex items-center gap-0.5 text-[10px] font-bold text-sky-700">
                                    <Bike className="w-3 h-3" strokeWidth={1.75} />
                                    <span>+{formatKm(row.bikeKm)} km</span>
                                  </div>
                                )}
                              </td>

                              <td className="py-2 px-1 text-center">
                                {rowEditable ? (
                                  <select
                                    aria-label={`Kết quả đánh giá ${row.member.fullName}`}
                                    value={row.record.status}
                                    onChange={(e) =>
                                      handleUpdateStatus(
                                        row.record,
                                        e.target.value as PtEvaluationStatus
                                      )
                                    }
                                    className={`w-full h-8 px-1.5 rounded-full border text-[11px] font-bold text-center cursor-pointer focus:outline-none ${getPtStatusPillClass(
                                      row.record.status
                                    )}`}
                                  >
                                    {PT_STATUS_OPTIONS.map((opt) => (
                                      <option
                                        key={opt}
                                        value={opt}
                                        className="bg-surface text-slate-900"
                                      >
                                        {opt}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${getPtStatusPillClass(
                                      row.record.status
                                    )}`}
                                  >
                                    {row.record.status}
                                  </span>
                                )}
                              </td>

                              <td className="py-2 px-1 text-center">
                                {renderNominationControl(row.record, row.member)}
                              </td>

                              <td className="py-1.5 px-2">
                                <NoteInputCell
                                  value={row.record.note}
                                  canEdit={rowEditable}
                                  onCommit={(nextNote) =>
                                    handleUpdateNote(row.record, nextNote)
                                  }
                                />
                              </td>
                            </tr>
                          );
                        })}

                        {/* Group Total Row (NO average/person) */}
                        {gs && (
                          <tr className="bg-slate-50 font-bold text-slate-800">
                            <td colSpan={3} className="py-2 px-3 text-left">
                              Tổng {getGroupDisplayName(gId, groupNames)} (
                              {gs.memberCount} HV)
                            </td>
                            <td
                              colSpan={7}
                              className="py-2 px-2 text-right tabular-nums text-slate-500"
                            >
                              Đạt {gs.achievedCount}/{gs.memberCount} (
                              {gs.achievedRate}%)
                            </td>
                            <td className="py-2 px-2 text-right tabular-nums">
                              <div className="text-teal-700">
                                {formatKm(gs.runKm)} km
                              </div>
                              {gs.bikeKm > 0 && (
                                <div className="text-[10px] text-sky-700">
                                  +{formatKm(gs.bikeKm)} km đạp
                                </div>
                              )}
                            </td>
                            <td
                              colSpan={3}
                              className="py-2 px-2 text-left text-xs text-slate-600"
                            >
                              Tổng nhóm: {formatKm(gs.totalKm)} km
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}

                {/* Class Grand Total Row */}
                {summary.rows.length > 0 && (
                  <tr className="bg-teal-50 font-extrabold text-teal-900 border-t-2 border-teal-200">
                    <td colSpan={3} className="py-2.5 px-3 text-left">
                      TỔNG TOÀN LỚP ({summary.classTotal.memberCount} HV)
                    </td>
                    <td colSpan={7} className="py-2.5 px-2 text-right tabular-nums">
                      Đạt {summary.classTotal.achievedCount}/
                      {summary.classTotal.memberCount} (
                      {summary.classTotal.achievedRate}%)
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums">
                      <div>{formatKm(summary.classTotal.runKm)} km</div>
                      {summary.classTotal.bikeKm > 0 && (
                        <div className="text-[11px] text-sky-700">
                          +{formatKm(summary.classTotal.bikeKm)} km đạp
                        </div>
                      )}
                    </td>
                    <td colSpan={3} className="py-2.5 px-2 text-left text-xs">
                      Tổng toàn lớp: {formatKm(summary.classTotal.totalKm)} km
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>

          {/* MOBILE & IPAD PORTRAIT VIEW (< 1024px: 1 cột trên Điện thoại, lưới 2 cột rộng rãi trên iPad) */}
          <section className="lg:hidden w-full min-w-0 space-y-3">
            {canEditAnyGroup && mobileMode === 'quick_day' ? (
              <div className="space-y-3 min-w-0">
                {/* Chọn 1 ngày T6 -> T5 */}
                <div className="rounded-2xl bg-surface border border-slate-200 p-3 space-y-2 min-w-0">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-bold uppercase tracking-wider text-slate-500">
                      Chọn ngày nhập nhanh
                    </span>
                    <span className="text-[11px] font-semibold text-teal-700">
                      Tự động lưu tức thì
                    </span>
                  </div>
                  <div className="grid grid-cols-7 gap-1 min-w-0">
                    {dayColumns.map((col) => {
                      const active = quickDayKey === col.key;
                      const isToday = col.date === todayIso;
                      return (
                        <button
                          key={col.key}
                          type="button"
                          onClick={() => setQuickDayKey(col.key)}
                          className={`tap-compact min-w-0 py-1.5 px-0.5 rounded-xl border text-center leading-tight transition-colors ${
                            active
                              ? 'bg-[#177B82] border-[#177B82] text-white'
                              : isToday
                                ? 'bg-teal-50 border-teal-300 text-teal-900'
                                : 'bg-slate-50 border-slate-200 text-slate-700'
                          }`}
                        >
                          <div className="text-[11px] font-bold">
                            {col.weekday}
                          </div>
                          <div className="text-[9.5px] sm:text-[10px] opacity-85 tabular-nums truncate">
                            {col.shortDate}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Danh sách 1 hàng / thành viên (1 cột Mobile, 2 cột iPad) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 min-w-0">
                  {filteredRows.length === 0 ? (
                    <div className="md:col-span-2 rounded-2xl bg-surface border border-slate-200 p-6 text-center text-sm text-slate-500">
                      Không tìm thấy học viên phù hợp.
                    </div>
                  ) : (
                    filteredRows.map((row) => {
                      const rowEditable = canEditPtRow(
                        authLevel,
                        lockedGroup,
                        row.member.group
                      );
                      return (
                        <div
                          key={row.record.id}
                          className={`rounded-xl bg-surface border border-slate-200 ${getPtGroupLeftBorder(row.member.group)} px-3 py-2.5 flex items-center justify-between gap-2`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                                #{row.member.stt}
                              </span>
                              <button
                                type="button"
                                onClick={() => onSelectMember(row.member)}
                                className="text-sm font-bold text-slate-900 hover:text-teal-700 truncate text-left"
                              >
                                {row.member.fullName}
                              </button>
                            </div>
                            <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                              {getGroupDisplayName(
                                row.member.group,
                                groupNames
                              )}{' '}
                              • Tuần: {formatKm(row.runKm)} km
                              {row.bikeKm > 0
                                ? ` (+${formatKm(row.bikeKm)} đạp)`
                                : ''}
                            </div>
                          </div>

                          <QuickDayRowInput
                            entry={row.record.dailyLogs[quickDayKey]}
                            canEdit={rowEditable}
                            onCommit={(nextEntry) =>
                              handleUpdateDay(
                                row.record,
                                quickDayKey,
                                nextEntry
                              )
                            }
                          />
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              /* Mobile & iPad Portrait Mode: Xem theo Thành viên (1 cột trên Điện thoại, 2 cột trên iPad) */
              <div className="space-y-3 min-w-0">
                {filteredRows.length === 0 ? (
                  <div className="rounded-2xl bg-surface border border-slate-200 p-6 text-center text-sm text-slate-500">
                    Không tìm thấy học viên phù hợp.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 min-w-0">
                    {filteredRows.map((row) => {
                      const rowEditable = canEditPtRow(
                        authLevel,
                        lockedGroup,
                        row.member.group
                      );
                      return (
                        <article
                          key={row.record.id}
                          className={`w-full min-w-0 rounded-2xl bg-surface border border-slate-200 shadow-soft ${getPtGroupLeftBorder(row.member.group)} p-3.5 space-y-3`}
                        >
                          {/* Header Card */}
                          <div className="flex items-start justify-between gap-2 min-w-0">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 tabular-nums shrink-0">
                                  #{row.member.stt}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onSelectMember(row.member)}
                                  className="min-w-0 text-base font-extrabold text-slate-900 hover:text-teal-700 underline decoration-slate-300 underline-offset-4 truncate text-left"
                                >
                                  {row.member.fullName}
                                </button>
                              </div>
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                                <span
                                  className={`px-2 py-0.5 rounded-full font-bold border ${getPtGroupPill(row.member.group)}`}
                                >
                                  {getGroupDisplayName(
                                    row.member.group,
                                    groupNames
                                  )}
                                </span>
                                {row.member.finalGoal && (
                                  <span className="px-2 py-0.5 rounded-full font-bold bg-slate-100 text-slate-700 tabular-nums">
                                    Mục tiêu: {row.member.finalGoal}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="text-right shrink-0 tabular-nums">
                              <div className="text-base font-extrabold text-teal-700">
                                {formatKm(row.runKm)} km
                              </div>
                              {row.bikeKm > 0 && (
                                <div className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-700">
                                  <Bike className="w-3 h-3" strokeWidth={1.75} />
                                  <span>+{formatKm(row.bikeKm)} km</span>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* 7-Day Grid */}
                          <div className="grid grid-cols-4 gap-1.5 min-w-0">
                            {dayColumns.map((col) => (
                              <div key={col.key} className="space-y-1 min-w-0">
                                <div
                                  className={`text-[10px] font-bold text-center tabular-nums truncate ${
                                    col.date === todayIso
                                      ? 'text-teal-700'
                                      : 'text-slate-500'
                                  }`}
                                >
                                  {col.weekday} {col.shortDate}
                                </div>
                                <PtDayKmCell
                                  dayKey={col.key}
                                  entry={row.record.dailyLogs[col.key]}
                                  canEdit={rowEditable}
                                  isToday={col.date === todayIso}
                                  compact
                                  onReadOnlyClick={handleReadOnlyCellNudge}
                                  onCommit={(nextEntry) =>
                                    handleUpdateDay(
                                      row.record,
                                      col.key,
                                      nextEntry
                                    )
                                  }
                                />
                              </div>
                            ))}
                          </div>

                          {/* Evaluation Status (1-tap quick pills on Mobile/iPad!) + Note */}
                          <div className="space-y-2 pt-1 min-w-0">
                            {rowEditable ? (
                              <div className="space-y-1.5 min-w-0">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-bold text-slate-600">
                                    KQ Đánh Giá:
                                  </span>
                                  {row.record.status !== 'Chưa chấm' ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUpdateStatus(
                                          row.record,
                                          'Chưa chấm'
                                        )
                                      }
                                      className="tap-compact text-[11px] font-bold text-slate-500 hover:text-rose-700 inline-flex items-center gap-0.5"
                                    >
                                      <X className="w-3 h-3" />
                                      <span>Gỡ đánh giá</span>
                                    </button>
                                  ) : (
                                    <span className="text-[11px] font-semibold text-slate-400">
                                      Chưa chấm
                                    </span>
                                  )}
                                </div>
                                <div className="grid grid-cols-3 gap-1.5 min-w-0">
                                  <button
                                    type="button"
                                    aria-pressed={row.record.status === 'Đạt'}
                                    title={
                                      row.record.status === 'Đạt'
                                        ? 'Bấm lại để gỡ về Chưa chấm'
                                        : 'Đánh dấu Đạt'
                                    }
                                    onClick={() =>
                                      handleUpdateStatus(
                                        row.record,
                                        row.record.status === 'Đạt'
                                          ? 'Chưa chấm'
                                          : 'Đạt'
                                      )
                                    }
                                    className={`tap-compact min-w-0 h-9 rounded-xl border text-xs font-bold truncate ${
                                      row.record.status === 'Đạt'
                                        ? 'bg-[#177B82] border-[#177B82] text-white'
                                        : 'bg-slate-50 border-slate-200 text-slate-700'
                                    }`}
                                  >
                                    Đạt
                                  </button>
                                  <button
                                    type="button"
                                    aria-pressed={
                                      row.record.status === 'Chưa đạt'
                                    }
                                    title={
                                      row.record.status === 'Chưa đạt'
                                        ? 'Bấm lại để gỡ về Chưa chấm'
                                        : 'Đánh dấu Chưa đạt'
                                    }
                                    onClick={() =>
                                      handleUpdateStatus(
                                        row.record,
                                        row.record.status === 'Chưa đạt'
                                          ? 'Chưa chấm'
                                          : 'Chưa đạt'
                                      )
                                    }
                                    className={`tap-compact min-w-0 h-9 rounded-xl border text-xs font-bold truncate ${
                                      row.record.status === 'Chưa đạt'
                                        ? 'bg-[#B53649] border-[#B53649] text-white'
                                        : 'bg-slate-50 border-slate-200 text-slate-700'
                                    }`}
                                  >
                                    Chưa đạt
                                  </button>
                                  <select
                                    aria-label={`Lý do khác ${row.member.fullName}`}
                                    value={
                                      row.record.status === 'Xin phép' ||
                                      row.record.status === 'Bệnh' ||
                                      row.record.status === 'Chấn thương'
                                        ? row.record.status
                                        : ''
                                    }
                                    onChange={(e) => {
                                      if (e.target.value === 'Chưa chấm') {
                                        handleUpdateStatus(
                                          row.record,
                                          'Chưa chấm'
                                        );
                                      } else if (e.target.value) {
                                        handleUpdateStatus(
                                          row.record,
                                          e.target.value as PtEvaluationStatus
                                        );
                                      }
                                    }}
                                    className={`min-w-0 w-full h-9 px-1.5 rounded-xl border text-xs font-bold truncate ${
                                      row.record.status === 'Xin phép' ||
                                      row.record.status === 'Bệnh' ||
                                      row.record.status === 'Chấn thương'
                                        ? 'bg-amber-50 border-amber-300 text-amber-800'
                                        : 'bg-slate-50 border-slate-200 text-slate-600'
                                    }`}
                                  >
                                    <option value="">Khác...</option>
                                    <option value="Xin phép">Xin phép</option>
                                    <option value="Bệnh">Bệnh</option>
                                    <option value="Chấn thương">
                                      Chấn thương
                                    </option>
                                    {(row.record.status === 'Xin phép' ||
                                      row.record.status === 'Bệnh' ||
                                      row.record.status === 'Chấn thương') && (
                                      <option value="Chưa chấm">
                                        — Bỏ chấm (Chưa chấm) —
                                      </option>
                                    )}
                                  </select>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-slate-600">
                                  KQ Đánh Giá:
                                </span>
                                <span
                                  className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold border ${getPtStatusPillClass(
                                    row.record.status
                                  )}`}
                                >
                                  {row.record.status}
                                </span>
                              </div>
                            )}

                            <NoteInputCell
                              value={row.record.note}
                              canEdit={rowEditable}
                              onCommit={(nextNote) =>
                                handleUpdateNote(row.record, nextNote)
                              }
                            />

                            <div>
                              {renderNominationControl(
                                row.record,
                                row.member,
                                true
                              )}
                            </div>
                          </div>

                          <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2 text-[11px] text-slate-500 tabular-nums min-w-0">
                            <span className="truncate">
                              Cập nhật:{' '}
                              {formatUpdatedTimestampVN(row.record.updatedAt)}
                            </span>
                            <button
                              type="button"
                              onClick={() => onSelectMember(row.member)}
                              className="tap-compact shrink-0 font-bold text-teal-700 inline-flex items-center gap-1"
                            >
                              <BarChart2
                                className="w-3.5 h-3.5 shrink-0"
                                strokeWidth={1.75}
                              />
                              <span>Hành trình các tuần</span>
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}

                {/* Mobile Group Summaries */}
                <div className="rounded-2xl bg-surface border border-slate-200 p-3.5 space-y-2">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                    Tổng kết {summary.groupSummaries.length} nhóm
                  </div>
                  <div className="space-y-1.5">
                    {summary.groupSummaries.map((gs) => (
                      <div
                        key={gs.group}
                        className="flex items-center justify-between text-xs rounded-xl bg-slate-50 px-3 py-2 tabular-nums"
                      >
                        <span className="font-bold text-slate-800">
                          {getGroupDisplayName(gs.group, groupNames)} (
                          {gs.achievedCount}/{gs.memberCount} • {gs.achievedRate}
                          %)
                        </span>
                        <span className="font-extrabold text-teal-700">
                          {formatKm(gs.runKm)} km
                          {gs.bikeKm > 0 ? ` (+${formatKm(gs.bikeKm)})` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};
