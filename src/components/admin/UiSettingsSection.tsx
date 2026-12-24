import React, { useEffect, useMemo, useState } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import {
  DEFAULT_UI_SETTINGS,
  getGroupIds,
  getGroupNumber,
  GroupId,
  Member,
  UiSettings,
  UserAccount,
} from '../../types';
import { GroupManagerSection } from '../common/GroupManagerSection';

interface UiSettingsSectionProps {
  uiSettings: UiSettings;
  members: Member[];
  accounts?: UserAccount[];
  onSaveUiSettings: (next: UiSettings) => void;
  onNotify: (text: string, tone?: 'success' | 'info') => void;
}

interface ToggleRowProps {
  id: string;
  title: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({
  id,
  title,
  description,
  checked,
  onToggle,
}) => {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
      <div className="min-w-0">
        <label
          htmlFor={id}
          className="block text-sm sm:text-base font-bold text-slate-900 cursor-pointer"
        >
          {title}
        </label>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5 leading-relaxed">
          {description}
        </p>
      </div>

      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onToggle}
        className={`relative inline-flex h-8 w-14 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus-visible:outline-none ${
          checked ? 'bg-emerald-600' : 'bg-slate-300'
        }`}
      >
        <span className="sr-only">{title}</span>
        <span
          aria-hidden="true"
          className={`pointer-events-none inline-block h-7 w-7 transform rounded-full bg-white transition duration-200 ${
            checked ? 'translate-x-6' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
};

export const UiSettingsSection: React.FC<UiSettingsSectionProps> = ({
  uiSettings,
  members,
  accounts = [],
  onSaveUiSettings,
  onNotify,
}) => {
  const [appName, setAppName] = useState(uiSettings.appName);
  const [appSubtitle, setAppSubtitle] = useState(uiSettings.appSubtitle);
  const isEditingRef = React.useRef(false);

  const activeGroupIds = useMemo(
    () =>
      getGroupIds(
        uiSettings.groupNames,
        members.map((m) => m.group)
      ),
    [uiSettings.groupNames, members]
  );

  useEffect(() => {
    if (isEditingRef.current) return;
    setAppName(uiSettings.appName);
    setAppSubtitle(uiSettings.appSubtitle);
  }, [uiSettings.appName, uiSettings.appSubtitle]);

  const handleSaveTextConfig = (e: React.FormEvent) => {
    e.preventDefault();
    isEditingRef.current = false;
    onSaveUiSettings({
      ...uiSettings,
      appName: appName.trim() || DEFAULT_UI_SETTINGS.appName,
      appSubtitle: appSubtitle.trim(),
    });
    onNotify('Đã lưu tên ứng dụng và dòng mô tả phụ!');
  };

  const handleSaveGroupNames = (nextGroupNames: Record<GroupId, string>) => {
    onSaveUiSettings({
      ...uiSettings,
      groupNames: nextGroupNames,
    });
  };

  const handleToggle = (
    key:
      | 'showGroupSummary'
      | 'showPercentage'
      | 'allowGroupOfficerViewOtherGroups'
      | 'showLearningPrevHonors'
      | 'showPhysicalPrevHonors',
    label: string
  ) => {
    const nextValue = !uiSettings[key];
    onSaveUiSettings({
      ...uiSettings,
      [key]: nextValue,
    });
    onNotify(`${label}: ${nextValue ? 'Đã bật' : 'Đã tắt'}.`);
  };

  const handleResetUiDefaults = () => {
    // Giữ nguyên các mã nhóm đang dùng để tuyệt đối không làm mất nhóm có thành viên
    const resetGroupNames: Record<GroupId, string> = {};
    for (const gId of activeGroupIds) {
      resetGroupNames[gId] = `Nhóm ${getGroupNumber(gId)}`;
    }
    onSaveUiSettings({
      ...DEFAULT_UI_SETTINGS,
      cohortName: uiSettings.cohortName || DEFAULT_UI_SETTINGS.cohortName,
      gameshowUrl: uiSettings.gameshowUrl,
      groupNames: resetGroupNames,
    });
    onNotify('Đã khôi phục cấu hình giao diện mặc định (giữ nguyên số nhóm hiện có).', 'info');
  };

  return (
    <section className="bg-surface rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
            Cấu hình Giao diện &amp; Nhóm
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Tùy chỉnh tiêu đề, thêm/sửa/xóa nhóm và kiểm soát hiển thị báo cáo mà không cần sửa mã nguồn
          </p>
        </div>

        <button
          type="button"
          onClick={handleResetUiDefaults}
          className="self-start sm:self-center inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Khôi phục mặc định</span>
        </button>
      </div>

      {/* Form Tên ứng dụng & Mô tả phụ */}
      <form
        onSubmit={handleSaveTextConfig}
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
              htmlFor="cfg-app-name"
              className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
            >
              Tên ứng dụng (Header / Sidebar)
            </label>
            <input
              id="cfg-app-name"
              type="text"
              value={appName}
              onChange={(e) => setAppName(e.target.value)}
              placeholder="Lớp Nhân Sinh"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 focus:bg-surface border border-slate-200 text-sm sm:text-base font-bold text-slate-900"
            />
          </div>

          <div>
            <label
              htmlFor="cfg-app-subtitle"
              className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
            >
              Dòng mô tả phụ
            </label>
            <input
              id="cfg-app-subtitle"
              type="text"
              value={appSubtitle}
              onChange={(e) => setAppSubtitle(e.target.value)}
              placeholder="Quản lý học tập & rèn luyện"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 focus:bg-surface border border-slate-200 text-sm sm:text-base text-slate-900"
            />
          </div>
        </div>

        <div>
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm transition-colors"
          >
            <Check className="w-4 h-4" />
            <span>Lưu tên ứng dụng</span>
          </button>
        </div>
      </form>

      {/* Quản lý Nhóm động: Thêm / Sửa tên / Xóa nhóm */}
      <div className="pt-4 border-t border-slate-200/80">
        <GroupManagerSection
          uiSettings={uiSettings}
          members={members}
          accounts={accounts}
          accent="emerald"
          onSaveGroupNames={handleSaveGroupNames}
          onNotify={onNotify}
        />
      </div>

      {/* Các nút gạt kiểm soát hiển thị */}
      <div className="space-y-3 pt-4 border-t border-slate-200/80">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
          Kiểm soát hiển thị Báo cáo cho Học viên &amp; Cán sự nhóm
        </div>

        <ToggleRow
          id="toggle-show-group-summary"
          title={`Hiển thị phần Tổng kết ${activeGroupIds.length} nhóm ở trang Báo cáo`}
          description="Khi tắt, trang Báo cáo tuần chỉ hiển thị 4 thẻ tổng quan chính."
          checked={uiSettings.showGroupSummary}
          onToggle={() =>
            handleToggle('showGroupSummary', 'Hiển thị Tổng kết các nhóm')
          }
        />

        <ToggleRow
          id="toggle-show-percentage"
          title="Hiển thị số liệu dạng Phần trăm (%) thay vì Số lượng (5/6)"
          description="Mặc định tắt để ưu tiên hiển thị trực diện số người/số lượt (VD: 5/6)."
          checked={uiSettings.showPercentage}
          onToggle={() =>
            handleToggle('showPercentage', 'Hiển thị số liệu dạng Phần trăm (%)')
          }
        />

        <ToggleRow
          id="toggle-group-officer-view-others"
          title="Cho phép cán sự nhóm xem tổng kết các nhóm khác"
          description="Khi tắt, tài khoản nhóm chỉ thấy thẻ tổng kết của đúng nhóm mình trên Báo cáo tuần."
          checked={uiSettings.allowGroupOfficerViewOtherGroups}
          onToggle={() =>
            handleToggle(
              'allowGroupOfficerViewOtherGroups',
              'Cán sự nhóm xem tổng kết nhóm khác'
            )
          }
        />

        <ToggleRow
          id="toggle-show-learning-prev-honors"
          title="Hiển thị Banner Vinh Danh Tuần Trước (Ban Học Tập)"
          description="Bật/tắt việc công bố danh sách các học viên được vinh danh tuần trước ở đầu trang Báo Cáo Tuần."
          checked={uiSettings.showLearningPrevHonors}
          onToggle={() =>
            handleToggle(
              'showLearningPrevHonors',
              'Hiển thị Vinh danh tuần trước (Ban Học Tập)'
            )
          }
        />
      </div>
    </section>
  );
};
