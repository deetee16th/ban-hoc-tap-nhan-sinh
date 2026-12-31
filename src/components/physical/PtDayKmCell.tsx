import React, { useEffect, useRef, useState } from 'react';
import { Bike, Footprints } from 'lucide-react';
import { PtDayEntry, PtDayKey, PtSportType } from '../../types';
import { formatKm, parseKmInput } from '../../utils/ptAnalytics';

interface PtDayKmCellProps {
  entry: PtDayEntry;
  canEdit: boolean;
  onCommit: (nextEntry: PtDayEntry) => void;
  compact?: boolean;
  isToday?: boolean;
  cellId?: string;
  dayKey?: PtDayKey;
  onNavigateRow?: (deltaRow: number, dayKey: PtDayKey) => void;
  onReadOnlyClick?: () => void;
}

export const PtDayKmCell: React.FC<PtDayKmCellProps> = React.memo(({
  entry,
  canEdit,
  onCommit,
  compact = false,
  isToday = false,
  cellId,
  dayKey,
  onNavigateRow,
  onReadOnlyClick,
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const [draft, setDraft] = useState(() =>
    entry.km > 0 ? formatKm(entry.km) : ''
  );
  const timerRef = useRef<number | null>(null);
  const lastCommittedRef = useRef<PtDayEntry>(entry);

  useEffect(() => {
    lastCommittedRef.current = entry;
    if (!isFocused) {
      setDraft(entry.km > 0 ? formatKm(entry.km) : '');
    }
  }, [entry, isFocused]);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const isBike = entry.sport === 'bike';

  if (!canEdit) {
    return (
      <div
        onClick={onReadOnlyClick}
        title={onReadOnlyClick ? 'Bấm Đăng nhập để nhập số KM' : undefined}
        className={`${
          compact ? 'h-9' : 'h-8'
        } px-1.5 rounded-lg border flex items-center justify-center gap-1 text-xs font-semibold tabular-nums ${
          onReadOnlyClick ? 'cursor-pointer hover:border-teal-400' : ''
        } ${
          isBike && entry.km > 0
            ? 'bg-sky-50 text-sky-900 border-sky-300'
            : entry.km > 0
              ? 'bg-teal-50/80 text-teal-900 border-teal-200'
              : isToday
                ? 'bg-teal-50/30 text-slate-400 border-teal-200/70'
                : 'bg-slate-50/70 text-slate-400 border-slate-200/80'
        }`}
      >
        {isBike && entry.km > 0 && (
          <Bike className="w-3 h-3 text-sky-600 shrink-0" strokeWidth={1.75} />
        )}
        <span>{entry.km > 0 ? formatKm(entry.km) : '—'}</span>
      </div>
    );
  }

  const flushValue = (rawValue: string, sport: PtSportType) => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const km = parseKmInput(rawValue);
    // Khi xóa trắng ô KM -> tự trả môn về 'run' để gỡ màu xanh xe đạp
    const effectiveSport: PtSportType =
      rawValue.trim() === '' || km === 0 ? 'run' : sport;
    if (
      km !== lastCommittedRef.current.km ||
      effectiveSport !== lastCommittedRef.current.sport
    ) {
      const next: PtDayEntry = { km, sport: effectiveSport };
      lastCommittedRef.current = next;
      onCommit(next);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (!/^[0-9.,]*$/.test(val)) return;
    setDraft(val);

    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      flushValue(val, entry.sport);
    }, 600);
  };

  const handleBlur = () => {
    setIsFocused(false);
    const parsed = parseKmInput(draft);
    setDraft(parsed > 0 ? formatKm(parsed) : '');
    flushValue(draft, entry.sport);
  };

  const handleSelectSport = (nextSport: PtSportType) => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const km = parseKmInput(draft);
    // Bấm lại vào Đạp xe khi đang ở Đạp xe -> gạt ngược về Chạy/Đi bộ
    const resolvedSport: PtSportType =
      nextSport === 'bike' && entry.sport === 'bike' ? 'run' : nextSport;
    const next: PtDayEntry = { km, sport: resolvedSport };
    lastCommittedRef.current = next;
    onCommit(next);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const keyLower = e.key.toLowerCase();
    // Phím tắt nhanh đổi môn ngay khi đang gõ: B hoặc X -> Đạp xe; R hoặc C -> Chạy/Đi bộ
    if (!e.ctrlKey && !e.metaKey && !e.altKey) {
      if (keyLower === 'b' || keyLower === 'x') {
        e.preventDefault();
        handleSelectSport('bike');
        return;
      }
      if (keyLower === 'r' || keyLower === 'c') {
        e.preventDefault();
        handleSelectSport('run');
        return;
      }
    }

    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      flushValue(draft, entry.sport);
      if (dayKey && onNavigateRow) {
        onNavigateRow(1, dayKey);
      } else {
        e.currentTarget.blur();
      }
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      flushValue(draft, entry.sport);
      if (dayKey && onNavigateRow) {
        onNavigateRow(-1, dayKey);
      }
    }
  };

  return (
    <div className="relative">
      <div
        className={`relative flex items-center rounded-lg border ${
          isBike
            ? 'bg-sky-50 border-sky-300'
            : isToday && entry.km === 0
              ? 'bg-teal-50/35 border-teal-200'
              : 'bg-surface border-slate-200 hover:border-slate-300'
        } ${
          isFocused
            ? 'ring-2 ring-[#177B82] border-[#177B82] bg-surface'
            : ''
        }`}
      >
        {isBike && (
          <Bike
            className="w-3 h-3 text-sky-600 ml-1 shrink-0 pointer-events-none"
            strokeWidth={1.75}
          />
        )}
        <input
          id={cellId}
          type="text"
          inputMode="decimal"
          value={draft}
          onFocus={(e) => {
            setIsFocused(true);
            e.currentTarget.select();
          }}
          onBlur={handleBlur}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          placeholder="0"
          aria-label="Nhập số km"
          className={`w-full ${
            compact ? 'h-9 text-sm' : 'h-8 text-xs'
          } px-1 text-center font-semibold tabular-nums bg-transparent focus:outline-none ${
            isBike ? 'text-sky-900' : 'text-slate-900'
          }`}
        />
      </div>

      {/* Thanh pill chọn nhanh Chạy/Đi bộ hoặc Đạp xe khi focus (căn mép thông minh trên Mobile để không tràn cạnh màn hình) */}
      {isFocused && (
        <div
          onMouseDown={(e) => e.preventDefault()}
          className={`absolute ${
            compact && (dayKey === 'd1' || dayKey === 'd5')
              ? 'left-0'
              : compact && dayKey === 'd4'
                ? 'right-0'
                : 'left-1/2 -translate-x-1/2'
          } bottom-full mb-1.5 z-40 inline-flex items-center p-0.5 rounded-xl bg-surface border border-slate-300 shadow-elevated whitespace-nowrap`}
        >
          <button
            type="button"
            onClick={() => handleSelectSport('run')}
            title="Phím tắt: C (Chạy/Đi bộ)"
            className={`tap-compact inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold transition-colors ${
              entry.sport === 'run'
                ? 'bg-[#177B82] text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Footprints className="w-3 h-3" strokeWidth={1.75} />
            <span>Chạy/Đi bộ</span>
          </button>
          <button
            type="button"
            onClick={() => handleSelectSport('bike')}
            title="Phím tắt: X (Đạp xe)"
            className={`tap-compact inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold transition-colors ${
              entry.sport === 'bike'
                ? 'bg-[#2A72A3] text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Bike className="w-3 h-3" strokeWidth={1.75} />
            <span>Đạp xe</span>
          </button>
        </div>
      )}
    </div>
  );
});
