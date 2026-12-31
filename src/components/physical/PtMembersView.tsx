import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Calendar,
  Check,
  Edit3,
  FileSpreadsheet,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Target,
  Trash2,
  Upload,
  UserCheck,
  UserMinus,
  X,
} from 'lucide-react';
import {
  AuthLevel,
  FINAL_GOAL_OPTIONS,
  FinalGoal,
  getGroupDisplayName,
  getGroupIds,
  GroupId,
  Member,
  MemberRole,
  PtRecordPatch,
  PtWeek,
  PtWeeklyRecord,
  ROLE_OPTIONS,
  UiSettings,
  UserAccount,
} from '../../types';
import {
  formatDateVN,
  formatShortDateVN,
  getTodayIsoLocal,
} from '../../utils/analytics';
import { canManagePt } from '../../utils/auth';
import {
  compressAvatarImageFile,
  FUN_AVATAR_PRESETS,
} from '../../utils/funAvatars';
import { exportPtWeekToExcel } from '../../utils/ptExcelExport';
import { MemberFunAvatar } from '../common/MemberFunAvatar';
import { SmartDateInput } from '../common/SmartDateInput';
import { PtHonorManagerSection } from './PtHonorManagerSection';
import { PtSettingsView } from './PtSettingsView';
import { getPtGroupLeftBorder, getPtGroupPill } from './PtStyleHelpers';

interface PtMembersViewProps {
  authLevel: AuthLevel;
  lockedGroup: GroupId | null;
  members: Member[];
  ptWeeks: PtWeek[];
  selectedWeekId: string;
  onSelectWeek: (weekId: string) => void;
  ptRecords: PtWeeklyRecord[];
  accounts?: UserAccount[];
  uiSettings: UiSettings;
  onSaveMember: (member: Member) => void;
  onDeleteMember: (memberId: string) => void;
  onSavePtRecord: (record: PtWeeklyRecord) => Promise<void>;
  onPatchPtRecord?: (patch: PtRecordPatch) => Promise<void>;
  onDeleteRecordFromWeek: (weekId: string, memberId: string) => Promise<void>;
  onOpenCreateWeek: () => void;
  onOpenEditWeek: (week: PtWeek) => void;
  canDeleteWeek: boolean;
  onDeleteWeek: (weekId: string) => Promise<void>;
  onSyncMembers: (weekId: string) => Promise<void>;
  onSavePtSystemSettings: (input: {
    cohortName: string;
    gameshowUrl: string;
  }) => Promise<void>;
  onSaveUiSettings: (settings: UiSettings) => void;
  onTogglePhysicalPrevHonors: () => void;
  onJumpToAccountAdmin?: () => void;
  onSelectMember: (member: Member) => void;
  onNotify: (text: string, tone?: 'success' | 'info') => void;
}

