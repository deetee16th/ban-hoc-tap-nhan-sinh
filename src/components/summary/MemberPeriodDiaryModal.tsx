import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Award,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  Clock,
  Sparkles,
  Video,
  X,
} from 'lucide-react';
import { getGroupVisualMeta, GroupId } from '../../types';
import {
  formatDateVN,
  getWeekdayVN,
  isLogPerfect,
} from '../../utils/analytics';
import { MemberPeriodSummaryRow } from '../../utils/summaryAnalytics';
import { MemberFunAvatar } from '../common/MemberFunAvatar';

interface MemberPeriodDiaryModalProps {
  row: MemberPeriodSummaryRow | null;
  periodTitle: string;
  periodSubtitle: string;
  groupDisplayName: string;
  onClose: () => void;
}

function getAttendanceBadgeClass(status: string): string {
  switch (status) {
    case 'Đúng giờ':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'Muộn':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'Vắng CP':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    case 'Vắng':
      return 'bg-rose-50 text-rose-800 border-rose-200';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200';
  }
}

function getCameraBadgeClass(
  camera: string,
  attendance: string
): { label: string; className: string } {
  if (attendance === 'Vắng' || attendance === 'Vắng CP') {
    return {
      label: 'Cam: Vắng mặt',
      className: 'bg-slate-100 text-slate-500 border-slate-200',
    };
  }
  if (camera === 'Có') {
    return {
      label: 'Cam: Mở',
      className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    };
  }
  if (camera === 'Không') {
    return {
      label: 'Cam: Tắt',
      className: 'bg-rose-50 text-rose-800 border-rose-200',
    };
  }
  return {
    label: 'Cam: Chưa chấm',
    className: 'bg-slate-100 text-slate-600 border-slate-200',
  };
}

function getHomeworkBadgeClass(status: string): string {
  switch (status) {
    case 'Đúng hạn':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'Muộn':
    case 'Muộn CP':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'Chưa nộp':
    case 'Không nộp':
      return 'bg-rose-50 text-rose-800 border-rose-200';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200';
  }
}

