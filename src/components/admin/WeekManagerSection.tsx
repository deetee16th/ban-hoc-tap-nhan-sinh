import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Check, Edit3, Plus, Trash2, X } from 'lucide-react';
import { DailyLog, LearningHonorRecord, WeekConfig } from '../../types';
import {
  addDaysToIsoDate,
  enumerateDatesInRange,
  formatDateVN,
  formatShortDateVN,
  getCurrentWeekMondayIso,
  getWeekdayVN,
  isLogGraded,
  isSundayIsoDate,
} from '../../utils/analytics';

interface WeekManagerSectionProps {
  weeks: WeekConfig[];
  logs: DailyLog[];
  learningHonors: LearningHonorRecord[];
  selectedWeek: number;
  canDeleteWeek: boolean;
  onSelectWeek: (weekNumber: number) => void;
  onSaveWeek: (week: WeekConfig) => void;
  onDeleteWeek: (weekNumber: number) => Promise<void>;
  onNotify: (text: string, tone?: 'success' | 'info') => void;
}

export const WeekManagerSection: React.FC<WeekManagerSectionProps> = ({
  weeks,
  logs,
  learningHonors,
  selectedWeek,
  canDeleteWeek,
  onSelectWeek,
  onSaveWeek,
  onDeleteWeek,
  onNotify,
}) => {
  const [editorMode, setEditorMode] = useState<'closed' | 'create' | 'edit'>(
    'closed'
  );
  const [editingWeekNumber, setEditingWeekNumber] = useState<number>(1);
  const [customLabelTouched, setCustomLabelTouched] = useState(false);
  const [label, setLabel] = useState('');
  const [topic, setTopic] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedDates, setSelectedDates] = useState<string[]>([]);
  const [error, setError] = useState('');

  // Modal xác nhận xóa tuần học
  const [confirmDeletingWeek, setConfirmDeletingWeek] =
    useState<WeekConfig | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const confirmCloseRef = useRef<() => void>(() => {});

  confirmCloseRef.current = () => {
    if (!isDeleting) {
      setConfirmDeletingWeek(null);
      setDeleteError('');
    }
  };

  useEffect(() => {
    if (!confirmDeletingWeek) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        confirmCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey, true);
    };
  }, [confirmDeletingWeek]);

  const nextWeekNumber = useMemo(() => {
    return weeks.reduce((max, w) => Math.max(max, w.weekNumber), 0) + 1;
  }, [weeks]);

  const dateRangeCandidates = useMemo(
    () => enumerateDatesInRange(startDate, endDate, 45),
    [startDate, endDate]
  );

  // Thống kê nhanh dữ liệu của từng tuần để hiển thị rõ ràng trên danh sách & trong hộp thoại xác nhận xóa
  const weekDataStatsByNumber = useMemo(() => {
    const map = new Map<
      number,
      { gradedLogCount: number; honorCount: number }
    >();
    for (const w of weeks) {
      const dateSet = new Set(w.studyDates);
      let gradedLogCount = 0;
      for (const l of logs) {
        const matchesWeek =
          w.studyDates.length > 0
            ? dateSet.has(l.date)
            : l.weekNumber === w.weekNumber;
        if (matchesWeek && isLogGraded(l)) {
          gradedLogCount += 1;
        }
      }
      let honorCount = 0;
      for (const h of learningHonors) {
        if (h.weekNumber === w.weekNumber && h.nominationStatus !== 'none') {
          honorCount += 1;
        }
      }
      map.set(w.weekNumber, { gradedLogCount, honorCount });
    }
    return map;
  }, [weeks, logs, learningHonors]);

  const openCreateForm = () => {
    const sorted = [...weeks].sort((a, b) => a.weekNumber - b.weekNumber);
    const latestWeek = sorted[sorted.length - 1];
    const defaultStart = latestWeek
      ? addDaysToIsoDate(latestWeek.endDate, 1)
      : getCurrentWeekMondayIso();
    const defaultEnd = addDaysToIsoDate(defaultStart, 6);
    const candidates = enumerateDatesInRange(defaultStart, defaultEnd);
    const defaultStudyDates = candidates.filter((d) => !isSundayIsoDate(d));

    setEditingWeekNumber(nextWeekNumber);
    setLabel(`Tuần ${nextWeekNumber}`);
    setCustomLabelTouched(false);
    setTopic('');
    setStartDate(defaultStart);
    setEndDate(defaultEnd);
    setSelectedDates(
      defaultStudyDates.length > 0 ? defaultStudyDates : candidates
    );
    setError('');
    setEditorMode('create');
  };

  const openEditForm = (week: WeekConfig) => {
    setEditingWeekNumber(week.weekNumber);
    setLabel(week.label);
    setCustomLabelTouched(true);
    setTopic(week.topic);
    setStartDate(week.startDate);
    setEndDate(week.endDate);
    setSelectedDates([...week.studyDates]);
    setError('');
    setEditorMode('edit');
  };

  const openConfirmDeleteModal = (week: WeekConfig) => {
    setDeleteError('');
    setConfirmDeletingWeek(week);
  };

  const handleDateRangeChange = (nextStart: string, nextEnd: string) => {
    setStartDate(nextStart);
    setEndDate(nextEnd);
    setError('');

    const candidates = enumerateDatesInRange(nextStart, nextEnd, 45);
    if (candidates.length === 0) {
      setSelectedDates([]);
      return;
    }

    // Giữ lại các ngày đã chọn nằm trong khoảng mới; nếu chưa có ngày nào khớp thì mặc định bỏ Chủ Nhật
    const candidateSet = new Set(candidates);
    const preserved = selectedDates.filter((d) => candidateSet.has(d));
    if (preserved.length > 0) {
      setSelectedDates(preserved);
    } else {
      const nonSundays = candidates.filter((d) => !isSundayIsoDate(d));
      setSelectedDates(nonSundays.length > 0 ? nonSundays : candidates);
    }
  };

  const handleSetPlusSixDays = () => {
    if (!startDate) return;
    handleDateRangeChange(startDate, addDaysToIsoDate(startDate, 6));
  };

  const toggleDate = (date: string) => {
    setSelectedDates((prev) =>
      prev.includes(date)
        ? prev.filter((d) => d !== date)
        : [...prev, date].sort((a, b) => a.localeCompare(b))
    );
    if (error) setError('');
  };

  const handleSelectAllDates = () => {
    setSelectedDates(dateRangeCandidates);
    if (error) setError('');
  };

  const handleSelectNoSunday = () => {
    setSelectedDates(dateRangeCandidates.filter((d) => !isSundayIsoDate(d)));
    if (error) setError('');
  };

  const handleClearAllDates = () => {
    setSelectedDates([]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedWeekNum = Math.max(1, Math.floor(Number(editingWeekNumber) || 1));
    if (
      editorMode === 'create' &&
      weeks.some((w) => w.weekNumber === parsedWeekNum)
    ) {
      setError(
        `Tuần số ${parsedWeekNum} đã tồn tại. Vui lòng chọn số thứ tự tuần khác hoặc bấm Sửa lịch tuần đó.`
      );
      return;
    }
    if (!label.trim()) {
      setError('Vui lòng nhập tên tuần học (VD: Tuần 3).');
      return;
    }
    if (!startDate || !endDate || startDate > endDate) {
      setError('Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.');
      return;
    }
    if (selectedDates.length === 0) {
      setError('Vui lòng tick chọn ít nhất 1 ngày có buổi học trong tuần.');
      return;
    }

    const saved: WeekConfig = {
      weekNumber: parsedWeekNum,
      label: label.trim(),
      topic: topic.trim(),
      startDate,
      endDate,
      studyDates: [...selectedDates].sort((a, b) => a.localeCompare(b)),
    };

    onSaveWeek(saved);
    onSelectWeek(saved.weekNumber);
    setEditorMode('closed');
    onNotify(
      editorMode === 'edit'
        ? `Đã cập nhật lịch học cho ${saved.label} (${saved.studyDates.length} buổi).`
        : `Đã tạo ${saved.label} với ${saved.studyDates.length} buổi học!`
    );
  };

  const handleConfirmDeleteWeek = async () => {
    if (!confirmDeletingWeek || isDeleting) return;
    setIsDeleting(true);
    setDeleteError('');
    try {
      const target = confirmDeletingWeek;
      await onDeleteWeek(target.weekNumber);
      if (
        editorMode === 'edit' &&
        editingWeekNumber === target.weekNumber
      ) {
        setEditorMode('closed');
      }
      setConfirmDeletingWeek(null);
      onNotify(`Đã xóa ${target.label} khỏi danh sách tuần học.`, 'info');
    } catch (err) {
      setDeleteError(
        err instanceof Error
          ? err.message
          : 'Không thể xóa tuần học. Vui lòng thử lại.'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const editingTargetWeek = useMemo(
    () => weeks.find((w) => w.weekNumber === editingWeekNumber) ?? null,
    [weeks, editingWeekNumber]
  );

  const confirmWeekStats = confirmDeletingWeek
    ? weekDataStatsByNumber.get(confirmDeletingWeek.weekNumber) ?? {
        gradedLogCount: 0,
        honorCount: 0,
      }
    : { gradedLogCount: 0, honorCount: 0 };

  const confirmHasData =
    confirmWeekStats.gradedLogCount > 0 || confirmWeekStats.honorCount > 0;

  return (
    <section className="xl:col-span-7 bg-surface rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
            Quản lý Tuần học linh hoạt ({weeks.length})
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Chọn khoảng ngày bất kỳ, tick các ngày có buổi học thực tế hoặc xóa tuần tạo nhầm
          </p>
        </div>

        {editorMode === 'closed' && (
          <button
            type="button"
            onClick={openCreateForm}
            className="self-start sm:self-center inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm tuần mới</span>
          </button>
        )}
      </div>

      {/* Danh sách tuần hiện có */}
      {weeks.length === 0 ? (
        <div className="rounded-xl bg-slate-50 border border-dashed border-slate-300 p-6 text-center space-y-2">
          <p className="text-sm font-bold text-slate-700">
            Chưa có tuần học nào trong danh sách
          </p>
          <p className="text-xs text-slate-500">
            Bấm nút &ldquo;Thêm tuần mới&rdquo; ở góc phải để tạo lịch học đầu tiên cho lớp.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {weeks.map((week) => {
            const isCurrent = week.weekNumber === selectedWeek;
            const isEditingThis =
              editorMode === 'edit' && editingWeekNumber === week.weekNumber;
            const dataStats = weekDataStatsByNumber.get(week.weekNumber);

            return (
              <div
                key={week.weekNumber}
                className={`rounded-xl border p-4 space-y-2.5 transition-colors ${
                  isEditingThis
                    ? 'bg-sky-50/70 border-sky-300 ring-1 ring-sky-200'
                    : isCurrent
                      ? 'bg-emerald-50/70 border-emerald-200'
                      : 'bg-slate-50/60 border-slate-200'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 text-sm sm:text-base flex flex-wrap items-center gap-2">
                      <span>
                        {week.label}
                        {week.topic ? `: ${week.topic}` : ''}
                      </span>
                      {dataStats && dataStats.gradedLogCount === 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200/80 text-slate-600">
                          Chưa chấm điểm
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      Khoảng thời gian: {formatDateVN(week.startDate)} –{' '}
                      {formatDateVN(week.endDate)} •{' '}
                      <strong className="text-slate-700">
                        {week.studyDates.length} buổi học
                      </strong>
                      {dataStats && dataStats.gradedLogCount > 0 && (
                        <span>
                          {' '}
                          • {dataStats.gradedLogCount} lượt đã chấm
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditForm(week)}
                      className="inline-flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-lg bg-surface hover:bg-slate-100 border border-slate-200 text-slate-700"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Sửa tuần</span>
                    </button>

                    {canDeleteWeek && (
                      <button
                        type="button"
                        onClick={() => openConfirmDeleteModal(week)}
                        aria-label={`Xóa ${week.label}`}
                        className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Xóa</span>
                      </button>
                    )}

                    {isCurrent ? (
                      <span className="text-xs font-bold px-3 py-1.5 rounded-lg bg-emerald-600 text-white">
                        Đang xem
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSelectWeek(week.weekNumber)}
                        className="text-xs font-bold px-3 py-1.5 rounded-lg bg-surface border border-slate-200 text-slate-700 hover:bg-slate-100"
                      >
                        Chọn tuần
                      </button>
                    )}
                  </div>
                </div>

                {/* Preview các ngày học đã chọn */}
                <div className="flex flex-wrap gap-1.5">
                  {week.studyDates.map((d) => (
                    <span
                      key={d}
                      className="px-2 py-0.5 rounded-lg bg-surface border border-slate-200 text-[11px] font-bold text-slate-700 tabular-nums"
                    >
                      {getWeekdayVN(d)} {formatShortDateVN(d)}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Form Tạo mới / Chỉnh sửa Tuần học */}
      {editorMode !== 'closed' && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl bg-sky-50/50 border border-sky-200 p-4 sm:p-5 space-y-4 animate-fade-in"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-extrabold text-slate-900">
              {editorMode === 'edit'
                ? `Chỉnh sửa ${label || `Tuần ${editingWeekNumber}`}`
                : `Tạo tuần học mới (Tuần ${editingWeekNumber})`}
            </h3>
            <button
              type="button"
              onClick={() => setEditorMode('closed')}
              aria-label="Đóng biểu mẫu tuần"
              className="tap-compact p-1.5 rounded-lg text-slate-500 hover:bg-surface hover:text-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="week-number-input"
                className="block text-xs font-bold text-slate-600 mb-1"
              >
                Tuần số *
              </label>
              <input
                id="week-number-input"
                type="number"
                min={1}
                disabled={editorMode === 'edit'}
                value={editingWeekNumber}
                onChange={(e) => {
                  const num = Math.max(1, Number(e.target.value) || 1);
                  setEditingWeekNumber(num);
                  if (!customLabelTouched) {
                    setLabel(`Tuần ${num}`);
                  }
                  if (error) setError('');
                }}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-surface border border-slate-300 text-sm font-bold text-slate-900 tabular-nums disabled:opacity-60"
              />
            </div>

            <div className="sm:col-span-3">
              <label
                htmlFor="week-label-input"
                className="block text-xs font-bold text-slate-600 mb-1"
              >
                Tên tuần *
              </label>
              <input
                id="week-label-input"
                type="text"
                value={label}
                onChange={(e) => {
                  setLabel(e.target.value);
                  setCustomLabelTouched(true);
                  if (error) setError('');
                }}
                placeholder="VD: Tuần 3"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-surface border border-slate-300 text-sm font-bold text-slate-900"
              />
            </div>

            <div className="sm:col-span-7">
              <label
                htmlFor="week-topic-input"
                className="block text-xs font-bold text-slate-600 mb-1"
              >
                Chủ đề tuần (tùy chọn)
              </label>
              <input
                id="week-topic-input"
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="VD: Thực hành lắng nghe & kỷ luật đều đặn"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-surface border border-slate-300 text-sm text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="week-start-input"
                className="block text-xs font-bold text-slate-600 mb-1"
              >
                Ngày bắt đầu *
              </label>
              <input
                id="week-start-input"
                type="date"
                value={startDate}
                onChange={(e) => handleDateRangeChange(e.target.value, endDate)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-surface border border-slate-300 text-sm font-semibold text-slate-900 tabular-nums"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="week-end-input"
                  className="block text-xs font-bold text-slate-600"
                >
                  Ngày kết thúc *
                </label>
                <button
                  type="button"
                  onClick={handleSetPlusSixDays}
                  className="tap-compact text-[11px] font-bold text-emerald-700 hover:underline"
                >
                  Đặt +6 ngày
                </button>
              </div>
              <input
                id="week-end-input"
                type="date"
                value={endDate}
                onChange={(e) =>
                  handleDateRangeChange(startDate, e.target.value)
                }
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-surface border border-slate-300 text-sm font-semibold text-slate-900 tabular-nums"
              />
            </div>
          </div>

          {/* Checkbox các ngày trong khoảng thời gian */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700 tabular-nums">
                Tick chọn các ngày có buổi học ({selectedDates.length}/
                {dateRangeCandidates.length} ngày):
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={handleSelectAllDates}
                  className="tap-compact px-2.5 py-1 rounded-lg bg-surface hover:bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-700"
                >
                  Chọn tất cả
                </button>
                <button
                  type="button"
                  onClick={handleSelectNoSunday}
                  className="tap-compact px-2.5 py-1 rounded-lg bg-surface hover:bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-700"
                >
                  Bỏ Chủ Nhật
                </button>
                <button
                  type="button"
                  onClick={handleClearAllDates}
                  className="tap-compact px-2.5 py-1 rounded-lg bg-surface hover:bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-500"
                >
                  Bỏ chọn hết
                </button>
              </div>
            </div>

            {dateRangeCandidates.length === 0 ? (
              <p className="text-xs text-rose-600 font-semibold">
                Vui lòng chọn ngày bắt đầu nhỏ hơn hoặc bằng ngày kết thúc.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {dateRangeCandidates.map((d) => {
                  const checked = selectedDates.includes(d);
                  const isSun = isSundayIsoDate(d);
                  return (
                    <label
                      key={d}
                      className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer tabular-nums transition-colors ${
                        checked
                          ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                          : 'bg-surface border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleDate(d)}
                        className="w-4 h-4 rounded accent-emerald-600 shrink-0"
                      />
                      <span className={isSun ? 'text-rose-700' : ''}>
                        {getWeekdayVN(d)} {formatShortDateVN(d)}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {error && (
            <p className="text-xs sm:text-sm font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-sky-200/70">
            <div>
              {editorMode === 'edit' && canDeleteWeek && editingTargetWeek && (
                <button
                  type="button"
                  onClick={() => openConfirmDeleteModal(editingTargetWeek)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold text-xs sm:text-sm transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Xóa tuần này...</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5 ml-auto">
              <button
                type="button"
                onClick={() => setEditorMode('closed')}
                className="px-4 py-2 rounded-xl bg-surface border border-slate-300 text-slate-700 font-bold text-sm"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm"
              >
                <Check className="w-4 h-4" />
                <span>
                  {editorMode === 'edit' ? 'Lưu lịch học' : 'Tạo tuần học'}
                </span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Bảng Xác Nhận Xóa Tuần Học (Portal z-[90]) */}
      {confirmDeletingWeek &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[90] bg-black/60 dark:bg-black/75 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-delete-learning-week-title"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && !isDeleting) {
                setConfirmDeletingWeek(null);
                setDeleteError('');
              }
            }}
          >
            <div
              className="bg-surface border border-slate-200 rounded-2xl shadow-elevated w-full max-w-md p-5 sm:p-6 space-y-4 text-slate-900"
              onMouseDown={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-5 h-5" strokeWidth={1.85} />
                  </div>
                  <div>
                    <h3
                      id="confirm-delete-learning-week-title"
                      className="text-base sm:text-lg font-extrabold text-slate-900"
                    >
                      Xác nhận xóa {confirmDeletingWeek.label}?
                    </h3>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {formatDateVN(confirmDeletingWeek.startDate)} –{' '}
                      {formatDateVN(confirmDeletingWeek.endDate)} (
                      {confirmDeletingWeek.studyDates.length} buổi học)
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => {
                    setConfirmDeletingWeek(null);
                    setDeleteError('');
                  }}
                  aria-label="Đóng hộp thoại xác nhận"
                  className="tap-compact p-1.5 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {confirmHasData ? (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 space-y-1.5 text-xs sm:text-sm text-rose-900 leading-relaxed">
                  <div className="font-extrabold text-rose-800">
                    Cảnh báo mất dữ liệu đã chấm:
                  </div>
                  <p className="tabular-nums">
                    Tuần này đang có{' '}
                    <strong>
                      {confirmWeekStats.gradedLogCount} lượt điểm danh / chấm bài
                    </strong>
                    {confirmWeekStats.honorCount > 0 && (
                      <>
                        {' '}
                        và{' '}
                        <strong>
                          {confirmWeekStats.honorCount} đề xuất vinh danh
                        </strong>
                      </>
                    )}
                    . Nếu xóa tuần, toàn bộ dữ liệu học tập của{' '}
                    <strong>{confirmDeletingWeek.label}</strong> sẽ bị xóa vĩnh viễn và không thể khôi phục.
                  </p>
                </div>
              ) : (
                <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3.5 text-xs sm:text-sm text-emerald-900 leading-relaxed">
                  <strong>An toàn để xóa:</strong> {confirmDeletingWeek.label} hiện{' '}
                  <strong>chưa có lượt chấm điểm hay đề xuất vinh danh nào</strong>. Bạn có thể yên tâm xóa nếu vừa tạo nhầm tuần.
                </div>
              )}

              {deleteError && (
                <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                  {deleteError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => {
                    setConfirmDeletingWeek(null);
                    setDeleteError('');
                  }}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 bg-surface hover:bg-slate-50 text-slate-700 font-bold text-xs sm:text-sm"
                >
                  Giữ lại tuần
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => void handleConfirmDeleteWeek()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-bold text-xs sm:text-sm transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>
                    {isDeleting
                      ? 'Đang xóa...'
                      : `Xác nhận xóa ${confirmDeletingWeek.label}`}
                  </span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </section>
  );
};
