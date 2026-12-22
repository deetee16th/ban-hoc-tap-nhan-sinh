import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
import {
  DailyLog,
  getGroupDisplayName,
  GROUP_META,
  GroupId,
  Member,
  WeekConfig,
} from '../../types';
import {
  formatDateVN,
  isLogGraded,
  isMemberActiveInWeek,
} from '../../utils/analytics';
import { FamiliarFacesTimeline } from './FamiliarFacesTimeline';

interface GroupDetailModalProps {
  isOpen: boolean;
  group: GroupId | null;
  week: WeekConfig | undefined;
  members: Member[];
  logs: DailyLog[];
  groupNames: Record<GroupId, string>;
  presentationNote: string;
  showPrivateNotes: boolean;
  showPresentationNoteSection: boolean;
  canEditPresentationNote: boolean;
  canEditAvatars?: boolean;
  lockedGroup?: GroupId | null;
  onUpdateMemberAvatar?: (member: Member, nextAvatarUrl: string) => void;
  onSavePresentationNote: (
    weekNumber: number,
    group: GroupId,
    note: string
  ) => void;
  onNotify?: (text: string, tone?: 'success' | 'info') => void;
  onClose: () => void;
}

export const GroupDetailModal: React.FC<GroupDetailModalProps> = ({
  isOpen,
  group,
  week,
  members,
  logs,
  groupNames,
  presentationNote,
  showPrivateNotes,
  showPresentationNoteSection,
  canEditPresentationNote,
  canEditAvatars = false,
  lockedGroup = null,
  onUpdateMemberAvatar,
  onSavePresentationNote,
  onNotify,
  onClose,
}) => {
  const [noteDraft, setNoteDraft] = useState(presentationNote);
  const isNoteFocusedRef = React.useRef(false);
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    isNoteFocusedRef.current = false;
    setNoteDraft(presentationNote);
  }, [group, week?.weekNumber, isOpen]);

  useEffect(() => {
    if (!isNoteFocusedRef.current) {
      setNoteDraft(presentationNote);
    }
  }, [presentationNote]);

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

  const effectiveDates = useMemo(() => {
    if (!week) return [];
    const dateSet = new Set<string>(week.studyDates ?? []);
    for (const log of logs) {
      if (log.weekNumber === week.weekNumber && isLogGraded(log)) {
        dateSet.add(log.date);
      }
    }
    return Array.from(dateSet).sort();
  }, [week, logs]);

  const groupMembers = useMemo(() => {
    if (!group) return [];
    return members
      .filter(
        (m) => m.group === group && isMemberActiveInWeek(m, effectiveDates)
      )
      .sort((a, b) => a.stt - b.stt);
  }, [members, group, effectiveDates]);

  if (!isOpen || !group || !week) return null;

  const meta = GROUP_META[group];
  const groupTitle = getGroupDisplayName(group, groupNames);

  const handleSaveNote = () => {
    onSavePresentationNote(week.weekNumber, group, noteDraft);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[90] bg-black/60 dark:bg-black/75 flex items-center justify-center p-2 sm:p-4 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="group-detail-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="bg-surface rounded-2xl border border-slate-200 shadow-elevated w-full max-w-5xl max-h-[90dvh] flex flex-col overflow-hidden"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Pinned Modal Header */}
        <div className="shrink-0 px-4 sm:px-6 py-3 sm:py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 min-w-0">
            <span
              className={`px-3 py-1 rounded-lg border font-bold text-sm sm:text-base ${meta.badgeBg} ${meta.badgeText} ${meta.badgeBorder}`}
            >
              {groupTitle}
            </span>
            <div className="min-w-0">
              <h2
                id="group-detail-title"
                className="text-base sm:text-lg font-extrabold text-slate-900 truncate tabular-nums"
              >
                {week.label} • {groupMembers.length} thành viên hoạt động
              </h2>
              <p className="text-xs text-slate-500 tabular-nums">
                {formatDateVN(week.startDate)} – {formatDateVN(week.endDate)} (
                {effectiveDates.length} buổi học)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết nhóm"
            className="tap-compact h-9 px-3 rounded-xl bg-surface hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-300 hover:border-rose-300 font-bold text-xs inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={2} />
            <span>Đóng</span>
          </button>
        </div>

        {/* Scrollable Modal Body — Gọn sạch, trực tiếp hiển thị Gương mặt thân quen */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-6">
          <FamiliarFacesTimeline
            week={week}
            members={members}
            logs={logs}
            groupNames={groupNames}
            fixedGroupFilter={group}
            showPrivateNotes={showPrivateNotes}
            canEditAvatars={canEditAvatars}
            lockedGroup={lockedGroup}
            onUpdateMemberAvatar={onUpdateMemberAvatar}
            frameless
            onNotify={onNotify}
          />

          {/* Ghi chú trình bày nhóm khi họp Zoom (chỉ hiện với tài khoản cán sự đã đăng nhập) */}
          {showPresentationNoteSection && (
            <section className="pt-5 border-t border-slate-200 space-y-2.5">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                Ghi chú trình bày vấn đề &amp; hướng hỗ trợ của {groupTitle}
              </h3>

              {canEditPresentationNote ? (
                <div className="rounded-xl border border-sky-200 bg-sky-50/40 p-3.5 sm:p-4 space-y-3">
                  <textarea
                    rows={3}
                    value={noteDraft}
                    onFocus={() => {
                      isNoteFocusedRef.current = true;
                    }}
                    onBlur={() => {
                      isNoteFocusedRef.current = false;
                    }}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder={`Ghi tóm tắt điểm cần lưu ý và hướng đồng hành cho ${groupTitle} trong buổi tổng kết Zoom...`}
                    className="w-full px-3.5 py-2 rounded-xl bg-surface border border-sky-200 focus:border-sky-500 text-sm text-slate-900 placeholder:text-slate-400 resize-y"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <span className="text-xs text-slate-500">
                      Chỉ Admin &amp; Ban Học Tập có quyền chỉnh sửa nội dung này
                    </span>
                    <button
                      type="button"
                      onClick={handleSaveNote}
                      className="tap-compact h-9 inline-flex items-center gap-1.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs transition-colors"
                    >
                      <Check className="w-4 h-4" />
                      <span>Lưu ghi chú trình bày</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                  {presentationNote.trim()
                    ? presentationNote
                    : 'Ban Học Tập chưa thêm ghi chú trình bày cho nhóm này trong tuần.'}
                </div>
              )}
            </section>
          )}
        </div>

        {/* Pinned Modal Footer */}
        <div className="shrink-0 px-4 sm:px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-500 hidden sm:inline">
            Bấm vào từng gương mặt để xem chi tiết • Nhấn Esc hoặc bấm ra ngoài để đóng
          </span>
          <button
            type="button"
            onClick={onClose}
            className="ml-auto tap-compact h-9 px-4 rounded-xl bg-ink hover:opacity-90 text-white font-bold text-xs inline-flex items-center gap-1.5 transition-opacity cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={2} />
            <span>Đóng cửa sổ</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
