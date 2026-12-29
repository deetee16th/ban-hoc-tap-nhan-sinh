import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Check,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  getGroupDisplayName,
  getGroupIds,
  getGroupNumber,
  getGroupVisualMeta,
  getNextGroupId,
  GroupId,
  Member,
  normalizeGroupId,
  UiSettings,
  UserAccount,
} from '../../types';

interface GroupManagerSectionProps {
  uiSettings: UiSettings;
  members: Member[];
  accounts?: UserAccount[];
  accent?: 'emerald' | 'teal';
  onSaveGroupNames: (nextGroupNames: Record<GroupId, string>) => void;
  onNotify: (text: string, tone?: 'success' | 'info') => void;
}

export const GroupManagerSection: React.FC<GroupManagerSectionProps> = ({
  uiSettings,
  members,
  accounts = [],
  accent = 'emerald',
  onSaveGroupNames,
  onNotify,
}) => {
  const activeGroupIds = useMemo(
    () =>
      getGroupIds(
        uiSettings.groupNames,
        members.map((m) => m.group)
      ),
    [uiSettings.groupNames, members]
  );

  const [nameDrafts, setNameDrafts] = useState<Record<GroupId, string>>({});
  const [newGroupName, setNewGroupName] = useState('');
  const [deletingGroupId, setDeletingGroupId] = useState<GroupId | null>(null);
  const focusedGroupIdRef = useRef<GroupId | null>(null);

  const isTeal = accent === 'teal';
  const primaryBtnClass = isTeal
    ? 'bg-[#177B82] hover:bg-[#126268] text-white'
    : 'bg-emerald-600 hover:bg-emerald-700 text-white';

  const memberStatsByGroup = useMemo(() => {
    const map = new Map<GroupId, { total: number; active: number }>();
    for (const gId of activeGroupIds) {
      map.set(gId, { total: 0, active: 0 });
    }
    for (const m of members) {
      const gId = normalizeGroupId(m.group) ?? 'G1';
      const entry = map.get(gId) ?? { total: 0, active: 0 };
      entry.total += 1;
      if (m.status === 'active' && m.isActive !== false) {
        entry.active += 1;
      }
      map.set(gId, entry);
    }
    return map;
  }, [activeGroupIds, members]);

  const accountsByGroup = useMemo(() => {
    const map = new Map<GroupId, UserAccount[]>();
    for (const acc of accounts) {
      if (acc.role !== 'group' && acc.role !== 'group_officer') continue;
      const grp = normalizeGroupId(
        acc.group_id ?? acc.groupId ?? acc.assignedGroup,
        acc.username
      );
      if (!grp) continue;
      const list = map.get(grp) ?? [];
      list.push(acc);
      map.set(grp, list);
    }
    return map;
  }, [accounts]);

  // Đồng bộ draft tên nhóm khi thêm/xóa, khôi phục mặc định hoặc nhận Realtime update
  useEffect(() => {
    setNameDrafts((prev) => {
      const next: Record<GroupId, string> = {};
      for (const gId of activeGroupIds) {
        if (focusedGroupIdRef.current === gId && prev[gId] !== undefined) {
          next[gId] = prev[gId];
        } else {
          next[gId] = getGroupDisplayName(gId, uiSettings.groupNames);
        }
      }
      return next;
    });
  }, [activeGroupIds, uiSettings.groupNames]);

  useEffect(() => {
    if (!deletingGroupId) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDeletingGroupId(null);
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [deletingGroupId]);

  const nextGroupId = useMemo(
    () =>
      getNextGroupId(
        uiSettings.groupNames,
        members.map((m) => m.group)
      ),
    [uiSettings.groupNames, members]
  );

  const defaultNextName = `Nhóm ${getGroupNumber(nextGroupId)}`;

  const buildCleanMap = (
    override?: { id: GroupId; name: string },
    excludeId?: GroupId
  ): Record<GroupId, string> => {
    const map: Record<GroupId, string> = {};
    for (const gId of activeGroupIds) {
      if (excludeId && gId === excludeId) continue;
      const raw =
        override && override.id === gId
          ? override.name
          : (nameDrafts[gId] ?? getGroupDisplayName(gId, uiSettings.groupNames));
      const trimmed = raw.trim();
      map[gId] = trimmed || `Nhóm ${getGroupNumber(gId)}`;
    }
    if (override && !map[override.id] && override.id !== excludeId) {
      const trimmed = override.name.trim();
      map[override.id] = trimmed || `Nhóm ${getGroupNumber(override.id)}`;
    }
    return map;
  };

  const handleRenameGroup = (groupId: GroupId) => {
    const draft = (nameDrafts[groupId] ?? '').trim();
    const finalName = draft || `Nhóm ${getGroupNumber(groupId)}`;
    const nextMap = buildCleanMap({ id: groupId, name: finalName });
    onSaveGroupNames(nextMap);
    setNameDrafts((prev) => ({ ...prev, [groupId]: finalName }));
    onNotify(`Đã đổi tên nhóm ${groupId} thành "${finalName}".`);
  };

  const handleAddGroup = (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = newGroupName.trim() || defaultNextName;
    const nextMap = buildCleanMap({ id: nextGroupId, name: finalName });
    onSaveGroupNames(nextMap);
    setNameDrafts((prev) => ({ ...prev, [nextGroupId]: finalName }));
    setNewGroupName('');
    onNotify(`Đã thêm nhóm mới: "${finalName}" (${nextGroupId}).`);
  };

  const handleConfirmDeleteGroup = () => {
    if (!deletingGroupId) return;
    if (activeGroupIds.length <= 1) {
      onNotify('Lớp cần giữ lại ít nhất 1 nhóm.', 'info');
      setDeletingGroupId(null);
      return;
    }
    const stat = memberStatsByGroup.get(deletingGroupId) ?? {
      total: 0,
      active: 0,
    };
    if (stat.total > 0) {
      onNotify(
        `Không thể xóa vì vẫn còn ${stat.total} thành viên thuộc nhóm này.`,
        'info'
      );
      return;
    }
    const deletedLabel = getGroupDisplayName(
      deletingGroupId,
      uiSettings.groupNames
    );
    const nextMap = buildCleanMap(undefined, deletingGroupId);
    onSaveGroupNames(nextMap);
    setNameDrafts((prev) => {
      const copy = { ...prev };
      delete copy[deletingGroupId];
      return copy;
    });
    setDeletingGroupId(null);
    onNotify(`Đã xóa nhóm "${deletedLabel}" (${deletingGroupId}).`, 'info');
  };

  const deletingMeta = deletingGroupId
    ? getGroupVisualMeta(deletingGroupId)
    : null;
  const deletingStat = deletingGroupId
    ? (memberStatsByGroup.get(deletingGroupId) ?? { total: 0, active: 0 })
    : { total: 0, active: 0 };
  const deletingAccounts = deletingGroupId
    ? (accountsByGroup.get(deletingGroupId) ?? [])
    : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users
            className={`w-4 h-4 ${isTeal ? 'text-teal-700' : 'text-emerald-700'}`}
            strokeWidth={1.8}
          />
          <span className="text-xs font-bold uppercase tracking-wider text-slate-600 tabular-nums">
            Quản lý Nhóm ({activeGroupIds.length} nhóm đang hoạt động)
          </span>
        </div>
        <span className="text-[11px] text-slate-500">
          Dùng chung cho cả Ban Học Tập &amp; Ban Thể Chất
        </span>
      </div>

      {/* Danh sách nhóm hiện tại */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {activeGroupIds.map((groupId) => {
          const meta = getGroupVisualMeta(groupId);
          const stat = memberStatsByGroup.get(groupId) ?? {
            total: 0,
            active: 0,
          };
          const savedName = getGroupDisplayName(groupId, uiSettings.groupNames);
          const draftName = nameDrafts[groupId] ?? savedName;
          const isDirty = draftName.trim() !== savedName.trim();
          const canDelete = activeGroupIds.length > 1;

          return (
            <div
              key={groupId}
              className={`rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5 border-l-[3px] ${meta.borderLeft}`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-md text-[11px] font-extrabold border ${meta.badgeBg} ${meta.badgeText} ${meta.badgeBorder}`}
                  >
                    {groupId}
                  </span>
                  <span className="text-xs font-semibold text-slate-500 tabular-nums truncate">
                    {stat.total > 0
                      ? `${stat.total} thành viên`
                      : 'Chưa có thành viên'}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={!canDelete}
                  onClick={() => setDeletingGroupId(groupId)}
                  title={
                    !canDelete
                      ? 'Cần giữ ít nhất 1 nhóm'
                      : `Xóa nhóm ${savedName}`
                  }
                  aria-label={`Xóa nhóm ${savedName}`}
                  className="tap-compact h-7 px-2 rounded-lg bg-surface hover:bg-rose-50 disabled:opacity-40 border border-slate-200 hover:border-rose-200 text-slate-500 hover:text-rose-700 inline-flex items-center gap-1 text-[11px] font-bold transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Xóa</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  id={`cfg-group-${groupId}`}
                  type="text"
                  value={draftName}
                  onFocus={() => {
                    focusedGroupIdRef.current = groupId;
                  }}
                  onBlur={() => {
                    if (focusedGroupIdRef.current === groupId) {
                      focusedGroupIdRef.current = null;
                    }
                  }}
                  onChange={(e) =>
                    setNameDrafts((prev) => ({
                      ...prev,
                      [groupId]: e.target.value,
                    }))
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (isDirty) handleRenameGroup(groupId);
                    }
                  }}
                  placeholder={`Nhóm ${getGroupNumber(groupId)}`}
                  aria-label={`Tên hiển thị nhóm ${groupId}`}
                  className="w-full min-w-0 h-9 px-3 rounded-lg bg-surface border border-slate-200 text-sm font-bold text-slate-900"
                />
                <button
                  type="button"
                  disabled={!isDirty}
                  onClick={() => handleRenameGroup(groupId)}
                  title="Lưu tên nhóm"
                  className={`tap-compact shrink-0 h-9 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1 transition-colors disabled:opacity-40 ${primaryBtnClass}`}
                >
                  <Check className="w-3.5 h-3.5" strokeWidth={2} />
                  <span>Lưu</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Form Thêm nhóm mới */}
      <form
        onSubmit={handleAddGroup}
        className="rounded-xl border border-dashed border-slate-300 bg-slate-50/40 p-3.5 flex flex-col sm:flex-row sm:items-center gap-2.5"
      >
        <div className="flex items-center gap-2 shrink-0">
          <span className="px-2 py-0.5 rounded-md text-[11px] font-extrabold bg-surface border border-slate-200 text-slate-600 tabular-nums">
            {nextGroupId}
          </span>
          <span className="text-xs font-bold text-slate-700">
            Thêm nhóm mới:
          </span>
        </div>

        <input
          type="text"
          value={newGroupName}
          onChange={(e) => setNewGroupName(e.target.value)}
          placeholder={`VD: ${defaultNextName} (hoặc tên tùy ý)`}
          aria-label="Tên nhóm mới"
          className="flex-1 min-w-0 h-9 px-3 rounded-lg bg-surface border border-slate-200 text-sm text-slate-900"
        />

        <button
          type="submit"
          className={`tap-compact shrink-0 h-9 px-4 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${primaryBtnClass}`}
        >
          <Plus className="w-4 h-4" strokeWidth={2} />
          <span>Thêm nhóm</span>
        </button>
      </form>

      {/* Modal xác nhận xóa nhóm (Portal z-[90]) */}
      {deletingGroupId &&
        deletingMeta &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[90] bg-black/60 dark:bg-black/75 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-delete-group-title"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setDeletingGroupId(null);
            }}
          >
            <div
              className="bg-surface rounded-2xl border border-slate-200 shadow-elevated max-w-md w-full p-5 sm:p-6 space-y-4 text-slate-900"
              onMouseDown={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-5 h-5" strokeWidth={1.85} />
                  </div>
                  <div>
                    <h3
                      id="confirm-delete-group-title"
                      className="text-base sm:text-lg font-extrabold text-slate-900"
                    >
                      Xóa nhóm{' '}
                      {getGroupDisplayName(
                        deletingGroupId,
                        uiSettings.groupNames
                      )}
                      ?
                    </h3>
                    <p className="text-xs text-slate-500">
                      Mã nhóm: {deletingGroupId}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setDeletingGroupId(null)}
                  aria-label="Đóng hộp thoại"
                  className="tap-compact p-1.5 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {deletingStat.total > 0 ? (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs sm:text-sm text-amber-900 leading-relaxed space-y-1">
                  <p className="font-extrabold">
                    Không thể xóa khi nhóm còn thành viên
                  </p>
                  <p>
                    Nhóm này đang có{' '}
                    <strong className="tabular-nums">
                      {deletingStat.total} thành viên
                    </strong>
                    . Vui lòng sửa thông tin và chuyển các thành viên đó sang nhóm khác trước khi xóa để tránh mất dữ liệu.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Nhóm{' '}
                    <strong className="text-slate-900">
                      {getGroupDisplayName(
                        deletingGroupId,
                        uiSettings.groupNames
                      )}
                    </strong>{' '}
                    hiện đang trống (0 thành viên). Sau khi xóa, nhóm này sẽ được gỡ khỏi cả Ban Học Tập và Ban Thể Chất.
                  </p>

                  {deletingAccounts.length > 0 && (
                    <div className="rounded-xl bg-sky-50 border border-sky-200 p-3 text-xs text-sky-900 leading-relaxed">
                      Lưu ý: Tài khoản cán sự{' '}
                      <strong>
                        {deletingAccounts.map((a) => `@${a.username}`).join(', ')}
                      </strong>{' '}
                      vẫn đang gắn với mã {deletingGroupId}. Bạn có thể giữ hoặc xóa tài khoản đó ở mục Quản lý Tài khoản Cán sự.
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setDeletingGroupId(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-surface hover:bg-slate-50 text-slate-700 font-bold text-xs sm:text-sm"
                >
                  Đóng
                </button>
                {deletingStat.total === 0 && (
                  <button
                    type="button"
                    onClick={handleConfirmDeleteGroup}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs sm:text-sm"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Xác nhận xóa nhóm</span>
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
