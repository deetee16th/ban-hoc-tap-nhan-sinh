import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  DatabaseBackup,
  Download,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { ClassBackupSnapshot } from '../../types';

interface BackupRestoreSectionProps {
  counts: {
    members: number;
    weeks: number;
    dailyLogs: number;
    ptWeeks: number;
    ptRecords: number;
  };
  onExportBackup: () => Promise<ClassBackupSnapshot>;
  onRestoreBackup: (snapshot: ClassBackupSnapshot) => Promise<void>;
  onNotify: (text: string, tone?: 'success' | 'info') => void;
}

function formatBackupFilename(exportedAtIso: string): string {
  const dt = new Date(exportedAtIso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `sao-luu-lop-nhan-sinh-${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}-${pad(dt.getHours())}${pad(dt.getMinutes())}.json`;
}

function formatDateTimeVN(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(dt.getHours())}:${pad(dt.getMinutes())} ngày ${pad(dt.getDate())}/${pad(dt.getMonth() + 1)}/${dt.getFullYear()}`;
}

function validateSnapshot(raw: unknown): ClassBackupSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<ClassBackupSnapshot>;
  if (obj.format !== 'nhan-sinh-class-backup' || obj.version !== 1) return null;
  if (!obj.data || typeof obj.data !== 'object') return null;
  const d = obj.data;
  if (
    !Array.isArray(d.members) ||
    !Array.isArray(d.weeks) ||
    !Array.isArray(d.dailyLogs) ||
    !Array.isArray(d.ptWeeks) ||
    !Array.isArray(d.ptRecords)
  ) {
    return null;
  }
  return obj as ClassBackupSnapshot;
}

export const BackupRestoreSection: React.FC<BackupRestoreSectionProps> = ({
  counts,
  onExportBackup,
  onRestoreBackup,
  onNotify,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [exporting, setExporting] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [pendingSnapshot, setPendingSnapshot] =
    useState<ClassBackupSnapshot | null>(null);
  const [pendingFileName, setPendingFileName] = useState('');
  const [restoreError, setRestoreError] = useState('');

  useEffect(() => {
    if (!pendingSnapshot) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !restoring) {
        setPendingSnapshot(null);
        setRestoreError('');
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey, true);
    };
  }, [pendingSnapshot, restoring]);

  const handleDownloadBackup = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const snapshot = await onExportBackup();
      const jsonText = JSON.stringify(snapshot, null, 2);
      const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = formatBackupFilename(snapshot.exportedAt);
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      const kb = Math.max(1, Math.round(blob.size / 1024));
      onNotify(
        `Đã tải bản sao lưu toàn bộ lớp (~${kb} KB). Hãy cất giữ file này ở máy hoặc Google Drive!`
      );
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : 'Không thể tạo bản sao lưu lúc này.',
        'info'
      );
    } finally {
      setExporting(false);
    }
  };

  const handleSelectFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setRestoreError('');
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const valid = validateSnapshot(parsed);
      if (!valid) {
        onNotify(
          'File vừa chọn không phải bản sao lưu hợp lệ của Lớp Nhân Sinh (.json).',
          'info'
        );
        return;
      }
      setPendingFileName(file.name);
      setPendingSnapshot(valid);
    } catch {
      onNotify(
        'Không thể đọc file sao lưu. Vui lòng chọn đúng tệp .json đã tải từ hệ thống.',
        'info'
      );
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingSnapshot || restoring) return;
    setRestoring(true);
    setRestoreError('');
    try {
      await onRestoreBackup(pendingSnapshot);
      setPendingSnapshot(null);
      setPendingFileName('');
      onNotify(
        'Đã khôi phục toàn bộ dữ liệu lớp về đúng trạng thái bản sao lưu!'
      );
    } catch (err) {
      setRestoreError(
        err instanceof Error
          ? err.message
          : 'Không thể khôi phục dữ liệu. Toàn bộ dữ liệu cũ đã được giữ nguyên.'
      );
    } finally {
      setRestoring(false);
    }
  };

  return (
    <section className="bg-surface rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center shrink-0">
            <DatabaseBackup className="w-5 h-5" strokeWidth={1.75} />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
              Sao Lưu &amp; Khôi Phục Toàn Bộ Lớp (.json)
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5 leading-relaxed">
              Độc quyền Quản trị viên: chụp lại toàn bộ dữ liệu Học Tập &amp; Thể Chất chỉ với 1 chạm để làm phao cứu sinh khi có người lỡ xóa nhầm hoặc phá dữ liệu.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleDownloadBackup()}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#177B82] hover:bg-[#126268] disabled:opacity-60 text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Download className="w-4 h-4" strokeWidth={1.75} />
            <span>
              {exporting ? 'Đang đóng gói...' : 'Tải bản sao lưu (.json)'}
            </span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleSelectFile(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-50 hover:bg-amber-50 border border-slate-200 hover:border-amber-300 text-slate-800 hover:text-amber-900 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Upload className="w-4 h-4" strokeWidth={1.75} />
            <span>Khôi phục từ file (.json)</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-slate-600">
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 tabular-nums leading-relaxed">
          <strong className="text-slate-900 block mb-1">
            Dữ liệu hiện có sẽ được đóng gói:
          </strong>
          {counts.members} thành viên • {counts.weeks} tuần học tập •{' '}
          {counts.dailyLogs} nhật ký điểm danh • {counts.ptWeeks} tuần thể chất •{' '}
          {counts.ptRecords} bản ghi KM • cấu hình hiển thị &amp; ghi chú nhóm.
        </div>

        <div className="rounded-xl bg-emerald-50/60 border border-emerald-200 p-3.5 flex items-start gap-2.5 leading-relaxed text-emerald-900">
          <ShieldCheck
            className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5"
            strokeWidth={1.85}
          />
          <span>
            <strong>An toàn tuyệt đối:</strong> File sao lưu không chứa mật khẩu cán sự. Khi khôi phục, toàn bộ lệnh chạy trong 1 giao dịch nguyên tử (lỗi bất kỳ sẽ tự quay nguyên trạng cũ) và không ghi đè tài khoản Admin/cán sự.
          </span>
        </div>
      </div>

      {/* Modal Xem Trước & Xác Nhận Khôi Phục (Portal z-[90]) */}
      {pendingSnapshot &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[90] bg-black/60 dark:bg-black/75 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="restore-backup-title"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && !restoring) {
                setPendingSnapshot(null);
                setRestoreError('');
              }
            }}
          >
            <div
              className="bg-surface border border-slate-200 rounded-2xl shadow-elevated w-full max-w-lg p-5 sm:p-6 space-y-4 text-slate-900"
              onMouseDown={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-5 h-5" strokeWidth={1.85} />
                  </div>
                  <div>
                    <h3
                      id="restore-backup-title"
                      className="text-base sm:text-lg font-extrabold text-slate-900"
                    >
                      Xác nhận khôi phục dữ liệu?
                    </h3>
                    <p className="text-xs text-slate-500 truncate max-w-[280px]">
                      {pendingFileName}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={restoring}
                  onClick={() => {
                    setPendingSnapshot(null);
                    setRestoreError('');
                  }}
                  aria-label="Đóng"
                  className="tap-compact p-1.5 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-xs sm:text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Khóa / Lớp:</span>
                  <strong className="text-slate-900">
                    {pendingSnapshot.cohortName || 'Nhân Sinh'}
                  </strong>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Thời điểm sao lưu:</span>
                  <strong className="text-slate-900 tabular-nums">
                    {formatDateTimeVN(pendingSnapshot.exportedAt)}
                  </strong>
                </div>
                <div className="pt-2 border-t border-slate-200 grid grid-cols-2 gap-1.5 text-xs tabular-nums">
                  <span>
                    Thành viên: <strong>{pendingSnapshot.data.members.length}</strong>
                  </span>
                  <span>
                    Tuần Học Tập: <strong>{pendingSnapshot.data.weeks.length}</strong>
                  </span>
                  <span>
                    Nhật ký điểm danh:{' '}
                    <strong>{pendingSnapshot.data.dailyLogs.length}</strong>
                  </span>
                  <span>
                    Tuần Thể Chất: <strong>{pendingSnapshot.data.ptWeeks.length}</strong>
                  </span>
                  <span>
                    Bản ghi KM: <strong>{pendingSnapshot.data.ptRecords.length}</strong>
                  </span>
                  <span>
                    Vinh danh Học Tập:{' '}
                    <strong>
                      {pendingSnapshot.data.learningHonors?.length ?? 0}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-amber-50/80 border border-amber-200 p-3.5 text-xs text-amber-900 leading-relaxed">
                <strong>Lưu ý:</strong> Dữ liệu Học Tập &amp; Thể Chất hiện tại trên máy chủ sẽ được thay thế bằng đúng dữ liệu của file sao lưu này. <strong>Tài khoản &amp; mật khẩu cán sự hiện tại được giữ nguyên hoàn toàn.</strong>
              </div>

              {restoreError && (
                <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                  {restoreError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  disabled={restoring}
                  onClick={() => {
                    setPendingSnapshot(null);
                    setRestoreError('');
                  }}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 bg-surface hover:bg-slate-50 text-slate-700 font-bold text-xs sm:text-sm"
                >
                  Hủy bỏ
                </button>
                <button
                  type="button"
                  disabled={restoring}
                  onClick={() => void handleConfirmRestore()}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#177B82] hover:bg-[#126268] disabled:opacity-60 text-white font-bold text-xs sm:text-sm transition-colors"
                >
                  <Upload className="w-4 h-4" strokeWidth={1.75} />
                  <span>
                    {restoring
                      ? 'Đang khôi phục...'
                      : 'Xác nhận khôi phục nguyên trạng'}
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
