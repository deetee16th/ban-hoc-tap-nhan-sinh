import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ExternalLink, Trophy, X } from 'lucide-react';

interface GameshowModalProps {
  isOpen: boolean;
  isAdmin: boolean;
  currentUrl: string;
  onClose: () => void;
  onSaveUrl: (url: string) => Promise<void>;
}

export const GameshowModal: React.FC<GameshowModalProps> = ({
  isOpen,
  isAdmin,
  currentUrl,
  onClose,
  onSaveUrl,
}) => {
  const [urlInput, setUrlInput] = useState(currentUrl);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const wasOpenRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setUrlInput(currentUrl);
      setSaving(false);
      setError('');
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, currentUrl]);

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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || saving) return;
    const trimmed = urlInput.trim();
    if (
      trimmed &&
      !trimmed.startsWith('https://') &&
      !trimmed.startsWith('http://')
    ) {
      setError('Link Gameshow cần bắt đầu bằng https:// hoặc http://');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onSaveUrl(trimmed);
      if (trimmed) {
        window.open(trimmed, '_blank', 'noopener,noreferrer');
      }
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể lưu link Gameshow lúc này.'
      );
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[90] bg-black/55 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gameshow-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="bg-surface border border-slate-200 rounded-2xl shadow-elevated w-full max-w-md p-5 sm:p-6 space-y-4 text-slate-900"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700">
              <Trophy className="w-5 h-5" strokeWidth={1.75} />
            </div>
            <div>
              <h2
                id="gameshow-modal-title"
                className="text-lg font-extrabold text-slate-900"
              >
                Đấu Trường Vinh Danh
              </h2>
              <p className="text-xs text-slate-500">
                Đang cập nhật link Gameshow
              </p>
            </div>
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

        {isAdmin ? (
          <form onSubmit={handleSave} className="space-y-3">
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Chưa có đường dẫn cho Đấu Trường Vinh Danh. Quản trị viên có thể dán link Gameshow ngay bên dưới để lưu và mở.
            </p>
            <div>
              <label
                htmlFor="gameshow-url-input"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                Đường dẫn Gameshow (URL)
              </label>
              <input
                id="gameshow-url-input"
                type="url"
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  setError('');
                }}
                placeholder="https://..."
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900"
                autoFocus
              />
            </div>

            {error && (
              <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-surface text-slate-700 font-bold text-xs sm:text-sm"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#177B82] hover:bg-[#126268] text-white font-bold text-xs sm:text-sm"
              >
                {urlInput.trim() ? (
                  <ExternalLink className="w-4 h-4" strokeWidth={1.75} />
                ) : (
                  <Check className="w-4 h-4" strokeWidth={1.75} />
                )}
                <span>{saving ? 'Đang lưu...' : 'Lưu & Mở Link'}</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-slate-600 leading-relaxed">
              Đang cập nhật link Gameshow. Vui lòng liên hệ Quản trị viên để cấu hình đường dẫn Đấu Trường Vinh Danh trong phần Cài đặt Thể Chất.
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-[#177B82] hover:bg-[#126268] text-white font-bold text-sm"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
