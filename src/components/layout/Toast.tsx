import React from 'react';
import { CheckCircle2, Info, X } from 'lucide-react';

export interface ToastMessage {
  id: number;
  text: string;
  tone?: 'success' | 'info';
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export const Toast: React.FC<ToastProps> = ({ toast, onDismiss }) => {
  if (!toast) return null;

  const isInfo = toast.tone === 'info';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-6 right-4 left-4 sm:left-auto sm:max-w-md z-50 animate-toast-in"
    >
      <div
        className={`flex items-center gap-3 px-4 py-3.5 rounded-2xl shadow-elevated border ${
          isInfo
            ? 'bg-[#177B82] text-white border-[#1F959B] dark:bg-[#163538] dark:text-[#E8FAFB] dark:border-[#29666C]'
            : 'bg-[#237A56] text-white border-[#2E9469] dark:bg-[#18382B] dark:text-[#E9FCF3] dark:border-[#2D6A51]'
        }`}
      >
        {isInfo ? (
          <Info className="w-5 h-5 text-[#C9F0F0] shrink-0" />
        ) : (
          <CheckCircle2 className="w-5 h-5 text-[#CEEFE0] shrink-0" />
        )}
        <p className="text-sm font-medium leading-snug flex-1">{toast.text}</p>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Đóng thông báo"
          className="tap-compact p-1.5 rounded-lg hover:bg-white/15 text-white/80 hover:text-white transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