export const PtMembersView: React.FC<PtMembersViewProps> = ({
  authLevel,
  lockedGroup,
  members,
  ptWeeks,
  selectedWeekId,
  onSelectWeek,
  ptRecords,
  accounts = [],
  uiSettings,
  onSaveMember,
  onDeleteMember,
  onSavePtRecord,
  onPatchPtRecord,
  onDeleteRecordFromWeek,
  onOpenCreateWeek,
  onOpenEditWeek,
  canDeleteWeek,
  onDeleteWeek,
  onSyncMembers,
  onSavePtSystemSettings,
  onSaveUiSettings,
  onTogglePhysicalPrevHonors,
  onJumpToAccountAdmin,
  onSelectMember,
  onNotify,
}) => {
  const canManageClass = canManagePt(authLevel);
  const isAdmin = authLevel === 'admin';
  const groupNames = uiSettings.groupNames;
  const cohortName = uiSettings.cohortName?.trim() || 'Nhân Sinh';
  const activeGroupIds = useMemo(
    () =>
      getGroupIds(
        groupNames,
        members.map((m) => m.group)
      ),
    [groupNames, members]
  );

  const [searchTerm, setSearchTerm] = useState('');
  const [groupFilter, setGroupFilter] = useState<'ALL' | GroupId>('ALL');
  const [activeFilter, setActiveFilter] = useState<
    'ALL' | 'active' | 'inactive'
  >('ALL');
  const [goalFilter, setGoalFilter] = useState<'ALL' | FinalGoal | 'UNSET'>(
    'ALL'
  );
  const [syncingWeekId, setSyncingWeekId] = useState<string | null>(null);

  // Modal Thêm / Sửa thành viên đầy đủ (tương đương Ban Học Tập + Mục tiêu Thể Chất)
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [fullNameInput, setFullNameInput] = useState('');
  const [sttInput, setSttInput] = useState(1);
  const [groupInput, setGroupInput] = useState<GroupId>('G1');

  useEffect(() => {
    if (groupFilter !== 'ALL' && !activeGroupIds.includes(groupFilter)) {
      setGroupFilter('ALL');
    }
  }, [activeGroupIds, groupFilter]);
  const [roleInput, setRoleInput] = useState<MemberRole>('Thành viên');
  const [joinedDateInput, setJoinedDateInput] = useState('');
  const [goalInput, setGoalInput] = useState<FinalGoal>('');
  const [isActiveInput, setIsActiveInput] = useState(true);
  const [avatarUrlInput, setAvatarUrlInput] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [formError, setFormError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Modal xác nhận xóa thành viên
  const [deletingMember, setDeletingMember] = useState<Member | null>(null);

  // Modal xác nhận xóa tuần thể chất
  const [confirmDeletingWeek, setConfirmDeletingWeek] = useState<PtWeek | null>(
    null
  );
  const [deletingWeekLoading, setDeletingWeekLoading] = useState(false);

  // Modal xác nhận khi chuyển sang Tạm nghỉ mà tuần hiện tại đang 0 km
  const [pausePrompt, setPausePrompt] = useState<{
    member: Member;
    latestWeek: PtWeek;
  } | null>(null);

  useEffect(() => {
    if (!deletingMember && !confirmDeletingWeek && !pausePrompt) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (confirmDeletingWeek && !deletingWeekLoading) {
        setConfirmDeletingWeek(null);
      } else if (deletingMember) {
        setDeletingMember(null);
      } else if (pausePrompt) {
        setPausePrompt(null);
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [
    deletingMember,
    confirmDeletingWeek,
    deletingWeekLoading,
    pausePrompt,
  ]);

  const orderedWeeks = useMemo(
    () => [...ptWeeks].sort((a, b) => a.weekNumber - b.weekNumber),
    [ptWeeks]
  );

  const latestWeek = useMemo(() => {
    if (orderedWeeks.length === 0) return null;
    return orderedWeeks[orderedWeeks.length - 1];
  }, [orderedWeeks]);

  const currentWeek = useMemo(() => {
    return (
      orderedWeeks.find((w) => w.id === selectedWeekId) ??
      latestWeek ??
      undefined
    );
  }, [orderedWeeks, selectedWeekId, latestWeek]);

  const nextStt = useMemo(
    () => members.reduce((max, m) => Math.max(max, m.stt), 0) + 1,
    [members]
  );

  const activeCount = useMemo(
    () => members.filter((m) => m.isActive !== false).length,
    [members]
  );

  const filteredMembers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return [...members]
      .filter((m) => {
        const isActive = m.isActive !== false;
        if (groupFilter !== 'ALL' && m.group !== groupFilter) return false;
        if (activeFilter === 'active' && !isActive) return false;
        if (activeFilter === 'inactive' && isActive) return false;
        const mGoal = m.finalGoal ?? '';
        if (goalFilter === 'UNSET' && mGoal !== '') return false;
        if (
          goalFilter !== 'ALL' &&
          goalFilter !== 'UNSET' &&
          mGoal !== goalFilter
        ) {
          return false;
        }
        if (
          q &&
          !m.fullName.toLowerCase().includes(q) &&
          !m.role.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.stt - b.stt);
  }, [members, groupFilter, activeFilter, goalFilter, searchTerm]);

  const openAddModal = () => {
    const todayIso = getTodayIsoLocal();
    setEditingMember(null);
    setFullNameInput('');
    setSttInput(nextStt);
    setGroupInput(activeGroupIds[0] ?? 'G1');
    setRoleInput('Thành viên');
    setJoinedDateInput(todayIso);
    setGoalInput('');
    setIsActiveInput(true);
    setAvatarUrlInput('');
    setFormError('');
    setIsFormOpen(true);
  };

  const openEditModal = (member: Member) => {
    setEditingMember(member);
    setFullNameInput(member.fullName);
    setSttInput(member.stt);
    setGroupInput(member.group);
    setRoleInput(member.role);
    setJoinedDateInput(member.joinedDate || getTodayIsoLocal());
    setGoalInput(member.finalGoal ?? '');
    setIsActiveInput(member.isActive !== false);
    setAvatarUrlInput(member.avatarUrl ?? '');
    setFormError('');
    setIsFormOpen(true);
  };

  const handleAvatarFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingAvatar(true);
    setFormError('');
    try {
      const compressed = await compressAvatarImageFile(file);
      setAvatarUrlInput(compressed);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Không thể xử lý ảnh đại diện.'
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  const maybePromptDeleteZeroKmWeek = (updatedMember: Member) => {
    if (!latestWeek) return;
    const latestRec = ptRecords.find(
      (r) => r.weekId === latestWeek.id && r.memberId === updatedMember.id
    );
    if (latestRec && latestRec.totalKm === 0) {
      setPausePrompt({ member: updatedMember, latestWeek });
    }
  };

  const handleToggleActive = (member: Member) => {
    const currentlyActive = member.isActive !== false;
    const nextActive = !currentlyActive;
    const updated: Member = {
      ...member,
      isActive: nextActive,
      ...(nextActive && member.status === 'inactive'
        ? { status: 'active' as const, inactiveDate: undefined }
        : {}),
    };
    onSaveMember(updated);

    if (!nextActive) {
      onNotify(
        `Đã chuyển ${member.fullName} sang trạng thái Tạm nghỉ Thể Chất.`,
        'info'
      );
      maybePromptDeleteZeroKmWeek(updated);
    } else {
      onNotify(
        `Đã kích hoạt lại ${member.fullName} (tự đồng bộ vào tuần mới nhất).`
      );
    }
  };

  const handleQuickGoalChange = (member: Member, nextGoal: FinalGoal) => {
    onSaveMember({
      ...member,
      finalGoal: nextGoal,
    });
    onNotify(
      `Đã cập nhật mục tiêu cuối khóa của ${member.fullName}: ${nextGoal || 'Chưa đặt'}.`
    );
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = fullNameInput.trim();
    if (!cleanName) {
      setFormError('Vui lòng nhập họ và tên học viên.');
      return;
    }
    if (!joinedDateInput) {
      setFormError('Vui lòng nhập ngày tham gia hợp lệ (dd/mm/yyyy).');
      return;
    }
    const parsedStt = Math.max(1, Number(sttInput) || nextStt);
    const todayIso = getTodayIsoLocal();

    const wasActive = editingMember ? editingMember.isActive !== false : false;
    const saved: Member = {
      id:
        editingMember?.id ??
        `m-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      stt: parsedStt,
      fullName: cleanName,
      group: groupInput,
      role: roleInput,
      status: editingMember
        ? isActiveInput && editingMember.status === 'inactive'
          ? 'active'
          : editingMember.status
        : isActiveInput
          ? 'active'
          : 'inactive',
      joinedDate: joinedDateInput || editingMember?.joinedDate || todayIso,
      inactiveDate: editingMember
        ? isActiveInput && editingMember.status === 'inactive'
          ? undefined
          : editingMember.inactiveDate
        : isActiveInput
          ? undefined
          : todayIso,
      finalGoal: goalInput,
      isActive: isActiveInput,
      avatarUrl: avatarUrlInput.trim(),
    };

    onSaveMember(saved);
    setIsFormOpen(false);
    onNotify(
      editingMember
        ? `Đã cập nhật thành viên ${saved.fullName}.`
        : `Đã thêm ${saved.fullName} vào ${getGroupDisplayName(saved.group, groupNames)} và tự động thêm vào tuần hiện tại.`
    );

    if (editingMember && wasActive && !isActiveInput) {
      maybePromptDeleteZeroKmWeek(saved);
    }
  };

  const handleConfirmDeleteMember = () => {
    if (!deletingMember) return;
    onDeleteMember(deletingMember.id);
    onNotify(`Đã xóa thành viên ${deletingMember.fullName}.`, 'info');
    setDeletingMember(null);
  };

  const handleConfirmRemoveFromCurrentWeek = async () => {
    if (!pausePrompt) return;
    try {
      await onDeleteRecordFromWeek(
        pausePrompt.latestWeek.id,
        pausePrompt.member.id
      );
      onNotify(
        `Đã xóa ${pausePrompt.member.fullName} khỏi ${pausePrompt.latestWeek.title} (bảo toàn lịch sử các tuần trước).`,
        'info'
      );
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : 'Không thể xóa bản ghi khỏi tuần hiện tại.',
        'info'
      );
    } finally {
      setPausePrompt(null);
    }
  };

  const handleExportExcelForWeek = (week: PtWeek) => {
    const count = exportPtWeekToExcel({
      week,
      members,
      allRecords: ptRecords,
      cohortName,
      groupNames,
    });
    onNotify(`Đã xuất Excel Thể Chất ${week.title} (${count} học viên).`);
  };

  const handleSyncWeek = async (weekId: string) => {
    if (syncingWeekId) return;
    setSyncingWeekId(weekId);
    try {
      await onSyncMembers(weekId);
    } finally {
      setSyncingWeekId(null);
    }
  };

  const handleConfirmDeletePtWeek = async () => {
    if (!confirmDeletingWeek || deletingWeekLoading) return;
    setDeletingWeekLoading(true);
    try {
      const targetTitle = confirmDeletingWeek.title;
      await onDeleteWeek(confirmDeletingWeek.id);
      setConfirmDeletingWeek(null);
      onNotify(`Đã xóa ${targetTitle} khỏi danh sách tuần thể chất.`, 'info');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Không thể xóa tuần thể chất.',
        'info'
      );
    } finally {
      setDeletingWeekLoading(false);
    }
  };

  const previewMemberId = editingMember?.id ?? `pt-preview-${sttInput}`;

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <section className="rounded-2xl bg-surface border border-slate-200 shadow-soft p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-teal-700">
            {canManageClass
              ? 'Quản trị lớp học & Rèn luyện thể chất'
              : 'Quản lý nhóm phụ trách'}
          </p>
          <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 mt-1 tracking-tight">
            {canManageClass
              ? 'Quản Lý Lớp & Thể Chất'
              : `Quản Lý ${
                  lockedGroup
                    ? getGroupDisplayName(lockedGroup, groupNames)
                    : 'Nhóm'
                } & Đề Xuất Vinh Danh Thể Chất`}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5 tabular-nums">
            {canManageClass
              ? `${activeCount} đang tập / ${members.length} tổng thành viên (dùng chung danh sách lớp) • ${ptWeeks.length} tuần thể chất.`
              : 'Đề xuất các học viên rèn luyện tiêu biểu của nhóm trong tuần để Ban Thể Chất xét duyệt vinh danh.'}
          </p>
        </div>

        {canManageClass && (
          <button
            type="button"
            onClick={openAddModal}
            className="h-10 px-4 rounded-xl bg-[#177B82] hover:bg-[#126268] text-white font-bold text-sm inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
          >
            <Plus className="w-4 h-4" strokeWidth={1.75} />
            <span>Thêm thành viên</span>
          </button>
        )}
      </section>

      {/* 1. Duyệt Đề Xuất Vinh Danh Thể Chất (Luôn nằm đầu trang — ưu tiên người được đề xuất lên hàng đầu!) */}
      <PtHonorManagerSection
        ptWeeks={ptWeeks}
        selectedWeekId={selectedWeekId}
        onSelectWeek={onSelectWeek}
        members={members}
        ptRecords={ptRecords}
        groupNames={groupNames}
        cohortName={cohortName}
        authLevel={authLevel}
        lockedGroup={lockedGroup}
        onSaveRecord={onSavePtRecord}
        onPatchRecord={onPatchPtRecord}
        onSelectMember={onSelectMember}
        onNotify={onNotify}
      />

      {canManageClass && (
        <>
          {/* 2. Quản Lý Thành Viên & Mục Tiêu Thể Chất (Đầy đủ Thêm / Sửa / Xóa / Avatar / Mục tiêu) */}
          <section className="rounded-2xl bg-surface border border-slate-200 shadow-soft p-4 sm:p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight tabular-nums">
                  Danh sách thành viên &amp; Mục tiêu ({filteredMembers.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Thêm/sửa/xóa học viên, cập nhật ảnh đại diện vui, vai trò và mục tiêu chạy cuối khóa (5km – 21km)
                </p>
              </div>

              {/* Filters */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 sm:flex-initial sm:w-52">
                  <Search
                    className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                    strokeWidth={1.75}
                  />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Tìm tên hoặc vai trò..."
                    className="w-full h-10 pl-9 pr-3 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900"
                  />
                </div>

                <select
                  aria-label="Lọc nhóm"
                  value={groupFilter}
                  onChange={(e) =>
                    setGroupFilter(e.target.value as 'ALL' | GroupId)
                  }
                  className="h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm font-bold text-slate-800"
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

                <select
                  aria-label="Lọc mục tiêu cuối khóa"
                  value={goalFilter}
                  onChange={(e) =>
                    setGoalFilter(
                      e.target.value as 'ALL' | FinalGoal | 'UNSET'
                    )
                  }
                  className="h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm font-bold text-slate-800"
                >
                  <option value="ALL">Mọi mục tiêu</option>
                  <option value="UNSET">Chưa đặt mục tiêu</option>
                  {FINAL_GOAL_OPTIONS.filter(Boolean).map((g) => (
                    <option key={g} value={g}>
                      Mục tiêu {g}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Lọc trạng thái tập"
                  value={activeFilter}
                  onChange={(e) =>
                    setActiveFilter(
                      e.target.value as 'ALL' | 'active' | 'inactive'
                    )
                  }
                  className="h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm font-bold text-slate-800"
                >
                  <option value="ALL">Mọi trạng thái</option>
                  <option value="active">Đang tập</option>
                  <option value="inactive">Tạm nghỉ</option>
                </select>
              </div>
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block rounded-xl border border-slate-200 overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-600">
                    <th className="py-3 px-3 w-14 text-center">STT</th>
                    <th className="py-3 px-3">Họ và Tên</th>
                    <th className="py-3 px-3">Nhóm &amp; Vai trò</th>
                    <th className="py-3 px-3 w-40">Mục tiêu cuối khóa</th>
                    <th className="py-3 px-3 w-36">Trạng thái</th>
                    <th className="py-3 px-3 w-52 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredMembers.map((member) => {
                    const isActive = member.isActive !== false;
                    return (
                      <tr
                        key={member.id}
                        className={`${getPtGroupLeftBorder(member.group)} ${
                          isActive
                            ? 'bg-surface hover:bg-slate-50/70'
                            : 'bg-slate-50/70 opacity-75'
                        }`}
                      >
                        <td className="py-3 px-3 text-center font-bold text-slate-500 tabular-nums">
                          {member.stt}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2.5">
                            <MemberFunAvatar
                              memberId={member.id}
                              fullName={member.fullName}
                              avatarUrl={member.avatarUrl}
                              sizeClass="w-8 h-8"
                              ringClass="ring-2 ring-slate-200"
                            />
                            <div>
                              <button
                                type="button"
                                onClick={() => onSelectMember(member)}
                                className="font-bold text-slate-900 hover:text-teal-700 hover:underline text-left block"
                              >
                                {member.fullName}
                              </button>
                              <span className="text-[11px] text-slate-500 tabular-nums">
                                Vào lớp: {formatDateVN(member.joinedDate)}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex flex-col items-start gap-1">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${getPtGroupPill(member.group)}`}
                            >
                              {getGroupDisplayName(member.group, groupNames)}
                            </span>
                            <span className="text-xs text-slate-600">
                              {member.role}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <select
                            aria-label={`Mục tiêu cuối khóa ${member.fullName}`}
                            value={member.finalGoal ?? ''}
                            onChange={(e) =>
                              handleQuickGoalChange(
                                member,
                                e.target.value as FinalGoal
                              )
                            }
                            className="h-9 px-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 tabular-nums"
                          >
                            <option value="">— Chưa đặt —</option>
                            {FINAL_GOAL_OPTIONS.filter(Boolean).map((g) => (
                              <option key={g} value={g}>
                                {g}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3 px-3">
                          {isActive ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-teal-50 text-teal-800 border border-teal-200">
                              <UserCheck className="w-3.5 h-3.5" strokeWidth={1.75} />
                              <span>Đang tập</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-200 text-slate-700 border border-slate-300">
                              <UserMinus className="w-3.5 h-3.5" strokeWidth={1.75} />
                              <span>Tạm nghỉ</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(member)}
                              className="tap-compact h-8 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs inline-flex items-center gap-1"
                            >
                              <Edit3 className="w-3.5 h-3.5" strokeWidth={1.75} />
                              <span>Sửa</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleActive(member)}
                              className={`tap-compact h-8 px-2.5 rounded-lg font-bold text-xs border ${
                                isActive
                                  ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-200'
                                  : 'bg-teal-50 hover:bg-teal-100 text-teal-800 border-teal-200'
                              }`}
                            >
                              {isActive ? 'Tạm nghỉ' : 'Tập lại'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingMember(member)}
                              aria-label={`Xóa ${member.fullName}`}
                              className="tap-compact h-8 px-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs inline-flex items-center"
                            >
                              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden space-y-2.5">
              {filteredMembers.map((member) => {
                const isActive = member.isActive !== false;
                return (
                  <div
                    key={member.id}
                    className={`rounded-xl bg-slate-50/50 border border-slate-200 ${getPtGroupLeftBorder(member.group)} p-3.5 space-y-2.5 ${
                      !isActive ? 'opacity-80' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <MemberFunAvatar
                          memberId={member.id}
                          fullName={member.fullName}
                          avatarUrl={member.avatarUrl}
                          sizeClass="w-9 h-9"
                          ringClass="ring-2 ring-slate-200"
                        />
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => onSelectMember(member)}
                            className="font-bold text-slate-900 text-sm truncate block text-left"
                          >
                            <span className="text-slate-400 mr-1 tabular-nums">
                              #{member.stt}
                            </span>
                            {member.fullName}
                          </button>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${getPtGroupPill(member.group)}`}
                            >
                              {getGroupDisplayName(member.group, groupNames)}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {member.role}
                            </span>
                          </div>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                          isActive
                            ? 'bg-teal-50 text-teal-800 border-teal-200'
                            : 'bg-slate-200 text-slate-700 border-slate-300'
                        }`}
                      >
                        {isActive ? 'Đang tập' : 'Tạm nghỉ'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-600 inline-flex items-center gap-1">
                        <Target className="w-3.5 h-3.5 text-teal-600" strokeWidth={1.75} />
                        <span>Mục tiêu:</span>
                      </span>
                      <select
                        value={member.finalGoal ?? ''}
                        onChange={(e) =>
                          handleQuickGoalChange(
                            member,
                            e.target.value as FinalGoal
                          )
                        }
                        className="h-9 px-2.5 rounded-lg bg-surface border border-slate-200 text-xs font-bold text-slate-800"
                      >
                        <option value="">Chưa đặt</option>
                        {FINAL_GOAL_OPTIONS.filter(Boolean).map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t border-slate-200">
                      <button
                        type="button"
                        onClick={() => openEditModal(member)}
                        className="flex-1 h-9 rounded-xl bg-surface border border-slate-200 text-slate-800 font-bold text-xs inline-flex items-center justify-center gap-1"
                      >
                        <Edit3 className="w-3.5 h-3.5" strokeWidth={1.75} />
                        <span>Sửa</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleActive(member)}
                        className={`flex-1 h-9 rounded-xl border font-bold text-xs ${
                          isActive
                            ? 'bg-amber-50 border-amber-200 text-amber-900'
                            : 'bg-teal-50 border-teal-200 text-teal-800'
                        }`}
                      >
                        {isActive ? 'Tạm nghỉ' : 'Tập lại'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingMember(member)}
                        aria-label={`Xóa ${member.fullName}`}
                        className="h-9 px-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold text-xs inline-flex items-center justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 3. Quản Lý Tuần Thể Chất & Xuất Báo Cáo Excel */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <section className="xl:col-span-7 bg-surface rounded-2xl border border-slate-200 shadow-soft p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
                    Quản Lý Tuần Thể Chất ({orderedWeeks.length})
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Chu kỳ mặc định Thứ 6 → Thứ 5 tuần kế tiếp, có thể sửa ngày hoặc đồng bộ thành viên mới bất cứ lúc nào
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenCreateWeek}
                  className="tap-compact h-9 px-3.5 rounded-xl bg-[#177B82] hover:bg-[#126268] text-white font-bold text-xs inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" strokeWidth={1.75} />
                  <span>Tạo tuần mới</span>
                </button>
              </div>

              {orderedWeeks.length === 0 ? (
                <div className="rounded-xl bg-slate-50 border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500">
                  Chưa có tuần thể chất nào. Bấm "Tạo tuần mới" để bắt đầu.
                </div>
              ) : (
                <div className="space-y-2">
                  {[...orderedWeeks].reverse().map((w) => {
                    const isSelected = currentWeek?.id === w.id;
                    const recCount = ptRecords.filter(
                      (r) => r.weekId === w.id
                    ).length;
                    return (
                      <div
                        key={w.id}
                        className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2.5 ${
                          isSelected
                            ? 'bg-teal-50/50 border-teal-300'
                            : 'bg-slate-50/60 border-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Calendar
                            className="w-4 h-4 text-teal-700 shrink-0"
                            strokeWidth={1.75}
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                              <span>{w.title}</span>
                              {isSelected && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#177B82] text-white">
                                  Đang chọn
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500 tabular-nums">
                              {formatShortDateVN(w.startDate)} –{' '}
                              {formatDateVN(w.endDate)} • {recCount} học viên
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenEditWeek(w)}
                            className="tap-compact h-8 px-2.5 rounded-lg bg-surface hover:bg-slate-100 border border-slate-200 text-slate-700 font-bold text-xs inline-flex items-center gap-1"
                          >
                            <Edit3 className="w-3.5 h-3.5" strokeWidth={1.75} />
                            <span>Sửa ngày</span>
                          </button>
                          <button
                            type="button"
                            disabled={syncingWeekId === w.id}
                            onClick={() => void handleSyncWeek(w.id)}
                            className="tap-compact h-8 px-2.5 rounded-lg bg-surface hover:bg-slate-100 border border-slate-200 text-slate-700 font-bold text-xs inline-flex items-center gap-1 disabled:opacity-60"
                          >
                            <RefreshCw
                              className={`w-3.5 h-3.5 ${
                                syncingWeekId === w.id ? 'animate-spin' : ''
                              }`}
                              strokeWidth={1.75}
                            />
                            <span>Đồng bộ HV</span>
                          </button>
                          {canDeleteWeek && (
                            <button
                              type="button"
                              onClick={() => setConfirmDeletingWeek(w)}
                              aria-label={`Xóa ${w.title}`}
                              className="tap-compact h-8 px-2.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold text-xs inline-flex items-center gap-1 transition-colors"
                            >
                              <Trash2
                                className="w-3.5 h-3.5"
                                strokeWidth={1.75}
                              />
                              <span>Xóa</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Xuất Excel Thể Chất */}
            <section className="xl:col-span-5 bg-surface rounded-2xl border border-slate-200 shadow-soft p-4 sm:p-5 space-y-4">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
                  Xuất Báo Cáo Thể Chất (.xlsx)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Xuất đầy đủ 7 ngày chạy/đạp, tổng nhóm, kết quả đánh giá và danh sách vinh danh
                </p>
              </div>

              {currentWeek ? (
                <>
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600 tabular-nums">
                    Tuần đang chọn xuất:{' '}
                    <strong className="text-slate-900">
                      {currentWeek.title}
                    </strong>{' '}
                    ({formatShortDateVN(currentWeek.startDate)} –{' '}
                    {formatDateVN(currentWeek.endDate)}).
                  </div>

                  <button
                    type="button"
                    onClick={() => handleExportExcelForWeek(currentWeek)}
                    className="w-full h-11 inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-[#177B82] hover:bg-[#126268] text-white font-bold text-sm transition-colors"
                  >
                    <FileSpreadsheet className="w-4 h-4" strokeWidth={1.75} />
                    <span>Xuất Excel {currentWeek.title} (.xlsx)</span>
                  </button>
                </>
              ) : (
                <p className="text-xs text-slate-500">
                  Cần có ít nhất 1 tuần thể chất để xuất báo cáo.
                </p>
              )}
            </section>
          </div>

          {/* 4. Cài Đặt Hệ Thống & Hiển Thị Ban Thể Chất (Admin & Ban Thể Chất) */}
          <PtSettingsView
            uiSettings={uiSettings}
            members={members}
            accounts={accounts}
            isAdmin={isAdmin}
            embedded
            onSavePtSettings={onSavePtSystemSettings}
            onSaveUiSettings={onSaveUiSettings}
            onTogglePhysicalPrevHonors={onTogglePhysicalPrevHonors}
            onJumpToAccountAdmin={onJumpToAccountAdmin}
            onNotify={onNotify}
          />
        </>
      )}

      {/* Modal Thêm / Sửa Thành Viên (Portal z-[90]) */}
      {isFormOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[90] bg-black/60 dark:bg-black/75 flex items-center justify-center p-3 sm:p-4 overflow-hidden"
            role="dialog"
            aria-modal="true"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setIsFormOpen(false);
            }}
          >
            <div
              className="bg-surface border border-slate-200 rounded-2xl shadow-elevated w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden"
              onMouseDown={(e) => e.stopPropagation()}
            >
              <div className="shrink-0 px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                  {editingMember
                    ? 'Cập Nhật Thành Viên'
                    : 'Thêm Thành Viên Mới'}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  aria-label="Đóng"
                  className="tap-compact h-8 px-2.5 rounded-xl bg-surface border border-slate-300 text-slate-600 hover:bg-rose-50 hover:text-rose-700 font-bold text-xs inline-flex items-center gap-1"
                >
                  <X className="w-4 h-4" />
                  <span>Đóng</span>
                </button>
              </div>

              <form
                onSubmit={handleSubmitForm}
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4"
              >
                {/* Ảnh đại diện vui */}
                <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <MemberFunAvatar
                        memberId={previewMemberId}
                        fullName={fullNameInput || 'Học viên'}
                        avatarUrl={avatarUrlInput}
                        sizeClass="w-12 h-12"
                        ringClass="ring-2 ring-amber-400"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-slate-900">
                          Ảnh đại diện vui
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Tải ảnh từ máy hoặc chọn nhanh 1 trong 12 biểu cảm
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handleAvatarFileChange(e)}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={uploadingAvatar}
                        onClick={() => fileInputRef.current?.click()}
                        className="tap-compact h-8 px-2.5 rounded-lg bg-[#177B82] hover:bg-[#126268] text-white font-bold text-xs inline-flex items-center gap-1"
                      >
                        <Upload className="w-3.5 h-3.5" strokeWidth={1.75} />
                        <span>
                          {uploadingAvatar ? 'Đang tải...' : 'Tải ảnh'}
                        </span>
                      </button>
                      {avatarUrlInput && (
                        <button
                          type="button"
                          onClick={() => setAvatarUrlInput('')}
                          title="Về biểu cảm mặc định"
                          className="tap-compact h-8 px-2 rounded-lg bg-surface border border-slate-200 text-slate-600 hover:text-rose-700"
                        >
                          <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-6 gap-1.5">
                    {FUN_AVATAR_PRESETS.map((preset) => {
                      const selected = avatarUrlInput === `preset:${preset.id}`;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            setAvatarUrlInput(`preset:${preset.id}`)
                          }
                          title={preset.label}
                          className={`tap-compact p-1 rounded-xl border flex items-center justify-center ${
                            selected
                              ? 'bg-amber-100 border-amber-500 ring-1 ring-amber-400'
                              : 'bg-surface border-slate-200 hover:border-amber-300'
                          }`}
                        >
                          <MemberFunAvatar
                            memberId={previewMemberId}
                            fullName={preset.label}
                            forcePreset={preset.id}
                            sizeClass="w-8 h-8"
                            ringClass="ring-1 ring-slate-200"
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="pt-mem-name"
                    className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
                  >
                    Họ và Tên *
                  </label>
                  <input
                    id="pt-mem-name"
                    type="text"
                    value={fullNameInput}
                    onChange={(e) => {
                      setFullNameInput(e.target.value);
                      if (formError) setFormError('');
                    }}
                    placeholder="Nguyễn Văn An"
                    autoFocus
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-900"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="pt-mem-stt"
                      className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
                    >
                      STT
                    </label>
                    <input
                      id="pt-mem-stt"
                      type="number"
                      min={1}
                      value={sttInput}
                      onChange={(e) => setSttInput(Number(e.target.value))}
                      className="w-full h-11 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-bold text-slate-900 tabular-nums"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pt-mem-group"
                      className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
                    >
                      Nhóm
                    </label>
                    <select
                      id="pt-mem-group"
                      value={groupInput}
                      onChange={(e) => setGroupInput(e.target.value as GroupId)}
                      className="w-full h-11 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-bold text-slate-900"
                    >
                      {activeGroupIds.map((g) => (
                        <option key={g} value={g}>
                          {getGroupDisplayName(g, groupNames)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="pt-mem-role"
                      className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
                    >
                      Vai trò trong lớp
                    </label>
                    <select
                      id="pt-mem-role"
                      value={roleInput}
                      onChange={(e) =>
                        setRoleInput(e.target.value as MemberRole)
                      }
                      className="w-full h-11 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-bold text-slate-900"
                    >
                      {ROLE_OPTIONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="pt-mem-joined"
                      className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
                    >
                      Ngày tham gia
                    </label>
                    <SmartDateInput
                      id="pt-mem-joined"
                      accent="teal"
                      value={joinedDateInput}
                      onChange={(nextIso) => {
                        setJoinedDateInput(nextIso);
                        if (formError) setFormError('');
                      }}
                      presets={(() => {
                        const todayIso = getTodayIsoLocal();
                        const list = [
                          {
                            label: `Hôm nay (${formatShortDateVN(todayIso)})`,
                            value: todayIso,
                          },
                        ];
                        if (
                          currentWeek?.startDate &&
                          currentWeek.startDate !== todayIso
                        ) {
                          list.push({
                            label: `Đầu tuần (${formatShortDateVN(currentWeek.startDate)})`,
                            value: currentWeek.startDate,
                          });
                        }
                        return list;
                      })()}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="pt-mem-goal"
                      className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
                    >
                      Mục tiêu cuối khóa
                    </label>
                    <select
                      id="pt-mem-goal"
                      value={goalInput}
                      onChange={(e) =>
                        setGoalInput(e.target.value as FinalGoal)
                      }
                      className="w-full h-11 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-bold text-slate-900"
                    >
                      <option value="">Chưa đặt</option>
                      {FINAL_GOAL_OPTIONS.filter(Boolean).map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <span className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                      Trạng thái Thể Chất
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setIsActiveInput(true)}
                        className={`h-11 rounded-xl border text-xs font-bold ${
                          isActiveInput
                            ? 'bg-[#177B82] border-[#177B82] text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-700'
                        }`}
                      >
                        Đang tập
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsActiveInput(false)}
                        className={`h-11 rounded-xl border text-xs font-bold ${
                          !isActiveInput
                            ? 'bg-ink border-ink text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-700'
                        }`}
                      >
                        Tạm nghỉ
                      </button>
                    </div>
                  </div>
                </div>

                {formError && (
                  <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                    {formError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setIsFormOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-300 bg-surface text-slate-700 font-bold text-sm"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#177B82] hover:bg-[#126268] text-white font-bold text-sm"
                  >
                    <Check className="w-4 h-4" strokeWidth={1.75} />
                    <span>
                      {editingMember ? 'Lưu thay đổi' : 'Thêm vào lớp'}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Modal Xác Nhận Xóa Thành Viên (Portal z-[90]) */}
      {deletingMember &&
        createPortal(
          <div
            className="fixed inset-0 z-[90] bg-black/60 dark:bg-black/75 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setDeletingMember(null);
            }}
          >
            <div
              className="bg-surface border border-slate-200 rounded-2xl shadow-elevated w-full max-w-md p-5 sm:p-6 space-y-4"
              onMouseDown={(e) => e.stopPropagation()}
            >
              <h3 className="text-lg font-extrabold text-slate-900">
                Xác nhận xóa thành viên?
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Bạn có chắc chắn muốn xóa{' '}
                <strong className="text-slate-900">
                  {deletingMember.fullName}
                </strong>{' '}
                khỏi{' '}
                {getGroupDisplayName(deletingMember.group, groupNames)}? Các dữ
                liệu gắn với học viên này sẽ được dọn dẹp theo danh sách chung
                của lớp.
              </p>
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setDeletingMember(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-surface text-slate-700 font-bold text-sm"
                >
                  Giữ lại
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteMember}
                  className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm"
                >
                  Xóa thành viên
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Modal Xác Nhận Xóa Tuần Thể Chất (Portal z-[90]) */}
      {confirmDeletingWeek &&
        createPortal(
          <div
            className="fixed inset-0 z-[90] bg-black/60 dark:bg-black/75 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-delete-pt-week-title"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && !deletingWeekLoading) {
                setConfirmDeletingWeek(null);
              }
            }}
          >
            {(() => {
              const weekRecords = ptRecords.filter(
                (r) => r.weekId === confirmDeletingWeek.id
              );
              const recordedCount = weekRecords.filter(
                (r) =>
                  r.totalKm > 0 ||
                  r.nominationStatus !== 'none' ||
                  (r.status !== 'Chưa đạt' && r.status !== 'Chưa chấm') ||
                  r.note.trim().length > 0
              ).length;

              return (
                <div
                  className="bg-surface border border-slate-200 rounded-2xl shadow-elevated w-full max-w-md p-5 sm:p-6 space-y-4 text-slate-900"
                  onMouseDown={(e) => e.stopPropagation()}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center shrink-0">
                        <AlertTriangle
                          className="w-5 h-5"
                          strokeWidth={1.85}
                        />
                      </div>
                      <div>
                        <h3
                          id="confirm-delete-pt-week-title"
                          className="text-base sm:text-lg font-extrabold text-slate-900"
                        >
                          Xác nhận xóa {confirmDeletingWeek.title}?
                        </h3>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {formatDateVN(confirmDeletingWeek.startDate)} –{' '}
                          {formatDateVN(confirmDeletingWeek.endDate)} •{' '}
                          {weekRecords.length} học viên trong danh sách
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={deletingWeekLoading}
                      onClick={() => setConfirmDeletingWeek(null)}
                      aria-label="Đóng"
                      className="tap-compact p-1.5 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {recordedCount > 0 ? (
                    <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs sm:text-sm text-rose-900 leading-relaxed tabular-nums">
                      <strong>Cảnh báo mất dữ liệu:</strong> Tuần này đã có{' '}
                      <strong>
                        {recordedCount} học viên nhập KM / đánh giá / đề xuất vinh danh
                      </strong>
                      . Khi xóa tuần, toàn bộ số liệu của{' '}
                      <strong>{confirmDeletingWeek.title}</strong> sẽ bị xóa vĩnh viễn.
                    </div>
                  ) : (
                    <div className="rounded-xl bg-teal-50/70 border border-teal-200 p-3.5 text-xs sm:text-sm text-teal-900 leading-relaxed">
                      <strong>An toàn để xóa:</strong>{' '}
                      {confirmDeletingWeek.title} hiện{' '}
                      <strong>chưa có học viên nào nhập KM hay đánh giá</strong>{' '}
                      (0 bản ghi có số liệu). Bạn có thể yên tâm xóa nếu vừa tạo nhầm tuần.
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200">
                    <button
                      type="button"
                      disabled={deletingWeekLoading}
                      onClick={() => setConfirmDeletingWeek(null)}
                      className="px-4 py-2.5 rounded-xl border border-slate-300 bg-surface hover:bg-slate-50 text-slate-700 font-bold text-xs sm:text-sm"
                    >
                      Giữ lại tuần
                    </button>
                    <button
                      type="button"
                      disabled={deletingWeekLoading}
                      onClick={() => void handleConfirmDeletePtWeek()}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#B53649] hover:bg-[#962B3C] disabled:opacity-60 text-white font-bold text-xs sm:text-sm transition-colors"
                    >
                      <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                      <span>
                        {deletingWeekLoading
                          ? 'Đang xóa...'
                          : `Xác nhận xóa ${confirmDeletingWeek.title}`}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>,
          document.body
        )}

      {/* Modal Hỏi Xác Nhận Xóa khỏi Tuần Hiện Tại khi Tạm nghỉ với 0 km */}
      {pausePrompt &&
        createPortal(
          <div
            className="fixed inset-0 z-[90] bg-black/60 dark:bg-black/75 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="bg-surface border border-slate-200 rounded-2xl shadow-elevated w-full max-w-md p-5 sm:p-6 space-y-4">
              <h3 className="text-lg font-extrabold text-slate-900">
                Xử lý bản ghi tuần hiện tại?
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Học viên{' '}
                <strong className="text-slate-900">
                  {pausePrompt.member.fullName}
                </strong>{' '}
                đã được chuyển sang trạng thái <strong>Tạm nghỉ</strong> và hiện
                đang có <strong>0 km</strong> trong{' '}
                <strong>{pausePrompt.latestWeek.title}</strong>. Bạn có muốn xóa
                khỏi tuần hiện tại hay giữ nguyên? (Lịch sử các tuần cũ luôn được
                bảo toàn).
              </p>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setPausePrompt(null)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 bg-surface text-slate-700 font-bold text-xs sm:text-sm"
                >
                  Giữ nguyên trong tuần này
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmRemoveFromCurrentWeek()}
                  className="px-4 py-2.5 rounded-xl bg-[#B53649] hover:bg-[#962B3C] text-white font-bold text-xs sm:text-sm"
                >
                  Xóa khỏi {pausePrompt.latestWeek.title}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
