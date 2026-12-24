import React, { useEffect, useRef, useState } from 'react';
import { Calendar } from 'lucide-react';
import { getWeekdayVN } from '../../utils/analytics';

export interface SmartDatePreset {
  label: string;
  value: string; // YYYY-MM-DD
}

export interface SmartDateInputProps {
  id?: string;
  value: string; // YYYY-MM-DD hoặc ''
  onChange: (nextIsoDate: string) => void;
  placeholder?: string;
  disabled?: boolean;
  presets?: SmartDatePreset[];
  accent?: 'emerald' | 'teal';
  className?: string;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(year, month - 1, day);
  return (
    dt.getFullYear() === year &&
    dt.getMonth() === month - 1 &&
    dt.getDate() === day
  );
}

function toIsoDate(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function isoToVnDisplay(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return '';
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (!isValidCalendarDate(y, mo, d)) return '';
  return `${pad2(d)}/${pad2(mo)}/${y}`;
}

function parseFlexibleVnDate(raw: string): string | null {
  const clean = raw.trim();
  if (!clean) return null;

  // Hỗ trợ dán định dạng ISO: YYYY-MM-DD, YYYY/MM/DD, YYYY.MM.DD
  const isoMatch = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(clean);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const mo = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    return isValidCalendarDate(y, mo, d) ? toIsoDate(y, mo, d) : null;
  }

  // Hỗ trợ gõ tắt tiếng Việt: D/M/YYYY, DD-MM-YYYY, DD.MM.YYYY, D/M/YY, DD/MM
  const vnMatch = /^(\d{1,2})[-/.](\d{1,2})(?:[-/.](\d{2}|\d{4}))?$/.exec(clean);
  if (vnMatch) {
    const d = Number(vnMatch[1]);
    const mo = Number(vnMatch[2]);
    const y = vnMatch[3]
      ? vnMatch[3].length === 2
        ? 2000 + Number(vnMatch[3])
        : Number(vnMatch[3])
      : new Date().getFullYear();
    return isValidCalendarDate(y, mo, d) ? toIsoDate(y, mo, d) : null;
  }

  // Hỗ trợ gõ liền 8 chữ số: DDMMYYYY
  const compactMatch = /^(\d{2})(\d{2})(\d{4})$/.exec(clean);
  if (compactMatch) {
    const d = Number(compactMatch[1]);
    const mo = Number(compactMatch[2]);
    const y = Number(compactMatch[3]);
    return isValidCalendarDate(y, mo, d) ? toIsoDate(y, mo, d) : null;
  }

  return null;
}

