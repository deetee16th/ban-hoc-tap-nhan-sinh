import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  Crown,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import {
  GroupId,
  isSafeHttpUrl,
  Member,
  UiSettings,
  UserAccount,
} from '../../types';
import { GroupManagerSection } from '../common/GroupManagerSection';

interface PtSettingsViewProps {
  uiSettings: UiSettings;
  members?: Member[];
  accounts?: UserAccount[];
  isAdmin: boolean;
  embedded?: boolean;
  onSavePtSettings: (input: {
    cohortName: string;
    gameshowUrl: string;
  }) => Promise<void>;
  onSaveUiSettings?: (settings: UiSettings) => void;
  onTogglePhysicalPrevHonors: () => void;
  onJumpToAccountAdmin?: () => void;
  onNotify: (text: string, tone?: 'success' | 'info') => void;
}

export const PtSettingsView: React.FC<PtSettingsViewProps> = ({
  uiSettings,
  members = [],
  accounts = [],
  isAdmin,
  embedded = false,
  onSavePtSettings,
  onSaveUiSettings,
  onTogglePhysicalPrevHonors,
  onJumpToAccountAdmin,
  onNotify,
}) => {
  const [cohortName, setCohortName] = useState(uiSettings.cohortName);
  const [gameshowUrl, setGameshowUrl] = useState(uiSettings.gameshowUrl);
  const [savingSettings, setSavingSettings] = useState(false);
  const isEditingRef = React.useRef(false);

  useEffect(() => {
    if (isEditingRef.current) return;
    setCohortName(uiSettings.cohortName);
    setGameshowUrl(uiSettings.gameshowUrl);
  }, [uiSettings.cohortName, uiSettings.gameshowUrl]);

  const handleSaveSystem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingSettings) return;
    const trimmedUrl = gameshowUrl.trim();
    if (trimmedUrl && !isSafeHttpUrl(trimmedUrl)) {
      onNotify(
        'Link Gameshow phải bắt đầu bằng https:// hoặc http://',
        'info'
      );
      return;
    }
    setSavingSettings(true);
    try {
      await onSavePtSettings({
        cohortName: cohortName.trim() || 'Nhân Sinh',
        gameshowUrl: trimmedUrl,
      });
      onNotify('Đã lưu cài đặt Khóa/Lớp và link Đấu Trường Vinh Danh!');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Không thể lưu cài đặt Thể Chất.',
        'info'
      );
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className={embedded ? 'space-y-6' : 'max-w-5xl mx-auto space-y-6'}>
      {/* System Settings (cohort_name & gameshow_url) */}
      <section className="rounded-2xl bg-surface border border-slate-200 shadow-soft p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Settings className="w-5 h-5 text-teal-700" strokeWidth={1.75} />
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
              Cài Đặt Hệ Thống Thể Chất
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Cấu hình tên khóa/lớp hiển thị động và đường dẫn Đấu Trường Vinh Danh
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSaveSystem}
          onFocusCapture={() => {
            isEditingRef.current = true;
          }}
          onBlurCapture={() => {
            isEditingRef.current = false;
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="pt-cfg-cohort"
                className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Tên khóa / lớp (cohort_name)
              </label>
              <input
                id="pt-cfg-cohort"
                type="text"
                value={cohortName}
                onChange={(e) => setCohortName(e.target.value)}
                placeholder="Nhân Sinh"
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-bold text-slate-900"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Hiển thị trên Header, tiêu đề Trình chiếu Zoom, mẫu copy Zalo và tên file Excel.
              </p>
            </div>

            <div>
              <label
                htmlFor="pt-cfg-gameshow"
                className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Link Đấu Trường Vinh Danh (gameshow_url)
              </label>
              <input
                id="pt-cfg-gameshow"
                type="url"
                value={gameshowUrl}
                onChange={(e) => setGameshowUrl(e.target.value)}
                placeholder="https://..."
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Chỉ Quản trị viên và Ban Thể Chất mới thấy nút Đấu Trường Vinh Danh.
              </p>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingSettings}
            className="h-10 px-5 rounded-xl bg-[#177B82] hover:bg-[#126268] disabled:opacity-60 text-white font-bold text-sm inline-flex items-center gap-2"
          >
            <Check className="w-4 h-4" strokeWidth={1.75} />
            <span>{savingSettings ? 'Đang lưu...' : 'Lưu cài đặt'}</span>
          </button>
        </form>
      </section>

      {/* Quản lý Nhóm động (dùng chung cho cả Ban Học Tập & Ban Thể Chất) */}
      {onSaveUiSettings && (
        <section className="rounded-2xl bg-surface border border-slate-200 shadow-soft p-5 sm:p-6 space-y-4">
          <GroupManagerSection
            uiSettings={uiSettings}
            members={members}
            accounts={accounts}
            accent="teal"
            onSaveGroupNames={(nextGroupNames: Record<GroupId, string>) =>
              onSaveUiSettings({
                ...uiSettings,
                groupNames: nextGroupNames,
              })
            }
            onNotify={onNotify}
          />
        </section>
      )}

      {/* Công tắc ẩn/hiện Banner Vinh Danh Tuần Trước Thể Chất */}
      <section className="rounded-2xl bg-surface border border-slate-200 shadow-soft p-5 sm:p-6 space-y-3">
        <div className="flex items-center gap-2.5">
          <Crown className="w-5 h-5 text-amber-600" strokeWidth={1.75} />
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
              Hiển Thị Vinh Danh Tuần Trước (Thể Chất)
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Quản trị viên và Ban Thể Chất có thể bật/tắt công bố danh sách vinh danh tuần trước ngay đầu Bảng Theo Dõi
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="min-w-0">
            <label
              htmlFor="toggle-pt-prev-honors"
              className="block text-sm font-bold text-slate-900 cursor-pointer"
            >
              Cho phép hiển thị người được vinh danh tuần trước với cả lớp
            </label>
            <p className="text-xs text-slate-500 mt-0.5">
              Khi tắt, khung vinh danh tuần trước sẽ ẩn đối với học viên công khai và các nhóm (vẫn bật lại nhanh trên Bảng Theo Dõi).
            </p>
          </div>

          <button
            id="toggle-pt-prev-honors"
            type="button"
            role="switch"
            aria-checked={uiSettings.showPhysicalPrevHonors}
            onClick={onTogglePhysicalPrevHonors}
            className={`relative inline-flex h-8 w-14 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
              uiSettings.showPhysicalPrevHonors ? 'bg-[#177B82]' : 'bg-slate-300'
            }`}
          >
            <span className="sr-only">
              Hiển thị Vinh danh tuần trước Thể Chất
            </span>
            <span
              aria-hidden="true"
              className={`pointer-events-none inline-block h-7 w-7 transform rounded-full bg-white transition duration-200 ${
                uiSettings.showPhysicalPrevHonors
                  ? 'translate-x-6'
                  : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </section>

      {/* Đường dẫn tập trung tới Quản Lý Tài Khoản (độc quyền Admin) */}
      {isAdmin && (
        <section className="rounded-2xl bg-surface border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" strokeWidth={1.75} />
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Quản lý tài khoản &amp; mật khẩu toàn lớp (Độc quyền Admin)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Tài khoản của cả Ban Học Tập, Ban Thể Chất và các Cán sự Nhóm được quản lý tập trung một nơi duy nhất tại mục Quản Lý Lớp bên Ban Học Tập.
              </p>
            </div>
          </div>

          {onJumpToAccountAdmin && (
            <button
              type="button"
              onClick={onJumpToAccountAdmin}
              className="tap-compact shrink-0 h-9 px-3.5 rounded-xl bg-slate-100 hover:bg-teal-50 border border-slate-200 hover:border-teal-300 text-slate-800 hover:text-teal-800 font-bold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>Mở Quản Lý Tài Khoản</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          )}
        </section>
      )}
    </div>
  );
};
