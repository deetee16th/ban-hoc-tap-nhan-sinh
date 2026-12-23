import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Eye, EyeOff, LogIn, UserRound, X } from 'lucide-react';
import { UserAccount } from '../../types';
import { PhoenixLogo } from '../common/PhoenixLogo';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthenticate: (
    username: string,
    password: string
  ) => Promise<UserAccount | null>;
  onLoginSuccess: (account: UserAccount) => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  onClose,
  onAuthenticate,
  onLoginSuccess,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  const wasOpenRef = React.useRef(false);
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  // Chỉ khởi tạo trắng ô nhập ĐÚNG 1 LẦN khi cửa sổ chuyển từ đóng -> mở
  // Tuyệt đối không reset khi App render lại (do tắt Toast đăng xuất hoặc đồng bộ Realtime)
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setUsername('');
      setPassword('');
      setShowPassword(false);
      setIsSubmitting(false);
      setError('');
    }
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!username.trim()) {
      setError('Vui lòng nhập tên đăng nhập.');
      return;
    }
    if (!password) {
      setError('Vui lòng nhập mật khẩu.');
      return;
    }

    setIsSubmitting(true);
    setError('');

    try {
      const authenticated = await onAuthenticate(username, password);
      if (!authenticated) {
        setError('Tên đăng nhập hoặc mật khẩu chưa đúng. Vui lòng kiểm tra lại.');
        return;
      }

      onLoginSuccess(authenticated);
    } catch (err) {
      setError(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Không thể xác thực tài khoản lúc này. Vui lòng thử lại.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[90] bg-black/55 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-surface rounded-2xl border border-slate-200 shadow-elevated w-full max-w-md overflow-hidden my-auto text-slate-900">
        {/* Top Ghibli Botanical Header */}
        <div className="bg-gradient-to-r from-emerald-50/90 via-teal-50/75 to-amber-50/75 border-b border-slate-200/80 px-5 sm:px-7 py-5 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <PhoenixLogo size="xl" />
            <div className="min-w-0">
              <h2
                id="login-modal-title"
                className="text-xl font-extrabold text-slate-900 leading-tight tracking-tight"
              >
                Đăng nhập Cán sự
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                Truy cập phân quyền quản lý &amp; chấm điểm lớp học
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại đăng nhập"
            className="tap-compact p-2 rounded-xl text-slate-500 hover:bg-surface/80 hover:text-slate-900 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-7 space-y-5">
          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-username"
                className="block text-sm font-bold text-slate-700 mb-1.5"
              >
                Tên đăng nhập (Username)
              </label>
              <div className="relative">
                <UserRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="Nhập tên đăng nhập cán sự"
                  className="w-full min-h-[46px] pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 focus:bg-surface border border-slate-200 focus:border-teal-600 text-base font-semibold text-slate-900 placeholder:text-slate-400 placeholder:font-normal"
                  autoFocus
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-sm font-bold text-slate-700 mb-1.5"
              >
                Mật khẩu
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="Nhập mật khẩu"
                  className="w-full min-h-[46px] pl-4 pr-12 py-2.5 rounded-xl bg-slate-50 focus:bg-surface border border-slate-200 focus:border-teal-600 text-base font-semibold text-slate-900 placeholder:text-slate-400 placeholder:font-normal"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="tap-compact absolute right-2.5 top-1/2 -translate-y-1/2 p-2 rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-800"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <p className="text-sm font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2">
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-300 bg-surface hover:bg-slate-50 disabled:opacity-50 text-slate-700 font-bold text-sm sm:text-base"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="min-h-[44px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#237A56] to-[#177B82] hover:opacity-95 disabled:opacity-60 text-white font-bold text-sm sm:text-base transition-opacity shadow-sm"
              >
                <LogIn className="w-4 h-4" />
                <span>{isSubmitting ? 'Đang kiểm tra...' : 'Đăng nhập'}</span>
              </button>
            </div>
          </form>

          <div className="pt-3 border-t border-slate-200/80 text-center">
            <p className="text-xs font-medium text-slate-500">
              Liên hệ Thắng nếu cần cấp lại mật khẩu.
            </p>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