function autoFormatTyping(nextRaw: string, prevDraft: string): string {
  const normalized = nextRaw
    .replace(/[^\d/.-]/g, '')
    .replace(/[.-]/g, '/')
    .replace(/\/+/g, '/');

  // Nếu người dùng dán cả chuỗi YYYY-MM-DD -> chuyển sang DD/MM/YYYY ngay
  const pastedIso = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(normalized.trim());
  if (pastedIso) {
    const y = Number(pastedIso[1]);
    const mo = Number(pastedIso[2]);
    const d = Number(pastedIso[3]);
    if (isValidCalendarDate(y, mo, d)) {
      return `${pad2(d)}/${pad2(mo)}/${y}`;
    }
  }

  // Khi đang xóa (Backspace/Delete), tuyệt đối không tự chèn lại dấu '/'
  if (nextRaw.length < prevDraft.length) {
    return normalized;
  }

  if (!normalized.includes('/')) {
    const digits = normalized.replace(/\D/g, '').slice(0, 8);
    if (digits.length <= 1) return digits;
    if (digits.length === 2) return `${digits}/`;
    if (digits.length === 3) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
    if (digits.length === 4) {
      return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/`;
    }
    return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
  }

  const parts = normalized.split('/').slice(0, 3);
  const trailingSlash = normalized.endsWith('/');

  let dayPart = parts[0].replace(/\D/g, '').slice(0, 2);
  let monthPart = (parts[1] ?? '').replace(/\D/g, '').slice(0, 2);
  const yearPart = (parts[2] ?? '').replace(/\D/g, '').slice(0, 4);

  // Tự thêm số 0 nếu người dùng chủ động gõ '/' sau 1 chữ số (VD: '5/' -> '05/', '05/9/' -> '05/09/')
  if (parts.length >= 2 && dayPart.length === 1) {
    dayPart = `0${dayPart}`;
  }
  if (parts.length >= 3 && monthPart.length === 1) {
    monthPart = `0${monthPart}`;
  }

  if (parts.length === 1) {
    if (dayPart.length === 2) return `${dayPart}/`;
    return trailingSlash && dayPart ? `${dayPart}/` : dayPart;
  }

  if (parts.length === 2) {
    if (monthPart.length === 2) return `${dayPart}/${monthPart}/`;
    return trailingSlash && monthPart
      ? `${dayPart}/${monthPart}/`
      : `${dayPart}/${monthPart}`;
  }

  return `${dayPart}/${monthPart}/${yearPart}`;
}

export const SmartDateInput: React.FC<SmartDateInputProps> = ({
  id,
  value,
  onChange,
  placeholder = 'dd/mm/yyyy',
  disabled = false,
  presets,
  accent = 'emerald',
  className = '',
}) => {
  const [draft, setDraft] = useState<string>(() => isoToVnDisplay(value));
  const [isInvalid, setIsInvalid] = useState(false);
  const isFocusedRef = useRef(false);
  const lastEmittedRef = useRef<string>(value);
  const pickerRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    // Đồng bộ khi prop value đổi từ bên ngoài (mở modal, bấm chip chọn nhanh, bấm "Đặt +6 ngày"...)
    // Không xóa nhầm chuỗi người dùng đang gõ dở hoặc chuỗi lỗi khi chính component vừa phát onChange('')
    if (value === lastEmittedRef.current) {
      return;
    }
    lastEmittedRef.current = value;
    if (!value) {
      if (!isFocusedRef.current && !isInvalid) {
        setDraft('');
      }
      return;
    }
    const display = isoToVnDisplay(value);
    if (display) {
      setDraft(display);
      setIsInvalid(false);
    }
  }, [value, isInvalid]);

  const emitValue = (nextIso: string) => {
    lastEmittedRef.current = nextIso;
    onChange(nextIso);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextRaw = e.target.value;
    const formatted = autoFormatTyping(nextRaw, draft);
    setDraft(formatted);
    if (isInvalid) setIsInvalid(false);

    if (formatted.trim() === '') {
      emitValue('');
      return;
    }

    if (/^\d{2}\/\d{2}\/\d{4}$/.test(formatted)) {
      const parsed = parseFlexibleVnDate(formatted);
      if (parsed) {
        emitValue(parsed);
      }
    }
  };

  const commitDraft = (rawDraft = draft): boolean => {
    const trimmed = rawDraft.trim();
    if (!trimmed) {
      setDraft('');
      setIsInvalid(false);
      if (value !== '') emitValue('');
      return true;
    }

    const parsed = parseFlexibleVnDate(trimmed);
    if (parsed) {
      setDraft(isoToVnDisplay(parsed));
      setIsInvalid(false);
      emitValue(parsed);
      return true;
    }

    setIsInvalid(true);
    emitValue('');
    return false;
  };

  const handleBlur = () => {
    isFocusedRef.current = false;
    commitDraft();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      const ok = commitDraft();
      if (!ok) {
        e.preventDefault();
      }
    }
  };

  const handleOpenPicker = () => {
    if (disabled || !pickerRef.current) return;
    try {
      const el = pickerRef.current as HTMLInputElement & {
        showPicker?: () => void;
      };
      if (typeof el.showPicker === 'function') {
        el.showPicker();
        return;
      }
    } catch {
      // Fallback sang click() bên dưới nếu trình duyệt không cho gọi showPicker()
    }
    pickerRef.current.click();
  };

  const handlePickerChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextIso = e.target.value;
    if (!nextIso) return;
    setIsInvalid(false);
    setDraft(isoToVnDisplay(nextIso));
    emitValue(nextIso);
  };

  const weekdayLabel = value ? getWeekdayVN(value) : '';
  const isTeal = accent === 'teal';

  const focusBorderClass = isTeal
    ? 'focus-within:border-teal-600 focus-within:ring-1 focus-within:ring-teal-500/30'
    : 'focus-within:border-emerald-600 focus-within:ring-1 focus-within:ring-emerald-500/30';

  const activePresetClass = isTeal
    ? 'bg-[#177B82] border-[#177B82] text-white'
    : 'bg-emerald-600 border-emerald-600 text-white';

  const idlePresetClass = isTeal
    ? 'bg-slate-50 hover:bg-teal-50 border-slate-200 hover:border-teal-300 text-slate-700 hover:text-teal-800'
    : 'bg-slate-50 hover:bg-emerald-50 border-slate-200 hover:border-emerald-300 text-slate-700 hover:text-emerald-800';

  return (
    <div className={className}>
      <div
        className={`relative flex items-center w-full min-h-[42px] rounded-xl bg-surface border transition-colors ${
          isInvalid
            ? 'border-rose-400 ring-1 ring-rose-300/60'
            : `border-slate-300 ${focusBorderClass}`
        } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
      >
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          disabled={disabled}
          value={draft}
          onFocus={() => {
            isFocusedRef.current = true;
          }}
          onChange={handleInputChange}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-invalid={isInvalid}
          className="w-full min-w-0 bg-transparent pl-3 pr-1.5 py-2 text-sm font-semibold text-slate-900 tabular-nums focus:outline-none placeholder:text-slate-400"
        />

        {weekdayLabel && !isInvalid && (
          <span
            className={`shrink-0 px-1.5 py-0.5 mr-0.5 rounded-md text-[10px] font-extrabold tabular-nums ${
              weekdayLabel === 'CN'
                ? 'bg-rose-50 text-rose-700'
                : isTeal
                  ? 'bg-teal-50 text-teal-700'
                  : 'bg-emerald-50 text-emerald-700'
            }`}
          >
            {weekdayLabel}
          </span>
        )}

        <button
          type="button"
          disabled={disabled}
          onClick={handleOpenPicker}
          title="Chọn nhanh trên lịch"
          aria-label="Mở lịch chọn ngày"
          className={`tap-compact shrink-0 mr-1.5 w-8 h-8 rounded-lg inline-flex items-center justify-center transition-colors ${
            isTeal
              ? 'text-slate-500 hover:bg-teal-50 hover:text-teal-700'
              : 'text-slate-500 hover:bg-emerald-50 hover:text-emerald-700'
          }`}
        >
          <Calendar className="w-4 h-4" strokeWidth={1.8} />
        </button>

        <input
          ref={pickerRef}
          type="date"
          tabIndex={-1}
          aria-hidden="true"
          disabled={disabled}
          value={value}
          onChange={handlePickerChange}
          className="sr-only pointer-events-none absolute right-0 bottom-0 w-px h-px opacity-0"
        />
      </div>

      {isInvalid && (
        <p className="mt-1 text-[11px] font-semibold text-rose-600">
          Ngày chưa hợp lệ (VD: 24/12/2026)
        </p>
      )}

      {presets && presets.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-1.5">
          {presets.map((preset) => {
            const isSelected = value === preset.value;
            return (
              <button
                key={`${preset.label}-${preset.value}`}
                type="button"
                disabled={disabled}
                onClick={() => {
                  setIsInvalid(false);
                  setDraft(isoToVnDisplay(preset.value));
                  emitValue(preset.value);
                }}
                className={`tap-compact px-2 py-0.5 rounded-lg border text-[11px] font-bold transition-colors tabular-nums ${
                  isSelected ? activePresetClass : idlePresetClass
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
