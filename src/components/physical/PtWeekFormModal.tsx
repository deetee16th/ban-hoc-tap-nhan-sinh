import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, Check, Trash2, X } from 'lucide-react';
import { PtWeek, PtWeeklyRecord } from '../../types';
import { addDaysToIsoDate } from '../../utils/analytics';
import { computeNextPtWeekDefaults } from '../../utils/ptAnalytics';

interface PtWeekFormModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  existingWeeks: PtWeek[];
  editingWeek: PtWeek | null;
  ptRecords?: PtWeeklyRecord[];
  canDelete: boolean;
  onClose: () => void;
  onSaveCreate: (input: {
    weekNumber: number;
    title: string;
    startDate: string;
    endDate: string;
  }) => Promise<void>;
  onSaveEdit: (week: PtWeek) => Promise<void>;
  onDeleteWeek: (weekId: string) => Promise<void>;
}

export const PtWeekFormModal: React.FC<PtWeekFormModalProps> = ({
  isOpen,
  mode,
  existingWeeks,
  editingWeek,
  ptRecords = [],
  canDelete,
  onClose,
  onSaveCreate,
  onSaveEdit,
  onDeleteWeek,
}) => {
  const [weekNumber, setWeekNumber] = useState(1);
  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const lastInitKeyRef = useRef('');
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) {
      lastInitKeyRef.current = '';
      return;
    }
    const initKey =
      mode === 'edit' && editingWeek ? `edit:${editingWeek.id}` : 'create';
    if (lastInitKeyRef.current === initKey) return;
    lastInitKeyRef.current = initKey;

    setError('');
    setSubmitting(false);
    setConfirmDelete(false);

    if (mode === 'edit' && editingWeek) {
      setWeekNumber(editingWeek.weekNumber);
      setTitle(editingWeek.title);
      setStartDate(editingWeek.startDate);
      setEndDate(editingWeek.endDate);
    } else {
      const defaults = computeNextPtWeekDefaults(existingWeeks);
      setWeekNumber(defaults.weekNumber);
      setTitle(defaults.title);
      setStartDate(defaults.startDate);
      setEndDate(defaults.endDate);
    }
  }, [isOpen, mode, editingWeek, existingWeeks]);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleSetPlusSixDays = () => {
    if (!startDate) return;
    setEndDate(addDaysToIsoDate(startDate, 6));
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Vui lòng nhập tên tuần.');
      return;
    }
    if (!startDate || !endDate) {
      setError('Vui lòng chọn đầy đủ ngày bắt đầu và ngày kết thúc.');
      return;
    }
    if (endDate < startDate) {
      setError('Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.');
      return;
    }
    if (
      mode === 'create' &&
      existingWeeks.some((w) => w.weekNumber === Number(weekNumber))
    ) {
      setError(`Tuần số ${weekNumber} đã tồn tại.`);
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      if (mode === 'create') {
        await onSaveCreate({
          weekNumber: Math.max(1, Number(weekNumber) || 1),
          title: cleanTitle,
          startDate,
          endDate,
        });
      } else if (editingWeek) {
        await onSaveEdit({
          ...editingWeek,
          weekNumber: Math.max(1, Number(weekNumber) || editingWeek.weekNumber),
          title: cleanTitle,
          startDate,
          endDate,
        });
      }
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể lưu thông tin tuần. Vui lòng thử lại.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!editingWeek || submitting) return;
    setSubmitting(true);
    try {
      await onDeleteWeek(editingWeek.id);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể xóa tuần này.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[90] bg-black/55 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pt-week-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="bg-surface border border-slate-200 rounded-2xl shadow-elevated w-full max-w-md p-5 sm:p-6 space-y-4 my-auto text-slate-900"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-teal-700" strokeWidth={1.75} />
            <h2
              id="pt-week-modal-title"
              className="text-lg font-extrabold text-slate-900"
            >
              {mode === 'create' ? 'Tạo Tuần Thể Chất Mới' : 'Sửa Ngày & Tên Tuần'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="tap-compact p-2 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="w-5 h-5" strokeWidth={1.75} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="pt-week-num"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                Tuần số
              </label>
              <input
                id="pt-week-num"
                type="number"
                min={1}
                disabled={mode === 'edit'}
                value={weekNumber}
                onChange={(e) => setWeekNumber(Number(e.target.value))}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm font-bold text-slate-900 tabular-nums disabled:opacity-60"
              />
            </div>

            <div className="col-span-2">
              <label
                htmlFor="pt-week-title"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                Tiêu đề tuần
              </label>
              <input
                id="pt-week-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Tuần 19"
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm font-bold text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="pt-week-start"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                Ngày bắt đầu (Thứ 6)
              </label>
              <input
                id="pt-week-start"
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setError('');
                }}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-900 tabular-nums"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="pt-week-end"
                  className="block text-xs font-bold text-slate-700"
                >
                  Ngày kết thúc (Thứ 5)
                </label>
                <button
                  type="button"
                  onClick={handleSetPlusSixDays}
                  className="tap-compact text-[11px] font-bold text-teal-700 hover:underline"
                >
                  Đặt +6 ngày
                </button>
              </div>
              <input
                id="pt-week-end"
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setError('');
                }}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-900 tabular-nums"
              />
            </div>
          </div>

          {mode === 'create' && (
            <p className="text-xs text-slate-500 leading-relaxed">
              Hệ thống sẽ tự động khởi tạo danh sách theo dõi cho toàn bộ thành viên đang tập (không tự thêm thành viên đang Tạm nghỉ).
            </p>
          )}

          {error && (
            <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          {mode === 'edit' && editingWeek && canDelete && (
            <div className="pt-2 border-t border-slate-200">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-600 hover:underline"
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Xóa tuần này...</span>
                </button>
              ) : (
                (() => {
                  const weekRecords = ptRecords.filter(
                    (r) => r.weekId === editingWeek.id
                  );
                  const recordedCount = weekRecords.filter(
                    (r) =>
                      r.totalKm > 0 ||
                      r.nominationStatus !== 'none' ||
                      r.status !== 'Chưa đạt' ||
                      r.note.trim().length > 0
                  ).length;

                  return (
                    <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 space-y-2.5">
                      <p className="text-xs font-semibold text-rose-900 leading-relaxed tabular-nums">
                        {recordedCount > 0 ? (
                          <>
                            <strong>Cảnh báo:</strong> {editingWeek.title} đã có{' '}
                            <strong>
                              {recordedCount} học viên nhập dữ liệu KM / đánh giá
                            </strong>
                            . Xóa tuần sẽ xóa vĩnh viễn toàn bộ số liệu của tuần này.
                          </>
                        ) : (
                          <>
                            <strong>An toàn để xóa:</strong> {editingWeek.title}{' '}
                            chưa có học viên nào nhập KM (0 bản ghi có số liệu). Bạn chắc chắn muốn xóa tuần này?
                          </>
                        )}
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleConfirmDelete()}
                          className="px-3 py-1.5 rounded-lg bg-[#B53649] hover:bg-[#962B3C] text-white font-bold text-xs inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                          <span>
                            {submitting ? 'Đang xóa...' : 'Xác nhận xóa tuần'}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => setConfirmDelete(false)}
                          className="px-3 py-1.5 rounded-lg bg-surface border border-slate-300 text-slate-700 font-bold text-xs"
                        >
                          Giữ lại
                        </button>
                      </div>
                    </div>
                  );
                })()
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-surface text-slate-700 font-bold text-sm"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#177B82] hover:bg-[#126268] disabled:opacity-60 text-white font-bold text-sm"
            >
              <Check className="w-4 h-4" strokeWidth={1.75} />
              <span>
                {submitting
                  ? 'Đang lưu...'
                  : mode === 'create'
                    ? 'Tạo tuần mới'
                    : 'Lưu thay đổi'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
