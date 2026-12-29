import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RotateCcw, Upload, UserCheck, UserMinus, X } from 'lucide-react';
import {
  getGroupDisplayName,
  getGroupIds,
  GroupId,
  Member,
  MemberRole,
  MemberStatus,
  ROLE_OPTIONS,
} from '../../types';
import {
  formatShortDateVN,
  getTodayIsoLocal,
} from '../../utils/analytics';
import {
  compressAvatarImageFile,
  FUN_AVATAR_PRESETS,
} from '../../utils/funAvatars';
import { MemberFunAvatar } from '../common/MemberFunAvatar';
import { SmartDateInput } from '../common/SmartDateInput';

interface MemberFormModalProps {
  isOpen: boolean;
  editingMember: Member | null;
  nextStt: number;
  defaultJoinedDate: string;
  weekStartDate?: string;
  groupNames: Record<GroupId, string>;
  onClose: () => void;
  onSave: (member: Member) => void;
}

export const MemberFormModal: React.FC<MemberFormModalProps> = ({
  isOpen,
  editingMember,
  nextStt,
  defaultJoinedDate,
  weekStartDate,
  groupNames,
  onClose,
  onSave,
}) => {
  const [fullName, setFullName] = useState('');
  const [stt, setStt] = useState(nextStt);
  const [group, setGroup] = useState<GroupId>('G1');
  const [role, setRole] = useState<MemberRole>('Thành viên');
  const [status, setStatus] = useState<MemberStatus>('active');
  const [joinedDate, setJoinedDate] = useState(defaultJoinedDate);
  const [inactiveDate, setInactiveDate] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastInitKeyRef = useRef('');
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const activeGroupIds = getGroupIds(groupNames);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey, true);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      lastInitKeyRef.current = '';
      return;
    }
    const initKey = editingMember ? `edit:${editingMember.id}` : 'create';
    if (lastInitKeyRef.current === initKey) return;
    lastInitKeyRef.current = initKey;

    if (editingMember) {
      setFullName(editingMember.fullName);
      setStt(editingMember.stt);
      setGroup(editingMember.group);
      setRole(editingMember.role);
      setStatus(editingMember.status);
      setJoinedDate(editingMember.joinedDate || getTodayIsoLocal());
      setInactiveDate(editingMember.inactiveDate ?? '');
      setAvatarUrl(editingMember.avatarUrl ?? '');
    } else {
      const todayIso = getTodayIsoLocal();
      setFullName('');
      setStt(nextStt);
      setGroup(activeGroupIds[0] ?? 'G1');
      setRole('Thành viên');
      setStatus('active');
      setJoinedDate(todayIso);
      setInactiveDate('');
      setAvatarUrl('');
    }
    setError('');
  }, [isOpen, editingMember, nextStt, defaultJoinedDate]);

  if (!isOpen) return null;

  const handleAvatarFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingAvatar(true);
    setError('');
    try {
      const compressed = await compressAvatarImageFile(file);
      setAvatarUrl(compressed);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể xử lý ảnh đại diện.'
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleStatusChange = (nextStatus: MemberStatus) => {
    setStatus(nextStatus);
    if (nextStatus === 'inactive' && !inactiveDate) {
      setInactiveDate(getTodayIsoLocal());
    }
    if (error) setError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = fullName.trim();
    if (!trimmed) {
      setError('Vui lòng nhập họ và tên học viên.');
      return;
    }
    if (!joinedDate) {
      setError('Vui lòng nhập ngày tham gia hợp lệ (dd/mm/yyyy).');
      return;
    }
    if (status === 'inactive' && !inactiveDate) {
      setError('Vui lòng chọn ngày bắt đầu nghỉ của học viên.');
      return;
    }

    const parsedStt = Math.max(1, Number(stt) || nextStt);
    const id =
      editingMember?.id ?? `m-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    const payload: Member = {
      id,
      stt: parsedStt,
      fullName: trimmed,
      group,
      role,
      status,
      joinedDate,
      finalGoal: editingMember?.finalGoal ?? '',
      isActive:
        status === 'inactive'
          ? false
          : editingMember?.status === 'inactive'
            ? true
            : (editingMember?.isActive ?? true),
      avatarUrl: avatarUrl.trim(),
    };

    if (status === 'inactive') {
      payload.inactiveDate = inactiveDate;
    }

    onSave(payload);
    onClose();
  };

  const previewMemberId = editingMember?.id ?? `preview-${stt}`;

  return createPortal(
    <div
      className="fixed inset-0 z-[90] bg-black/60 dark:bg-black/75 flex items-center justify-center p-3 sm:p-4 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="member-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="bg-surface rounded-2xl border border-slate-200 shadow-elevated w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <h2
            id="member-modal-title"
            className="text-lg font-extrabold text-slate-900 tracking-tight"
          >
            {editingMember ? 'Cập nhật thành viên' : 'Thêm thành viên mới'}
          </h2>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="tap-compact h-8 px-2.5 rounded-xl bg-surface border border-slate-300 text-slate-600 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300 font-bold text-xs inline-flex items-center gap-1"
          >
            <X className="w-4 h-4" />
            <span>Đóng</span>
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4"
        >
          {/* Ảnh đại diện vui nhộn (Gương mặt thân quen) */}
          <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <MemberFunAvatar
                  memberId={previewMemberId}
                  fullName={fullName || 'Học viên'}
                  avatarUrl={avatarUrl}
                  sizeClass="w-12 h-12"
                  ringClass="ring-2 ring-amber-400"
                />
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-slate-900">
                    Ảnh đại diện vui (Gương mặt thân quen)
                  </div>
                  <p className="text-[11px] text-slate-500 leading-snug">
                    Tải ảnh khuôn mặt vui nhộn từ Zoom hoặc chọn nhanh biểu cảm bên dưới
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
                  className="tap-compact h-8 px-2.5 rounded-lg bg-[#237A56] hover:bg-[#1B6144] text-white font-bold text-xs inline-flex items-center gap-1"
                >
                  <Upload className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>{uploadingAvatar ? 'Đang tải...' : 'Tải ảnh'}</span>
                </button>
                {avatarUrl && (
                  <button
                    type="button"
                    onClick={() => setAvatarUrl('')}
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
                const selected = avatarUrl === `preset:${preset.id}`;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setAvatarUrl(`preset:${preset.id}`)}
                    title={preset.label}
                    className={`tap-compact p-1 rounded-xl border flex flex-col items-center justify-center transition-colors ${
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
              htmlFor="member-fullname"
              className="block text-sm font-bold text-slate-700 mb-1.5"
            >
              Họ và tên <span className="text-rose-600">*</span>
            </label>
            <input
              id="member-fullname"
              type="text"
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                if (error) setError('');
              }}
              placeholder="Ví dụ: Nguyễn Văn An"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 focus:bg-surface border border-slate-200 text-base text-slate-900"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="member-stt"
                className="block text-sm font-bold text-slate-700 mb-1.5"
              >
                Số thứ tự (STT)
              </label>
              <input
                id="member-stt"
                type="number"
                min={1}
                value={stt}
                onChange={(e) => setStt(Number(e.target.value))}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 focus:bg-surface border border-slate-200 text-base text-slate-900 font-semibold tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="member-group"
                className="block text-sm font-bold text-slate-700 mb-1.5"
              >
                Phân nhóm
              </label>
              <select
                id="member-group"
                value={group}
                onChange={(e) => setGroup(e.target.value as GroupId)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-base text-slate-900 font-bold"
              >
                {activeGroupIds.map((g) => (
                  <option key={g} value={g}>
                    {getGroupDisplayName(g, groupNames)} ({g})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="member-role"
                className="block text-sm font-bold text-slate-700 mb-1.5"
              >
                Vai trò trong lớp
              </label>
              <select
                id="member-role"
                value={role}
                onChange={(e) => setRole(e.target.value as MemberRole)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-base text-slate-900 font-bold"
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
                htmlFor="member-joined-date"
                className="block text-sm font-bold text-slate-700 mb-1.5"
              >
                Ngày tham gia
              </label>
              <SmartDateInput
                id="member-joined-date"
                value={joinedDate}
                accent="emerald"
                onChange={(nextIso) => {
                  setJoinedDate(nextIso);
                  if (error) setError('');
                }}
                presets={(() => {
                  const todayIso = getTodayIsoLocal();
                  const list = [
                    {
                      label: `Hôm nay (${formatShortDateVN(todayIso)})`,
                      value: todayIso,
                    },
                  ];
                  if (weekStartDate && weekStartDate !== todayIso) {
                    list.push({
                      label: `Đầu tuần (${formatShortDateVN(weekStartDate)})`,
                      value: weekStartDate,
                    });
                  }
                  return list;
                })()}
              />
            </div>
          </div>

          {/* Trạng thái hoạt động (Active / Inactive) */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="text-sm font-bold text-slate-700">
              Trạng thái học tập
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleStatusChange('active')}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors ${
                  status === 'active'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-surface text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <UserCheck className="w-4 h-4" />
                <span>Đang hoạt động</span>
              </button>

              <button
                type="button"
                onClick={() => handleStatusChange('inactive')}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors ${
                  status === 'inactive'
                    ? 'bg-ink text-white border-ink'
                    : 'bg-surface text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <UserMinus className="w-4 h-4" />
                <span>Nghỉ giữa chừng</span>
              </button>
            </div>

            {status === 'inactive' && (
              <div className="pt-1 space-y-1.5">
                <label
                  htmlFor="member-inactive-date"
                  className="block text-xs font-bold text-slate-700"
                >
                  Ngày bắt đầu nghỉ (inactiveDate) *
                </label>
                <SmartDateInput
                  id="member-inactive-date"
                  value={inactiveDate}
                  accent="emerald"
                  onChange={(nextIso) => {
                    setInactiveDate(nextIso);
                    if (error) setError('');
                  }}
                  presets={[
                    {
                      label: `Hôm nay (${formatShortDateVN(getTodayIsoLocal())})`,
                      value: getTodayIsoLocal(),
                    },
                  ]}
                />
                <p className="text-xs text-slate-500 leading-relaxed">
                  Từ ngày này trở đi, học viên sẽ tự động ẩn khỏi Sổ Theo Dõi Ngày và không tính vào tỷ lệ vắng của nhóm, nhưng vẫn giữ nguyên dữ liệu lịch sử cũ.
                </p>
              </div>
            )}
          </div>

          {error && (
            <p className="text-sm font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200/80">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl border border-slate-300 bg-surface hover:bg-slate-50 text-slate-700 font-bold text-sm sm:text-base"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm sm:text-base"
            >
              {editingMember ? 'Lưu thay đổi' : 'Thêm thành viên'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
