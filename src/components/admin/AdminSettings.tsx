import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Check,
  ClipboardCopy,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  AccountRole,
  AuthLevel,
  ClassBackupSnapshot,
  DailyLog,
  getGroupDisplayName,
  getGroupIds,
  getGroupSheetName,
  getGroupVisualMeta,
  GroupId,
  LearningHonorRecord,
  Member,
  MemberStatus,
  PtNominationStatus,
  UiSettings,
  UserAccount,
  WeekConfig,
} from '../../types';
import {
  formatDateVN,
  formatShortDateVN,
  getTodayIsoLocal,
} from '../../utils/analytics';
import {
  canDeleteLearningWeek,
  getRoleStandardLabel,
} from '../../utils/auth';
import {
  copyTextToClipboard,
  copyWeekSummaryForGoogleSheets,
  exportWeekToExcel,
} from '../../utils/excelExport';
import { BackupRestoreSection } from './BackupRestoreSection';
import { LearningHonorManagerSection } from './LearningHonorManagerSection';
import { MemberFormModal } from './MemberFormModal';
import { UiSettingsSection } from './UiSettingsSection';
import { WeekManagerSection } from './WeekManagerSection';
import { MemberFunAvatar } from '../common/MemberFunAvatar';

interface AdminSettingsProps {
  members: Member[];
  weeks: WeekConfig[];
  logs: DailyLog[];
  learningHonors?: LearningHonorRecord[];
  accounts: UserAccount[];
  uiSettings: UiSettings;
  selectedWeek: number;
  authLevel: AuthLevel;
  lockedGroup: GroupId | null;
  isAdmin: boolean;
  onSelectWeek: (weekNumber: number) => void;
  onUpsertLearningHonor: (input: {
    weekNumber: number;
    memberId: string;
    nominationStatus: PtNominationStatus;
    reason?: string;
  }) => Promise<void>;
  onSaveMember: (member: Member) => void;
  onDeleteMember: (memberId: string) => void;
  onSaveWeek: (week: WeekConfig) => void;
  onDeleteWeek: (weekNumber: number) => Promise<void>;
  ptWeekCount?: number;
  ptRecordCount?: number;
  onExportBackup?: () => Promise<ClassBackupSnapshot>;
  onRestoreBackup?: (snapshot: ClassBackupSnapshot) => Promise<void>;
  onUpdateAccountDetails: (
    accountId: string,
    updates: { displayName: string; newPassword?: string }
  ) => Promise<void>;
  onCreateAccount?: (input: {
    username: string;
    password: string;
    displayName: string;
    role: AccountRole;
    assignedGroup: GroupId | null;
  }) => Promise<void>;
  onDeleteAccount?: (accountId: string) => Promise<void>;
  onSaveUiSettings: (settings: UiSettings) => void;
  onNotify: (text: string, tone?: 'success' | 'info') => void;
}