export const MemberPeriodDiaryModal: React.FC<MemberPeriodDiaryModalProps> = ({
  row,
  periodTitle,
  periodSubtitle,
  groupDisplayName,
  onClose,
}) => {
  useEffect(() => {
    if (!row) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [row, onClose]);

  if (!row || typeof document === 'undefined') return null;

  const { member } = row;
  const groupMeta = getGroupVisualMeta(member.group as GroupId);

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/55 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="member-period-diary-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl bg-surface border border-slate-200 shadow-2xl overflow-hidden text-slate-900">
        {/* Pinned Top Header */}
        <div className="flex items-start justify-between gap-3 px-4 sm:px-6 py-4 border-b border-slate-200 bg-surface shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <MemberFunAvatar
              memberId={member.id}
              fullName={member.fullName}
              avatarUrl={member.avatarUrl}
              sizeClass="w-12 h-12"
              ringClass="ring-2 ring-emerald-200"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="member-period-diary-title"
                  className="text-base sm:text-lg font-extrabold text-slate-900 truncate"
                >
                  {member.fullName}
                </h2>
                <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200 tabular-nums">
                  STT #{member.stt}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md text-xs font-bold border ${groupMeta.badgeBg} ${groupMeta.badgeText} ${groupMeta.badgeBorder}`}
                >
                  {groupDisplayName}
                </span>
                {row.lifecycle !== 'active' && (
                  <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                    {row.lifecycleLabel}
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm font-medium text-slate-500 mt-0.5">
                {periodTitle} • {periodSubtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ"
            className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
          {/* Honor Badges in Period */}
          {row.honorDetails.length > 0 && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-900 uppercase tracking-wide">
                <Award className="w-4 h-4 text-amber-700" strokeWidth={1.75} />
                <span>Ghi nhận Vinh danh trong kỳ</span>
              </div>
              <div className="space-y-1">
                {row.honorDetails.map((h) => (
                  <div
                    key={h.weekNumber}
                    className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-800"
                  >
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                        h.status === 'approved'
                          ? 'bg-amber-500 text-white border-amber-600'
                          : 'bg-surface text-amber-800 border-amber-300'
                      }`}
                    >
                      {h.weekLabel}:{' '}
                      {h.status === 'approved'
                        ? 'Đã duyệt vinh danh'
                        : 'Nhóm đề xuất'}
                    </span>
                    {h.reason && (
                      <span className="text-slate-700 font-medium">
                        “{h.reason}”
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4 Summary Metric Tiles */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                Kết quả kỳ
              </div>
              <div className="mt-1">
                {row.gradedDays === 0 ? (
                  <span className="inline-flex items-center gap-1 text-sm font-extrabold text-slate-500">
                    Chưa chấm
                  </span>
                ) : row.isPeriodQualified ? (
                  <span className="inline-flex items-center gap-1 text-sm font-extrabold text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />
                    Đạt chuẩn
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-sm font-extrabold text-rose-700 tabular-nums">
                    <AlertCircle className="w-4 h-4" strokeWidth={1.75} />
                    {row.totalIssues} lượt lưu ý
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums">
                Đã chấm: {row.gradedDays}/{row.eligibleDays} buổi
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div className="flex items-center gap-1 text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                <Clock className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Đúng giờ</span>
              </div>
              <div className="text-base font-extrabold text-slate-900 mt-1 tabular-nums">
                {row.onTimeCount}/{row.attendanceGradedDays}{' '}
                <span className="text-xs font-bold text-slate-500">
                  ({row.onTimeRate}%)
                </span>
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums">
                Muộn: {row.lateCount} • Vắng: {row.absentTotalCount}
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div className="flex items-center gap-1 text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                <Video className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Mở Camera</span>
              </div>
              <div className="text-base font-extrabold text-slate-900 mt-1 tabular-nums">
                {row.cameraOnCount}/{row.attendedCameraGradedDays}{' '}
                <span className="text-xs font-bold text-slate-500">
                  ({row.cameraRate}%)
                </span>
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums">
                Tắt cam khi có mặt: {row.cameraOffCount}
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div className="flex items-center gap-1 text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                <BookOpenCheck className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Bài tập</span>
              </div>
              <div className="text-base font-extrabold text-slate-900 mt-1 tabular-nums">
                {row.homeworkOnTimeCount}/{row.homeworkGradedDays}{' '}
                <span className="text-xs font-bold text-slate-500">
                  ({row.homeworkRate}%)
                </span>
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums">
                Muộn: {row.homeworkLateCount} • Thiếu: {row.homeworkMissingCount}
              </div>
            </div>
          </div>

          {/* Daily Timeline */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs sm:text-sm font-extrabold text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                <CalendarDays className="w-4 h-4 text-emerald-700" strokeWidth={1.75} />
                <span>Nhật ký từng buổi học ({row.dailyDetails.length} buổi)</span>
              </h3>
              {row.highlightCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-teal-50 text-teal-800 border border-teal-200 tabular-nums">
                  <Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} />
                  {row.highlightCount} Điểm sáng bài tập
                </span>
              )}
            </div>

            {row.dailyDetails.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
                Kỳ này chưa có ngày học nào được cấu hình.
              </div>
            ) : (
              <div className="space-y-2">
                {row.dailyDetails.map((detail) => {
                  const weekday = getWeekdayVN(detail.date);
                  const dateLabel = `${weekday} • ${formatDateVN(detail.date)}`;

                  if (detail.notJoinedYet) {
                    return (
                      <div
                        key={detail.date}
                        className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-slate-500"
                      >
                        <span className="font-bold tabular-nums">{dateLabel}</span>
                        <span>
                          Chưa tham gia lớp (vào từ{' '}
                          {formatDateVN(member.joinedDate)})
                        </span>
                      </div>
                    );
                  }

                  if (detail.inactiveOnDate) {
                    return (
                      <div
                        key={detail.date}
                        className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-slate-500"
                      >
                        <span className="font-bold tabular-nums">{dateLabel}</span>
                        <span>Đã tạm nghỉ / ngừng theo dõi</span>
                      </div>
                    );
                  }

                  if (!detail.log) {
                    return (
                      <div
                        key={detail.date}
                        className="rounded-xl border border-dashed border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-slate-500"
                      >
                        <span className="font-bold text-slate-700 tabular-nums">
                          {dateLabel}
                        </span>
                        <span>Chưa chấm điểm</span>
                      </div>
                    );
                  }

                  const { log } = detail;
                  const perfect = isLogPerfect(log);
                  const camBadge = getCameraBadgeClass(
                    log.camera,
                    log.attendance
                  );
                  const hasNotes =
                    Boolean(log.morningNote.trim()) ||
                    Boolean(log.homeworkFeedback.trim()) ||
                    Boolean(log.generalNote.trim());

                  return (
                    <div
                      key={detail.date}
                      className={`rounded-xl border px-3.5 py-3 space-y-2 ${
                        perfect
                          ? 'bg-surface border-slate-200'
                          : 'bg-amber-50/35 border-amber-200/80'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs sm:text-sm font-extrabold text-slate-900 tabular-nums">
                            {dateLabel}
                          </span>
                          {perfect && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              <CheckCircle2
                                className="w-3 h-3"
                                strokeWidth={1.75}
                              />
                              Trọn vẹn
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-md text-xs font-bold border ${getAttendanceBadgeClass(
                              log.attendance
                            )}`}
                          >
                            {log.attendance}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-xs font-bold border ${camBadge.className}`}
                          >
                            {camBadge.label}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-xs font-bold border ${getHomeworkBadgeClass(
                              log.homework
                            )}`}
                          >
                            Bài: {log.homework}
                          </span>
                        </div>
                      </div>

                      {hasNotes && (
                        <div className="space-y-1.5 pt-1 border-t border-slate-200/80 text-xs">
                          {log.morningNote.trim() && (
                            <div className="text-slate-700">
                              <strong className="font-bold text-amber-800">
                                Ghi chú sáng:
                              </strong>{' '}
                              {log.morningNote.trim()}
                            </div>
                          )}
                          {log.homeworkFeedback.trim() && (
                            <div className="rounded-lg bg-teal-50/70 border border-teal-200 px-2.5 py-1.5 text-teal-900">
                              <strong className="font-bold inline-flex items-center gap-1 mr-1">
                                <Sparkles
                                  className="w-3.5 h-3.5 inline"
                                  strokeWidth={1.75}
                                />
                                Điểm sáng bài tập:
                              </strong>
                              {log.homeworkFeedback.trim()}
                            </div>
                          )}
                          {log.generalNote.trim() && (
                            <div className="text-slate-600">
                              <strong className="font-bold text-slate-700">
                                Ghi chú chung:
                              </strong>{' '}
                              {log.generalNote.trim()}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Pinned Footer */}
        <div className="flex items-center justify-end px-4 sm:px-6 py-3 border-t border-slate-200 bg-slate-50 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-xl bg-ink text-white font-bold text-xs sm:text-sm hover:opacity-90 transition-opacity"
          >
            Đóng nhật ký
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
