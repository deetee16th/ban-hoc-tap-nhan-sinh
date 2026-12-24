import React, { useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Award, Bike, Calendar, Footprints, Target, X } from 'lucide-react';
import {
  getGroupDisplayName,
  GroupId,
  Member,
  PtWeek,
  PtWeeklyRecord,
} from '../../types';
import { formatShortDateVN } from '../../utils/analytics';
import { computeMemberPtJourney, formatKm } from '../../utils/ptAnalytics';
import { getPtGroupPill, getPtStatusPillClass } from './PtStyleHelpers';

interface MemberJourneyModalProps {
  member: Member | null;
  ptWeeks: PtWeek[];
  ptRecords: PtWeeklyRecord[];
  groupNames: Record<GroupId, string>;
  onClose: () => void;
}

export const MemberJourneyModal: React.FC<MemberJourneyModalProps> = ({
  member,
  ptWeeks,
  ptRecords,
  groupNames,
  onClose,
}) => {
  const journey = useMemo(() => {
    if (!member) return null;
    return computeMemberPtJourney(member, ptWeeks, ptRecords);
  }, [member, ptWeeks, ptRecords]);

  useEffect(() => {
    if (!member) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey, true);
    };
  }, [member, onClose]);

  if (!member || !journey) return null;

  const maxScale = Math.max(journey.peakWeekKm, 1);

  return createPortal(
    <div
      className="fixed inset-0 z-[90] bg-black/60 dark:bg-black/75 flex items-center justify-center p-3 sm:p-5 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="member-journey-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="bg-surface border border-slate-200 rounded-2xl shadow-elevated w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3 bg-slate-50">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-slate-200 text-slate-700 tabular-nums">
                #{member.stt}
              </span>
              <h2
                id="member-journey-title"
                className="text-lg sm:text-xl font-extrabold text-slate-900 truncate"
              >
                {member.fullName}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-bold border ${getPtGroupPill(member.group)}`}
              >
                {getGroupDisplayName(member.group, groupNames)}
              </span>

              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold border border-teal-200 bg-teal-50 text-teal-800 tabular-nums">
                <Target className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>
                  Mục tiêu cuối khóa:{' '}
                  {member.finalGoal ? member.finalGoal : 'Chưa đặt'}
                </span>
              </span>

              {member.isActive === false && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full font-bold bg-slate-200 text-slate-700">
                  Tạm nghỉ
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ"
            className="tap-compact p-2 rounded-xl text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
          >
            <X className="w-5 h-5" strokeWidth={1.75} />
          </button>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3 p-4 sm:px-5 border-b border-slate-200">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Tuần Đạt
            </div>
            <div className="mt-1 text-lg sm:text-xl font-extrabold text-teal-700 tabular-nums">
              {journey.achievedWeeks}/{journey.participatedWeeks}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <Footprints className="w-3.5 h-3.5 text-teal-600" strokeWidth={1.75} />
              <span>Tích lũy Chạy</span>
            </div>
            <div className="mt-1 text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums">
              {formatKm(journey.cumulativeRunKm)} km
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <Bike className="w-3.5 h-3.5 text-sky-600" strokeWidth={1.75} />
              <span>Tích lũy Đạp xe</span>
            </div>
            <div className="mt-1 text-lg sm:text-xl font-extrabold text-sky-700 tabular-nums">
              {formatKm(journey.cumulativeBikeKm)} km
            </div>
          </div>
        </div>

        {/* Weekly Timeline */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-bold uppercase tracking-wider">
              Lịch sử rèn luyện từng tuần
            </span>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#177B82] inline-block" />
                Chạy/Đi bộ
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#3A8BC0] inline-block" />
                Đạp xe
              </span>
            </div>
          </div>

          {journey.entries.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
              Chưa có dữ liệu ghi nhận tuần nào cho học viên này.
            </div>
          ) : (
            <div className="space-y-2.5">
              {journey.entries.map((entry) => {
                const runPct = Math.round((entry.runKm / maxScale) * 100);
                const bikePct = Math.round((entry.bikeKm / maxScale) * 100);

                return (
                  <div
                    key={entry.week.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Calendar
                          className="w-4 h-4 text-teal-600 shrink-0"
                          strokeWidth={1.75}
                        />
                        <span className="font-bold text-sm text-slate-900">
                          {entry.week.title}
                        </span>
                        <span className="text-xs text-slate-500 tabular-nums">
                          ({formatShortDateVN(entry.week.startDate)} -{' '}
                          {formatShortDateVN(entry.week.endDate)})
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {entry.record.nominationStatus === 'approved' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border bg-amber-100 text-amber-900 border-amber-300">
                            <Award className="w-3.5 h-3.5" strokeWidth={1.75} />
                            <span>Vinh danh</span>
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${getPtStatusPillClass(
                            entry.record.status
                          )}`}
                        >
                          {entry.record.status}
                        </span>
                      </div>
                    </div>

                    {/* Stacked Progress Bar */}
                    <div className="space-y-1">
                      <div className="h-3 w-full rounded-full bg-slate-200 overflow-hidden flex">
                        {entry.runKm > 0 && (
                          <div
                            className="h-full bg-[#177B82] transition-all"
                            style={{ width: `${Math.max(runPct, 3)}%` }}
                            title={`Chạy/Đi bộ: ${formatKm(entry.runKm)} km`}
                          />
                        )}
                        {entry.bikeKm > 0 && (
                          <div
                            className="h-full bg-[#3A8BC0] transition-all"
                            style={{ width: `${Math.max(bikePct, 3)}%` }}
                            title={`Đạp xe: ${formatKm(entry.bikeKm)} km`}
                          />
                        )}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                        <div className="flex items-center gap-3">
                          <span className="font-bold text-slate-800">
                            Chạy: {formatKm(entry.runKm)} km
                          </span>
                          {entry.bikeKm > 0 && (
                            <span className="font-bold text-sky-700 inline-flex items-center gap-1">
                              <Bike className="w-3.5 h-3.5" strokeWidth={1.75} />
                              <span>{formatKm(entry.bikeKm)} km</span>
                            </span>
                          )}
                        </div>
                        <span className="text-slate-500 font-semibold">
                          Tổng: {formatKm(entry.totalKm)} km
                        </span>
                      </div>
                    </div>

                    {entry.record.note.trim() && (
                      <p className="text-xs text-slate-700 bg-surface border border-slate-200 rounded-lg px-3 py-2 whitespace-normal break-words">
                        {entry.record.note}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