export const AdminSettings: React.FC<AdminSettingsProps> = ({
  members,
  weeks,
  logs,
  learningHonors = [],
  accounts,
  uiSettings,
  selectedWeek,
  authLevel,
  lockedGroup,
  isAdmin,
  onSelectWeek,
  onUpsertLearningHonor,
  onSaveMember,
  onDeleteMember,
  onSaveWeek,
  onDeleteWeek,
  ptWeekCount = 0,
  ptRecordCount = 0,
  onExportBackup,
  onRestoreBackup,
  onUpdateAccountDetails,
  onCreateAccount,
  onDeleteAccount,
  onSaveUiSettings,
  onNotify,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [groupFilter, setGroupFilter] = useState<'ALL' | GroupId>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | MemberStatus>('ALL');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [deletingMember, setDeletingMember] = useState<Member | null>(null);
  const [deletingAccount, setDeletingAccount] = useState<UserAccount | null>(
    null
  );

  // State quản lý & chỉnh sửa chi tiết tài khoản (Phương án A: bcrypt 1 chiều)
  const [showNewPwdInput, setShowNewPwdInput] = useState(false);
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [editDisplayNameInput, setEditDisplayNameInput] = useState('');
  const [editPasswordInput, setEditPasswordInput] = useState('');
  const [savingAccountId, setSavingAccountId] = useState<string | null>(null);

  useEffect(() => {
    if (!deletingMember && !deletingAccount) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (deletingAccount && savingAccountId !== deletingAccount.id) {
        setDeletingAccount(null);
      } else if (deletingMember) {
        setDeletingMember(null);
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [deletingMember, deletingAccount, savingAccountId]);

  const [newAccUsername, setNewAccUsername] = useState('');
  const [newAccDisplayName, setNewAccDisplayName] = useState('');
  const [newAccPassword, setNewAccPassword] = useState('');
  const [newAccRole, setNewAccRole] = useState<AccountRole>('banthechat');
  const [newAccGroup, setNewAccGroup] = useState<GroupId>('G1');
  const [creatingAccount, setCreatingAccount] = useState(false);

  const activeGroupIds = useMemo(
    () =>
      getGroupIds(
        uiSettings.groupNames,
        members.map((m) => m.group)
      ),
    [uiSettings.groupNames, members]
  );

  useEffect(() => {
    if (activeGroupIds.length > 0 && !activeGroupIds.includes(newAccGroup)) {
      setNewAccGroup(activeGroupIds[0]);
    }
  }, [activeGroupIds, newAccGroup]);

  useEffect(() => {
    if (groupFilter !== 'ALL' && !activeGroupIds.includes(groupFilter)) {
      setGroupFilter('ALL');
    }
  }, [activeGroupIds, groupFilter]);

  const generateStrongPasscode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = new Uint8Array(6);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < 6; i += 1) bytes[i] = Math.floor(Math.random() * 256);
    }
    let code = '';
    for (let i = 0; i < 6; i += 1) {
      code += chars[bytes[i] % chars.length];
    }
    return `NS-${code}`;
  };

  const currentWeek = useMemo(
    () => weeks.find((w) => w.weekNumber === selectedWeek) ?? weeks[0],
    [weeks, selectedWeek]
  );

  const activeCount = useMemo(
    () => members.filter((m) => m.status === 'active').length,
    [members]
  );

  const filteredMembers = useMemo(() => {
    const normalizedQuery = searchTerm.trim().toLowerCase();
    return members
      .filter((m) => {
        if (groupFilter !== 'ALL' && m.group !== groupFilter) return false;
        if (statusFilter !== 'ALL' && m.status !== statusFilter) return false;
        if (
          normalizedQuery &&
          !m.fullName.toLowerCase().includes(normalizedQuery) &&
          !m.role.toLowerCase().includes(normalizedQuery)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.stt - b.stt);
  }, [members, groupFilter, statusFilter, searchTerm]);

  const nextStt = useMemo(() => {
    return members.reduce((max, m) => Math.max(max, m.stt), 0) + 1;
  }, [members]);

  const handleOpenAddMember = () => {
    setEditingMember(null);
    setIsModalOpen(true);
  };

  const handleOpenEditMember = (member: Member) => {
    setEditingMember(member);
    setIsModalOpen(true);
  };

  const handleConfirmDeleteMember = () => {
    if (!deletingMember) return;
    onDeleteMember(deletingMember.id);
    onNotify(`Đã xóa thành viên ${deletingMember.fullName}.`, 'info');
    setDeletingMember(null);
  };

  const handleExportExcel = () => {
    if (!currentWeek) {
      onNotify('Chưa có tuần học nào để xuất Excel.', 'info');
      return;
    }
    const rowCount = exportWeekToExcel(
      currentWeek,
      members,
      logs,
      uiSettings.groupNames,
      learningHonors
    );
    onNotify(
      `Đã xuất file Excel (.xlsx) ${activeGroupIds.length + 1} sheet cho ${currentWeek.label} (${rowCount} học viên)!`
    );
  };

  const handleCopyGoogleSheets = async () => {
    if (!currentWeek) {
      onNotify('Chưa có tuần học nào để sao chép.', 'info');
      return;
    }
    const ok = await copyWeekSummaryForGoogleSheets(
      currentWeek,
      members,
      logs,
      uiSettings.groupNames,
      learningHonors
    );
    if (ok) {
      onNotify('Đã sao chép! Bạn chỉ cần mở Google Sheets và bấm Ctrl+V');
    } else {
      onNotify('Trình duyệt không hỗ trợ sao chép tự động.', 'info');
    }
  };

  const handleStartEditAccount = (account: UserAccount) => {
    if (!isAdmin) return;
    setEditingAccountId(account.id);
    setEditDisplayNameInput(account.displayName);
    setEditPasswordInput('');
    setShowNewPwdInput(false);
  };

  const handleSaveAccountDetails = async (account: UserAccount) => {
    if (!isAdmin) return;
    const trimmedName = editDisplayNameInput.trim();
    const trimmedPassword = editPasswordInput.trim();

    if (!trimmedName) {
      onNotify('Vui lòng nhập Tên hiển thị cho tài khoản.', 'info');
      return;
    }
    if (trimmedPassword && trimmedPassword.length < 4) {
      onNotify('Mật khẩu mới cần có ít nhất 4 ký tự.', 'info');
      return;
    }

    setSavingAccountId(account.id);
    try {
      await onUpdateAccountDetails(account.id, {
        displayName: trimmedName,
        newPassword: trimmedPassword || undefined,
      });
      setEditingAccountId(null);
      setEditDisplayNameInput('');
      setEditPasswordInput('');
      setShowNewPwdInput(false);
      onNotify(
        trimmedPassword
          ? `Đã đổi mật khẩu mới cho @${account.username} và tự động đăng xuất các thiết bị cũ!`
          : `Đã cập nhật tên hiển thị tài khoản @${account.username} (${trimmedName}).`
      );
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : `Không thể cập nhật tài khoản @${account.username} trên Supabase.`,
        'info'
      );
    } finally {
      setSavingAccountId(null);
    }
  };

  const handleCopyGeneratedPassword = async (pwd: string) => {
    const ok = await copyTextToClipboard(pwd);
    if (ok) {
      onNotify(`Đã sao chép mật khẩu "${pwd}" — hãy dán gửi riêng qua Zalo cho cán sự!`);
    } else {
      onNotify('Không thể sao chép tự động, bạn vui lòng chọn và copy thủ công.', 'info');
    }
  };

  const canManageClass = authLevel === 'admin' || authLevel === 'banhoctap';

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <section className="bg-surface rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
            {canManageClass
              ? 'Quản trị lớp học & Vinh danh'
              : 'Quản lý nhóm phụ trách'}
          </p>
          <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 mt-1 tracking-tight">
            {canManageClass
              ? 'Quản Lý Lớp & Dữ Liệu'
              : `Quản Lý ${
                  lockedGroup
                    ? getGroupDisplayName(lockedGroup, uiSettings.groupNames)
                    : 'Nhóm'
                } & Đề Xuất Vinh Danh`}
          </h1>
          <p className="text-sm text-slate-500 mt-1 tabular-nums">
            {canManageClass
              ? `${activeCount} đang hoạt động / ${members.length} tổng thành viên • ${weeks.length} tuần học • ${logs.length} nhật ký học tập.`
              : 'Đề xuất các học viên tiêu biểu của nhóm trong tuần để Ban Học Tập xét duyệt vinh danh.'}
          </p>
        </div>

        {canManageClass && (
          <button
            type="button"
            onClick={handleOpenAddMember}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm thành viên</span>
          </button>
        )}
      </section>

      {/* 1. Khu vực Đề Xuất & Duyệt Vinh Danh Học Tập (Ngay đầu trang Quản Lý Lớp) */}
      <LearningHonorManagerSection
        weeks={weeks}
        selectedWeek={selectedWeek}
        onSelectWeek={onSelectWeek}
        members={members}
        logs={logs}
        learningHonors={learningHonors}
        groupNames={uiSettings.groupNames}
        cohortName={uiSettings.cohortName || 'Nhân Sinh'}
        authLevel={authLevel}
        lockedGroup={lockedGroup}
        onUpsertHonor={onUpsertLearningHonor}
        onNotify={onNotify}
      />

      {canManageClass && (
        <>
          {/* Member Management Section */}
          <section className="bg-surface rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight tabular-nums">
                Danh sách thành viên ({filteredMembers.length})
              </h2>

          <div className="flex flex-col sm:flex-row flex-wrap gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Tìm theo tên hoặc vai trò..."
                className="w-full sm:w-56 min-h-[42px] pl-10 pr-4 py-2 rounded-xl bg-slate-50 focus:bg-surface border border-slate-200 text-sm text-slate-900"
              />
            </div>

            <select
              aria-label="Lọc theo nhóm"
              value={groupFilter}
              onChange={(e) =>
                setGroupFilter(e.target.value as 'ALL' | GroupId)
              }
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm font-bold text-slate-800"
            >
              <option value="ALL">Tất cả {activeGroupIds.length} nhóm</option>
              {activeGroupIds.map((g) => (
                <option key={g} value={g}>
                  {getGroupDisplayName(g, uiSettings.groupNames)}
                </option>
              ))}
            </select>

            <select
              aria-label="Lọc theo trạng thái"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'ALL' | MemberStatus)
              }
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm font-bold text-slate-800"
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="active">Đang hoạt động</option>
              <option value="inactive">Nghỉ giữa chừng</option>
            </select>
          </div>
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 px-4 w-14">STT</th>
                <th className="py-3.5 px-4">Họ và tên</th>
                <th className="py-3.5 px-4">Nhóm</th>
                <th className="py-3.5 px-4">Vai trò</th>
                <th className="py-3.5 px-4">Trạng thái &amp; Ngày vào</th>
                <th className="py-3.5 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 text-sm">
              {filteredMembers.map((member) => {
                const meta = getGroupVisualMeta(member.group);
                const isInactive = member.status === 'inactive';
                return (
                  <tr
                    key={member.id}
                    className={
                      isInactive
                        ? 'bg-slate-50/80 opacity-80'
                        : 'hover:bg-slate-50/70'
                    }
                  >
                    <td className="py-3.5 px-4 font-bold text-slate-500 tabular-nums">
                      {member.stt}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-slate-900 text-[15px]">
                      <div className="flex items-center gap-2.5">
                        <MemberFunAvatar
                          memberId={member.id}
                          fullName={member.fullName}
                          avatarUrl={member.avatarUrl}
                          sizeClass="w-8 h-8"
                          ringClass="ring-2 ring-slate-200"
                        />
                        <span>{member.fullName}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${meta.badgeBg} ${meta.badgeText} ${meta.badgeBorder}`}
                      >
                        {getGroupDisplayName(
                          member.group,
                          uiSettings.groupNames
                        )}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-700">
                      {member.role}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex flex-col gap-0.5">
                        {isInactive ? (
                          <span className="inline-flex items-center self-start px-2.5 py-0.5 rounded-full bg-slate-200 text-slate-700 text-xs font-bold tabular-nums">
                            Nghỉ từ{' '}
                            {member.inactiveDate
                              ? formatShortDateVN(member.inactiveDate)
                              : '—'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center self-start px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold">
                            Đang hoạt động
                          </span>
                        )}
                        <span className="text-[11px] text-slate-500 tabular-nums">
                          Vào lớp: {formatDateVN(member.joinedDate)}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenEditMember(member)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Sửa</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingMember(member)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Xóa</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile Card List (tối ưu 375px, không tràn ngang) */}
        <div className="md:hidden space-y-3">
          {filteredMembers.map((member) => {
            const meta = getGroupVisualMeta(member.group);
            const isInactive = member.status === 'inactive';
            return (
              <div
                key={member.id}
                className={`rounded-xl border p-4 space-y-3 ${
                  isInactive
                    ? 'border-slate-300 bg-slate-100/70'
                    : 'border-slate-200 bg-slate-50/50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold px-2 py-0.5 rounded-lg bg-slate-200 text-slate-700 tabular-nums">
                        #{member.stt}
                      </span>
                      <h3 className="font-bold text-slate-900 text-base truncate">
                        {member.fullName}
                      </h3>
                    </div>
                    <p className="text-xs font-medium text-slate-500 mt-1 tabular-nums">
                      {member.role} • Vào {formatShortDateVN(member.joinedDate)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 px-2.5 py-0.5 rounded-full text-xs font-bold border ${meta.badgeBg} ${meta.badgeText} ${meta.badgeBorder}`}
                  >
                    {getGroupDisplayName(member.group, uiSettings.groupNames)}
                  </span>
                </div>

                <div>
                  {isInactive ? (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-slate-200 text-slate-700 text-xs font-bold tabular-nums">
                      Nghỉ từ{' '}
                      {member.inactiveDate
                        ? formatDateVN(member.inactiveDate)
                        : '—'}
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold">
                      Đang hoạt động
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-slate-200/80">
                  <button
                    type="button"
                    onClick={() => handleOpenEditMember(member)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-surface border border-slate-200 text-slate-800 font-bold text-xs"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Sửa thông tin</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingMember(member)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold text-xs"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Xóa</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Weeks (Flexible) + Excel & Google Sheets Export Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <WeekManagerSection
          weeks={weeks}
          logs={logs}
          learningHonors={learningHonors}
          selectedWeek={selectedWeek}
          canDeleteWeek={canDeleteLearningWeek(authLevel)}
          onSelectWeek={onSelectWeek}
          onSaveWeek={onSaveWeek}
          onDeleteWeek={onDeleteWeek}
          onNotify={onNotify}
        />

        {/* Excel (.xlsx) Dynamic Sheets + Copy Google Sheets */}
        <section className="xl:col-span-5 bg-surface rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
              Xuất báo cáo &amp; Dữ liệu
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Xuất Excel {activeGroupIds.length + 1} sheet hoặc dán trực tiếp sang Google Sheets
            </p>
          </div>

          {currentWeek ? (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-600 leading-relaxed tabular-nums">
              Tuần đang chọn xuất:{' '}
              <strong className="text-slate-900">{currentWeek.label}</strong> (
              {currentWeek.studyDates.length} buổi học). File Excel gồm{' '}
              {activeGroupIds.length + 1} sheet: <code>Tong_hop_tuan</code>
              {activeGroupIds.map((gId) => (
                <React.Fragment key={gId}>
                  , <code>{getGroupSheetName(gId)}</code>
                </React.Fragment>
              ))}
              .
            </div>
          ) : (
            <div className="rounded-xl bg-slate-50 border border-dashed border-slate-200 p-3.5 text-xs text-slate-500">
              Cần tạo ít nhất 1 tuần học để xuất báo cáo Excel hoặc sao chép sang Google Sheets.
            </div>
          )}

          <div className="space-y-3">
            <button
              type="button"
              disabled={!currentWeek}
              onClick={handleExportExcel}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-sm sm:text-base transition-colors"
            >
              <FileSpreadsheet className="w-5 h-5" />
              <span>
                Xuất Excel {currentWeek?.label ?? 'tuần học'} (.xlsx)
              </span>
            </button>

            <button
              type="button"
              disabled={!currentWeek}
              onClick={handleCopyGoogleSheets}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-bold text-sm sm:text-base transition-colors"
            >
              <ClipboardCopy className="w-5 h-5" />
              <span>Copy dữ liệu cho Google Sheets</span>
            </button>
          </div>
        </section>
      </div>

      {/* Account Management (Admin Exclusive) */}
      {isAdmin && (
        <section className="bg-surface rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
              Quản lý &amp; Chỉnh sửa Tài khoản Cán sự
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Độc quyền của Quản trị viên: cấp tài khoản mới, chỉnh sửa Tên hiển thị và Mật khẩu cho các Ban &amp; Nhóm
            </p>
          </div>

          {onCreateAccount && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (creatingAccount) return;
                const u = newAccUsername.trim().toLowerCase();
                const p = newAccPassword.trim();
                if (!u || !/^[a-z0-9._-]+$/.test(u)) {
                  onNotify(
                    'Tên đăng nhập chỉ gồm chữ thường không dấu, số, ".", "_" hoặc "-".',
                    'info'
                  );
                  return;
                }
                if (p.length < 4) {
                  onNotify('Mật khẩu cần ít nhất 4 ký tự.', 'info');
                  return;
                }
                setCreatingAccount(true);
                try {
                  await onCreateAccount({
                    username: u,
                    password: p,
                    displayName: newAccDisplayName.trim() || u,
                    role: newAccRole,
                    assignedGroup: newAccRole === 'group' ? newAccGroup : null,
                  });
                  setNewAccUsername('');
                  setNewAccDisplayName('');
                  setNewAccPassword('');
                  onNotify(`Đã tạo tài khoản @${u} thành công (đã mã hóa bcrypt).`);
                } catch (err) {
                  onNotify(
                    err instanceof Error
                      ? err.message
                      : 'Không thể tạo tài khoản mới.',
                    'info'
                  );
                } finally {
                  setCreatingAccount(false);
                }
              }}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
            >
              <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
                <UserPlus className="w-4 h-4" />
                <span>Thêm tài khoản mới</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                <input
                  type="text"
                  value={newAccUsername}
                  onChange={(e) => setNewAccUsername(e.target.value)}
                  placeholder="Tên đăng nhập (vd: banthechat2)"
                  className="h-10 px-3 rounded-xl bg-surface border border-slate-200 text-xs sm:text-sm font-semibold text-slate-900"
                />
                <input
                  type="text"
                  value={newAccDisplayName}
                  onChange={(e) => setNewAccDisplayName(e.target.value)}
                  placeholder="Tên hiển thị"
                  className="h-10 px-3 rounded-xl bg-surface border border-slate-200 text-xs sm:text-sm text-slate-900"
                />
                <input
                  type="text"
                  value={newAccPassword}
                  onChange={(e) => setNewAccPassword(e.target.value)}
                  placeholder="Mật khẩu (>= 4 ký tự)"
                  className="h-10 px-3 rounded-xl bg-surface border border-slate-200 text-xs sm:text-sm font-mono text-slate-900"
                />
                <select
                  aria-label="Vai trò tài khoản mới"
                  value={newAccRole}
                  onChange={(e) => setNewAccRole(e.target.value as AccountRole)}
                  className="h-10 px-3 rounded-xl bg-surface border border-slate-200 text-xs sm:text-sm font-bold text-slate-900"
                >
                  <option value="banthechat">Ban Thể Chất</option>
                  <option value="banhoctap">Ban Học Tập</option>
                  <option value="group">Cán sự Nhóm</option>
                  <option value="admin">Quản trị viên</option>
                </select>
                {newAccRole === 'group' ? (
                  <select
                    aria-label="Chọn nhóm phụ trách"
                    value={newAccGroup}
                    onChange={(e) => setNewAccGroup(e.target.value as GroupId)}
                    className="h-10 px-3 rounded-xl bg-surface border border-slate-200 text-xs sm:text-sm font-bold text-slate-900"
                  >
                    {activeGroupIds.map((g) => (
                      <option key={g} value={g}>
                        {getGroupDisplayName(g, uiSettings.groupNames)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <button
                    type="submit"
                    disabled={creatingAccount}
                    className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>{creatingAccount ? 'Đang tạo...' : 'Tạo tài khoản'}</span>
                  </button>
                )}
              </div>
              {newAccRole === 'group' && (
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={creatingAccount}
                    className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>{creatingAccount ? 'Đang tạo...' : 'Tạo tài khoản'}</span>
                  </button>
                </div>
              )}
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {accounts.map((acc) => {
              const isEditingAccount = editingAccountId === acc.id;
              const roleBadge = getRoleStandardLabel(acc, uiSettings.groupNames);
              const isGroupAcc =
                acc.role === 'group' || acc.role === 'group_officer';
              const isOrphanedGroup =
                isGroupAcc &&
                Boolean(acc.assignedGroup) &&
                !activeGroupIds.includes(acc.assignedGroup as GroupId);
              const isProtectedRoot =
                acc.username.toLowerCase() === 'admin' || acc.id === 'acc-admin';

              return (
                <div
                  key={acc.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-base font-bold text-slate-900 truncate">
                          {acc.displayName}
                        </div>
                        <div className="text-xs font-semibold text-emerald-700">
                          @{acc.username}
                        </div>
                      </div>
                      <span className="shrink-0 px-2 py-0.5 rounded-full text-[11px] font-bold bg-surface border border-slate-200 text-slate-700">
                        {roleBadge}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 pt-1 text-xs font-semibold text-emerald-800">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Mật khẩu đã mã hóa 1 chiều (bcrypt)</span>
                    </div>
                    {isOrphanedGroup && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-800">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Nhóm {acc.assignedGroup} hiện không có trong danh sách nhóm
                        </span>
                      </div>
                    )}
                  </div>

                  {isEditingAccount ? (
                    <div className="space-y-2.5 pt-2.5 border-t border-slate-200">
                      <div>
                        <label
                          htmlFor={`acc-name-${acc.id}`}
                          className="block text-xs font-bold text-slate-700 mb-1"
                        >
                          Tên hiển thị
                        </label>
                        <input
                          id={`acc-name-${acc.id}`}
                          type="text"
                          value={editDisplayNameInput}
                          onChange={(e) =>
                            setEditDisplayNameInput(e.target.value)
                          }
                          disabled={savingAccountId === acc.id}
                          placeholder="Nhập tên hiển thị..."
                          className="w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-surface border border-slate-300 focus:border-emerald-500 text-sm font-semibold text-slate-900"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor={`acc-pwd-${acc.id}`}
                            className="block text-xs font-bold text-slate-700"
                          >
                            Mật khẩu mới (để trống nếu giữ nguyên)
                          </label>
                          <button
                            type="button"
                            disabled={savingAccountId === acc.id}
                            onClick={() => {
                              setEditPasswordInput(generateStrongPasscode());
                              setShowNewPwdInput(true);
                            }}
                            className="tap-compact text-[11px] font-bold text-teal-700 hover:underline inline-flex items-center gap-1 shrink-0"
                          >
                            <KeyRound className="w-3 h-3" />
                            <span>Tạo mã ngẫu nhiên</span>
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <div className="relative flex-1 min-w-0">
                            <input
                              id={`acc-pwd-${acc.id}`}
                              type={showNewPwdInput ? 'text' : 'password'}
                              value={editPasswordInput}
                              onChange={(e) => setEditPasswordInput(e.target.value)}
                              disabled={savingAccountId === acc.id}
                              placeholder="Nhập mật khẩu mới (>= 4 ký tự)"
                              className="w-full min-h-[38px] pl-3 pr-9 py-1.5 rounded-lg bg-surface border border-slate-300 focus:border-emerald-500 text-sm font-mono font-semibold text-slate-900"
                            />
                            <button
                              type="button"
                              onClick={() => setShowNewPwdInput((v) => !v)}
                              aria-label={showNewPwdInput ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                              className="tap-compact absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 p-1"
                            >
                              {showNewPwdInput ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                          {editPasswordInput.trim() && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopyGeneratedPassword(
                                  editPasswordInput.trim()
                                )
                              }
                              title="Copy mật khẩu mới gửi Zalo"
                              className="tap-compact shrink-0 min-h-[38px] px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700"
                            >
                              <ClipboardCopy className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          disabled={savingAccountId === acc.id}
                          onClick={() => void handleSaveAccountDetails(acc)}
                          className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-xs"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>
                            {savingAccountId === acc.id ? 'Đang lưu...' : 'Lưu thay đổi'}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={savingAccountId === acc.id}
                          onClick={() => setEditingAccountId(null)}
                          className="px-3 min-h-[38px] rounded-lg bg-surface border border-slate-300 disabled:opacity-50 text-slate-700 font-bold text-xs"
                        >
                          Hủy
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 pt-2 border-t border-slate-200">
                      <button
                        type="button"
                        disabled={savingAccountId === acc.id}
                        onClick={() => handleStartEditAccount(acc)}
                        className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-surface hover:bg-slate-100 disabled:opacity-50 border border-slate-200 text-slate-800 font-bold text-xs"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Đổi tên / Đặt mật khẩu mới</span>
                      </button>
                      {onDeleteAccount && !isProtectedRoot && (
                        <button
                          type="button"
                          disabled={savingAccountId === acc.id}
                          onClick={() => setDeletingAccount(acc)}
                          aria-label={`Xóa tài khoản @${acc.username}`}
                          className="min-h-[38px] px-2.5 inline-flex items-center justify-center rounded-lg bg-rose-50 hover:bg-rose-100 disabled:opacity-50 border border-rose-200 text-rose-700 font-bold text-xs"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Sao lưu & Khôi phục Toàn Bộ Lớp (Độc quyền Admin) */}
      {isAdmin && onExportBackup && onRestoreBackup && (
        <BackupRestoreSection
          counts={{
            members: members.length,
            weeks: weeks.length,
            dailyLogs: logs.length,
            ptWeeks: ptWeekCount,
            ptRecords: ptRecordCount,
          }}
          onExportBackup={onExportBackup}
          onRestoreBackup={onRestoreBackup}
          onNotify={onNotify}
        />
      )}

          {/* Cấu hình Giao diện, Nhóm & Hiển thị */}
          <UiSettingsSection
            uiSettings={uiSettings}
            members={members}
            accounts={accounts}
            onSaveUiSettings={onSaveUiSettings}
            onNotify={onNotify}
          />

          {/* Member Modal */}
          <MemberFormModal
            isOpen={isModalOpen}
            editingMember={editingMember}
            nextStt={nextStt}
            defaultJoinedDate={getTodayIsoLocal()}
            weekStartDate={currentWeek?.startDate}
            groupNames={uiSettings.groupNames}
            onClose={() => setIsModalOpen(false)}
            onSave={(saved) => {
              onSaveMember(saved);
              onNotify(
                editingMember
                  ? `Đã cập nhật thông tin ${saved.fullName}.`
                  : `Đã thêm thành viên ${saved.fullName} vào ${getGroupDisplayName(saved.group, uiSettings.groupNames)}.`
              );
            }}
          />

          {/* Delete Member Confirm Modal (Portal z-[90]) */}
          {deletingMember &&
            typeof document !== 'undefined' &&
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
                  className="bg-surface rounded-2xl border border-slate-200 shadow-elevated max-w-md w-full p-6 space-y-4 text-slate-900"
                  onMouseDown={(e) => e.stopPropagation()}
                >
                  <h3 className="text-lg font-extrabold text-slate-900">
                    Xác nhận xóa thành viên?
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Bạn có chắc chắn muốn xóa{' '}
                    <span className="font-bold text-slate-900">
                      {deletingMember.fullName}
                    </span>{' '}
                    khỏi{' '}
                    {getGroupDisplayName(
                      deletingMember.group,
                      uiSettings.groupNames
                    )}
                    ? Các nhật ký điểm danh &amp; rèn luyện gắn với học viên này
                    cũng sẽ được dọn dẹp khỏi danh sách lớp.
                  </p>
                  <div className="flex items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setDeletingMember(null)}
                      className="px-4 py-2.5 rounded-xl border border-slate-300 bg-surface hover:bg-slate-50 font-bold text-sm text-slate-700"
                    >
                      Giữ lại
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmDeleteMember}
                      className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm"
                    >
                      Xóa thành viên
                    </button>
                  </div>
                </div>
              </div>,
              document.body
            )}

          {/* Delete Account Confirm Modal (Portal z-[90]) */}
          {deletingAccount &&
            onDeleteAccount &&
            typeof document !== 'undefined' &&
            createPortal(
              <div
                className="fixed inset-0 z-[90] bg-black/60 dark:bg-black/75 flex items-center justify-center p-4"
                role="dialog"
                aria-modal="true"
                onMouseDown={(e) => {
                  if (
                    e.target === e.currentTarget &&
                    savingAccountId !== deletingAccount.id
                  ) {
                    setDeletingAccount(null);
                  }
                }}
              >
                <div
                  className="bg-surface rounded-2xl border border-slate-200 shadow-elevated max-w-md w-full p-6 space-y-4 text-slate-900"
                  onMouseDown={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center shrink-0">
                      <AlertTriangle className="w-5 h-5" strokeWidth={1.85} />
                    </div>
                    <div>
                      <h3 className="text-lg font-extrabold text-slate-900">
                        Xác nhận xóa tài khoản cán sự?
                      </h3>
                      <p className="text-xs font-semibold text-emerald-700">
                        @{deletingAccount.username} •{' '}
                        {getRoleStandardLabel(deletingAccount, uiSettings.groupNames)}
                      </p>
                    </div>
                  </div>

                  <p className="text-sm text-slate-600 leading-relaxed">
                    Bạn có chắc chắn muốn xóa tài khoản{' '}
                    <strong className="text-slate-900">
                      {deletingAccount.displayName} (@{deletingAccount.username})
                    </strong>
                    ? Người dùng đang đăng nhập bằng tài khoản này sẽ không thể
                    tiếp tục thao tác quản trị.
                  </p>

                  <div className="flex items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      disabled={savingAccountId === deletingAccount.id}
                      onClick={() => setDeletingAccount(null)}
                      className="px-4 py-2.5 rounded-xl border border-slate-300 bg-surface hover:bg-slate-50 font-bold text-sm text-slate-700"
                    >
                      Giữ lại
                    </button>
                    <button
                      type="button"
                      disabled={savingAccountId === deletingAccount.id}
                      onClick={async () => {
                        const target = deletingAccount;
                        setSavingAccountId(target.id);
                        try {
                          await onDeleteAccount(target.id);
                          setDeletingAccount(null);
                          onNotify(
                            `Đã xóa tài khoản @${target.username}.`,
                            'info'
                          );
                        } catch (err) {
                          onNotify(
                            err instanceof Error
                              ? err.message
                              : 'Không thể xóa tài khoản.',
                            'info'
                          );
                        } finally {
                          setSavingAccountId(null);
                        }
                      }}
                      className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-bold text-sm"
                    >
                      {savingAccountId === deletingAccount.id
                        ? 'Đang xóa...'
                        : 'Xác nhận xóa'}
                    </button>
                  </div>
                </div>
              </div>,
              document.body
            )}
        </>
      )}
    </div>
  );
};
