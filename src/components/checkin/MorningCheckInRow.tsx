import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, Video, VideoOff } from 'lucide-react';
import {
  ATTENDANCE_OPTIONS,
  AttendanceButtonOption,
  CAMERA_OPTIONS,
  CameraButtonOption,
  DailyLog,
  DailyLogWriteScope,
  Member,
} from '../../types';
import { isLogMorningPerfect } from '../../utils/analytics';
import { MemberFunAvatar } from '../common/MemberFunAvatar';

interface MorningCheckInRowProps {
  member: Member;
  log: DailyLog | undefined;
  date: string;
  weekNumber: number;
  onChangeLog: (nextLog: DailyLog, scope?: DailyLogWriteScope) => void;
}

const ATTENDANCE_ACTIVE_STYLE: Record<AttendanceButtonOption, string> = {
  'Đúng giờ': 'bg-emerald-600 text-white border-emerald-600',
  Muộn: 'bg-amber-500 text-white border-amber-500',
  'Vắng CP': 'bg-sky-600 text-white border-sky-600',
  Vắng: 'bg-rose-600 text-white border-rose-600',
};

export const MorningCheckInRow: React.FC<MorningCheckInRowProps> = React.memo(({
  member,
  log,
  date,
  weekNumber,
  onChangeLog,
}) => {
  const current: DailyLog = log ?? {
    id: `log-${date}-${member.id}`,
    date,
    weekNumber,
    memberId: member.id,
    attendance: 'Chưa chấm',
    homework: 'Chưa chấm',
    camera: 'Chưa chấm',
    morningNote: '',
    homeworkFeedback: '',
    generalNote: '',
  };

  const [noteDraft, setNoteDraft] = useState(current.morningNote);
  const [noteFocused, setNoteFocused] = useState(false);
  const noteTimerRef = useRef<number | null>(null);
  const currentRef = useRef<DailyLog>(current);
  currentRef.current = current;
  const onChangeLogRef = useRef(onChangeLog);
  onChangeLogRef.current = onChangeLog;

  // Khi chuyển ngày hoặc học viên: đồng bộ ngay ô nháp
  useEffect(() => {
    if (noteTimerRef.current) {
      window.clearTimeout(noteTimerRef.current);
      noteTimerRef.current = null;
    }
    setNoteDraft(current.morningNote);
  }, [date, member.id]);

  // Khi nhận cập nhật từ xa (Realtime): chỉ cập nhật nếu người dùng không đang gõ trong ô
  useEffect(() => {
    if (!noteFocused) {
      setNoteDraft(current.morningNote);
    }
  }, [current.morningNote, noteFocused]);

  useEffect(() => {
    return () => {
      if (noteTimerRef.current) {
        window.clearTimeout(noteTimerRef.current);
      }
    };
  }, []);

  const flushMorningNote = (val: string) => {
    if (noteTimerRef.current) {
      window.clearTimeout(noteTimerRef.current);
      noteTimerRef.current = null;
    }
    if (val !== currentRef.current.morningNote) {
      onChangeLogRef.current(
        {
          ...currentRef.current,
          morningNote: val,
        },
        'morning'
      );
    }
  };

  const hasMorningData =
    current.attendance !== 'Chưa chấm' || current.camera !== 'Chưa chấm';
  const morningPerfect = hasMorningData && isLogMorningPerfect(current);

  const needsMorningNote =
    current.attendance === 'Muộn' ||
    current.attendance === 'Vắng' ||
    current.attendance === 'Vắng CP' ||
    current.camera === 'Không' ||
    noteDraft.trim().length > 0 ||
    current.morningNote.trim().length > 0;

  const handleAttendanceSelect = (status: AttendanceButtonOption) => {
    if (noteTimerRef.current) {
      window.clearTimeout(noteTimerRef.current);
      noteTimerRef.current = null;
    }

    // Bấm lại vào nút đang chọn -> gỡ về 'Chưa chấm'
    if (current.attendance === status) {
      const nextCamera =
        (status === 'Vắng' || status === 'Vắng CP') &&
        current.camera === 'Không'
          ? 'Chưa chấm'
          : current.camera;
      onChangeLog(
        {
          ...current,
          morningNote: noteDraft,
          attendance: 'Chưa chấm',
          camera: nextCamera,
        },
        'morning'
      );
      return;
    }

    let nextCamera = current.camera;
    if (status === 'Vắng' || status === 'Vắng CP') {
      nextCamera = 'Không';
    } else if (
      (current.attendance === 'Vắng' || current.attendance === 'Vắng CP') &&
      current.camera === 'Không'
    ) {
      nextCamera = 'Có';
    }

    onChangeLog(
      {
        ...current,
        morningNote: noteDraft,
        attendance: status,
        camera: nextCamera,
      },
      'morning'
    );
  };

  const handleCameraSelect = (camera: CameraButtonOption) => {
    if (noteTimerRef.current) {
      window.clearTimeout(noteTimerRef.current);
      noteTimerRef.current = null;
    }
    // Bấm lại vào nút đang chọn -> gỡ về 'Chưa chấm'
    const nextCamera = current.camera === camera ? 'Chưa chấm' : camera;
    onChangeLog(
      {
        ...current,
        morningNote: noteDraft,
        camera: nextCamera,
      },
      'morning'
    );
  };

  const handleResetMorning = () => {
    if (noteTimerRef.current) {
      window.clearTimeout(noteTimerRef.current);
      noteTimerRef.current = null;
    }
    setNoteDraft('');
    onChangeLog(
      {
        ...current,
        attendance: 'Chưa chấm',
        camera: 'Chưa chấm',
        morningNote: '',
      },
      'morning'
    );
  };

  const handleMorningNoteChange = (morningNote: string) => {
    setNoteDraft(morningNote);
    if (noteTimerRef.current) {
      window.clearTimeout(noteTimerRef.current);
    }
    noteTimerRef.current = window.setTimeout(() => {
      flushMorningNote(morningNote);
    }, 450);
  };

  const statusBadgeAndUndo = !hasMorningData ? (
    <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-semibold">
      Chưa chấm
    </span>
  ) : (
    <div className="inline-flex items-center gap-1.5">
      {morningPerfect ? (
        <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold">
          Đạt sáng
        </span>
      ) : (
        <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-amber-50 text-amber-900 border border-amber-200 text-xs font-bold">
          Lưu ý
        </span>
      )}
      <button
        type="button"
        onClick={handleResetMorning}
        title="Bỏ chấm sáng (đưa về Chưa chấm)"
        aria-label={`Bỏ chấm sáng ${member.fullName}`}
        className="tap-compact h-7 px-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-rose-50 hover:border-rose-200 text-slate-500 hover:text-rose-700 text-[11px] font-bold inline-flex items-center gap-1 transition-colors"
      >
        <RotateCcw className="w-3 h-3" strokeWidth={2} />
        <span>Bỏ chấm</span>
      </button>
    </div>
  );

  return (
    <article
      className={`w-full min-w-0 bg-surface rounded-2xl border p-3.5 sm:px-5 sm:py-4 transition-colors ${
        !hasMorningData
          ? 'border-slate-200'
          : morningPerfect
            ? 'border-emerald-200'
            : 'border-amber-300'
      }`}
    >
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3.5">
        {/* Member Identity + Mobile Status */}
        <div className="flex items-center justify-between gap-2.5 min-w-0 xl:w-72 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <MemberFunAvatar
              memberId={member.id}
              fullName={member.fullName}
              avatarUrl={member.avatarUrl}
              sizeClass="w-9 h-9"
              ringClass={
                morningPerfect
                  ? 'ring-2 ring-emerald-400'
                  : 'ring-2 ring-slate-200'
              }
            />
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                <span className="text-slate-400 font-semibold mr-1 tabular-nums">
                  #{member.stt}
                </span>
                {member.fullName}
              </h3>
              <p className="text-xs font-medium text-slate-500 truncate">
                {member.role}
              </p>
            </div>
          </div>

          <div className="shrink-0 xl:hidden">{statusBadgeAndUndo}</div>
        </div>

        {/* Compact Controls: Attendance + Camera */}
        <div className="flex flex-col md:flex-row md:items-center gap-3 flex-1 xl:justify-end">
          {/* 1. Vào lớp */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 shrink-0">
              Vào lớp
            </span>
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5">
              {ATTENDANCE_OPTIONS.map((option) => {
                const active = current.attendance === option;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => handleAttendanceSelect(option)}
                    aria-pressed={active}
                    title={
                      active
                        ? `Bấm lại để gỡ "${option}" về Chưa chấm`
                        : `Chọn "${option}"`
                    }
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs sm:text-sm font-bold border transition-colors ${
                      active
                        ? ATTENDANCE_ACTIVE_STYLE[option]
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    {option}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="hidden md:block h-7 w-px bg-slate-200 shrink-0" />

          {/* 2. Camera */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 shrink-0">
              Camera
            </span>
            <div className="grid grid-cols-2 gap-1.5 sm:flex">
              {CAMERA_OPTIONS.map((camOption) => {
                const active = current.camera === camOption;
                const isOn = camOption === 'Có';
                return (
                  <button
                    key={camOption}
                    type="button"
                    onClick={() => handleCameraSelect(camOption)}
                    aria-pressed={active}
                    title={
                      active
                        ? 'Bấm lại để gỡ trạng thái Camera về Chưa chấm'
                        : `Chọn Camera: ${isOn ? 'Có mở' : 'Không'}`
                    }
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs sm:text-sm font-bold border inline-flex items-center justify-center gap-1.5 transition-colors ${
                      active
                        ? isOn
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-ink text-white border-ink'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    {isOn ? (
                      <Video className="w-3.5 h-3.5" />
                    ) : (
                      <VideoOff className="w-3.5 h-3.5" />
                    )}
                    <span>{isOn ? 'Có mở' : 'Không'}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Desktop status pill + undo */}
          <div className="hidden xl:flex shrink-0 min-w-[144px] justify-end">
            {statusBadgeAndUndo}
          </div>
        </div>
      </div>

      {/* Tự động mở ô "Ghi chú buổi sáng" khi chọn Muộn / Vắng / Vắng CP / Không mở cam */}
      {needsMorningNote && (
        <div className="mt-3 pt-3 border-t border-amber-200/80">
          <label
            htmlFor={`morning-note-${member.id}`}
            className="block text-xs font-bold text-amber-900 mb-1.5"
          >
            Ghi chú buổi sáng
          </label>
          <input
            id={`morning-note-${member.id}`}
            type="text"
            value={noteDraft}
            onFocus={() => setNoteFocused(true)}
            onBlur={() => {
              setNoteFocused(false);
              flushMorningNote(noteDraft);
            }}
            onChange={(e) => handleMorningNoteChange(e.target.value)}
            placeholder="Nhập lý do hoặc số phút muộn, VD: Muộn 5 phút do kẹt xe..."
            className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-amber-50/50 focus:bg-surface border border-amber-200 focus:border-amber-500 text-sm text-slate-900 placeholder:text-slate-400 transition-colors"
          />
        </div>
      )}
    </article>
  );
});
