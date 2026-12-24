import React, { useMemo } from 'react';
import {
  BarChart3,
  BookOpenCheck,
  ClipboardList,
  Eye,
  HeartHandshake,
  KeyRound,
  LogOut,
  LucideIcon,
  Presentation,
  Settings,
  Shield,
  Table2,
  Trophy,
} from 'lucide-react';
import {
  AppModule,
  AuthLevel,
  getGroupDisplayName,
  GroupId,
  PtSubTabId,
  TabId,
  UiSettings,
  UserAccount,
  WeekConfig,
} from '../../types';
import {
  canAccessPtManageTab,
  canManagePt,
  canSeeGameshowButton,
  canUsePtPresentation,
  getRoleStandardLabel,
} from '../../utils/auth';
import { PhoenixLogo } from '../common/PhoenixLogo';
import { DisplayControls } from './DisplayControls';
import { ModuleSwitcher } from './ModuleSwitcher';

interface UnifiedAppShellProps {
  activeModule: AppModule;
  onSelectModule: (mod: AppModule) => void;
  // Learning navigation
  learningTab: TabId;
  allowedLearningTabs: TabId[];
  onSelectLearningTab: (tab: TabId) => void;
  currentLearningWeek: WeekConfig | undefined;
  learningTotalMembers: number;
  learningQualifiedCount: number;
  learningQualifiedRate: number;
  pendingLearningHonorCount?: number;
  canUseLearningPresentation: boolean;
  onOpenLearningPresentation: () => void;
  // Physical navigation
  ptSubTab: PtSubTabId;
  pendingPtHonorCount?: number;
  onSelectPtSubTab: (tab: PtSubTabId) => void;
  onOpenPtPresentation: () => void;
  onClickGameshow: () => void;
  // Auth & Settings
  currentAccount: UserAccount | null;
  authLevel: AuthLevel;
  lockedGroup: GroupId | null;
  uiSettings: UiSettings;
  onOpenLogin: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

const LEARNING_NAV_ITEMS: Array<{
  id: TabId;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
}> = [
  {
    id: 'dashboard',
    label: 'Báo Cáo Tuần',
    shortLabel: 'Báo cáo',
    icon: BarChart3,
  },
  {
    id: 'summary',
    label: 'Tổng Hợp',
    shortLabel: 'Tổng hợp',
    icon: ClipboardList,
  },
  {
    id: 'checkin',
    label: 'Sổ Theo Dõi Ngày',
    shortLabel: 'Sổ ngày',
    icon: BookOpenCheck,
  },
  {
    id: 'insights',
    label: 'Điểm Sáng & Đồng Hành',
    shortLabel: 'Điểm sáng',
    icon: HeartHandshake,
  },
  {
    id: 'admin',
    label: 'Quản Lý Lớp',
    shortLabel: 'Quản lý',
    icon: Settings,
  },
];

const PT_NAV_ITEMS: Array<{
  id: PtSubTabId;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
}> = [
  {
    id: 'tracker',
    label: 'Bảng Theo Dõi',
    shortLabel: 'Theo dõi',
    icon: Table2,
  },
  {
    id: 'members',
    label: 'Quản Lý Lớp',
    shortLabel: 'Quản lý',
    icon: Settings,
  },
];

export const UnifiedAppShell: React.FC<UnifiedAppShellProps> = ({
  activeModule,
  onSelectModule,
  learningTab,
  allowedLearningTabs,
  onSelectLearningTab,
  currentLearningWeek,
  learningTotalMembers,
  learningQualifiedCount,
  learningQualifiedRate,
  pendingLearningHonorCount = 0,
  canUseLearningPresentation,
  onOpenLearningPresentation,
  ptSubTab,
  pendingPtHonorCount = 0,
  onSelectPtSubTab,
  onOpenPtPresentation,
  onClickGameshow,
  currentAccount,
  authLevel,
  lockedGroup,
  uiSettings,
  onOpenLogin,
  onLogout,
  children,
}) => {
  const isLoggedIn = Boolean(currentAccount);
  const roleLabel = getRoleStandardLabel(
    currentAccount,
    uiSettings.groupNames
  );
  const cohortName = uiSettings.cohortName?.trim() || 'Nhân Sinh';

  const isPtCommittee = canManagePt(authLevel);
  const canOpenPtManage = canAccessPtManageTab(authLevel);
  const showGameshow = canSeeGameshowButton(authLevel);
  const canUsePhysicalPresentation = canUsePtPresentation(authLevel);

  const visibleLearningItems = useMemo(() => {
    return LEARNING_NAV_ITEMS.filter((item) => {
      if (item.id === 'dashboard') return true;
      return isLoggedIn && allowedLearningTabs.includes(item.id);
    });
  }, [isLoggedIn, allowedLearningTabs]);

  const showPendingHonorBadge =
    (authLevel === 'admin' || authLevel === 'banhoctap') &&
    pendingLearningHonorCount > 0;

  const showPendingPtHonorBadge = isPtCommittee && pendingPtHonorCount > 0;

  const visiblePtItems = useMemo(() => {
    return PT_NAV_ITEMS.filter((item) => {
      if (item.id === 'tracker') return true;
      if (item.id === 'members') return isLoggedIn && canOpenPtManage;
      return false;
    });
  }, [isLoggedIn, canOpenPtManage]);

  const isCrossReadOnly =
    (activeModule === 'learning' && authLevel === 'banthechat') ||
    (activeModule === 'physical' && authLevel === 'banhoctap');

  const activeMobileTabsCount =
    activeModule === 'learning'
      ? visibleLearningItems.length
      : visiblePtItems.length;

  const hasMobileBottomNav = activeMobileTabsCount > 1;

  const mobileGridCols =
    activeMobileTabsCount === 2
      ? 'grid-cols-2'
      : activeMobileTabsCount === 3
        ? 'grid-cols-3'
        : activeMobileTabsCount === 5
          ? 'grid-cols-5'
          : 'grid-cols-4';

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip text-slate-900">
      {/* =====================================================================
          1. DESKTOP UNIFIED GLOBAL TOP BAR (NEO VỊ TRÍ CỐ ĐỊNH 100%, KHÔNG NHẢY)
         ===================================================================== */}
      <header className="hidden lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center h-16 sticky top-0 z-40 bg-surface/95 border-b border-slate-200 px-3.5 xl:px-6 gap-2.5 xl:gap-4">
        {/* Left: Brand Identity with Golden Phoenix Emblem (Fixed coordinates) */}
        <div className="flex items-center gap-3 min-w-0">
          <PhoenixLogo size="md" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-base font-extrabold text-slate-900 tracking-tight truncate">
                {uiSettings.appName}
              </span>
              <span className="shrink-0 px-2 py-0.5 rounded-full text-[11px] font-bold bg-gradient-to-r from-emerald-50 to-teal-50 text-teal-800 border border-teal-200/90">
                {cohortName}
              </span>
            </div>
            {uiSettings.appSubtitle && (
              <p className="text-xs font-medium text-slate-500 truncate leading-tight">
                {uiSettings.appSubtitle}
              </p>
            )}
          </div>
        </div>

        {/* Center: Primary Division Switcher (100% locked at center pixel) */}
        <div className="justify-self-center">
          <ModuleSwitcher
            activeModule={activeModule}
            onSelectModule={onSelectModule}
          />
        </div>

        {/* Right: Display Controls + Account Status (Fixed coordinates) */}
        <div className="justify-self-end flex items-center gap-2.5 min-w-0">
          <DisplayControls />

          <div className="h-6 w-px bg-slate-200 shrink-0" aria-hidden="true" />

          {currentAccount ? (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="text-right leading-tight max-w-[180px]">
                <div className="text-xs font-extrabold text-slate-900 truncate">
                  {currentAccount.displayName}
                </div>
                <div className="inline-flex items-center gap-1 text-[11px] font-bold text-teal-700">
                  <Shield className="w-3 h-3 shrink-0" strokeWidth={1.75} />
                  <span className="truncate">{roleLabel}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={onLogout}
                title="Đăng xuất tài khoản"
                className="h-10 px-3 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-200 hover:border-rose-200 text-xs font-bold inline-flex items-center gap-1.5 transition-colors shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Đăng xuất</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-semibold text-slate-500 hidden xl:inline">
                {roleLabel}
              </span>
              <button
                type="button"
                onClick={onOpenLogin}
                className={`h-10 px-3.5 rounded-xl text-white font-bold text-xs inline-flex items-center gap-1.5 transition-opacity hover:opacity-95 shadow-sm ${
                  activeModule === 'physical'
                    ? 'bg-gradient-to-r from-[#177B82] to-[#1C829C]'
                    : 'bg-gradient-to-r from-[#237A56] to-[#1E8468]'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Đăng nhập Cán sự</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {/* =====================================================================
          2. DESKTOP CONTEXTUAL SUB-NAVIGATION BAR (H-12 CỐ ĐỊNH CHIỀU CAO)
         ===================================================================== */}
      <div className="hidden lg:flex items-center justify-between h-12 sticky top-16 z-30 bg-surface/95 border-b border-slate-200 px-3.5 xl:px-6 gap-2.5 xl:gap-4">
        {/* Sub-Tabs */}
        <nav
          aria-label={
            activeModule === 'learning'
              ? 'Menu Ban Học Tập'
              : 'Menu Ban Thể Chất'
          }
          className="flex items-center gap-1 xl:gap-1.5 min-w-0 overflow-x-auto"
        >
          {activeModule === 'learning'
            ? visibleLearningItems.map((item) => {
                const Icon = item.icon;
                const isActive = learningTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectLearningTab(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`h-9 px-3.5 rounded-xl text-xs xl:text-sm font-bold inline-flex items-center gap-2 border transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-gradient-to-r from-emerald-50 to-teal-50/70 text-emerald-900 border-emerald-300/90 shadow-sm'
                        : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 border-transparent'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-emerald-700' : 'text-slate-500'
                      }`}
                      strokeWidth={1.75}
                    />
                    <span>{item.label}</span>
                    {item.id === 'admin' && showPendingHonorBadge && (
                      <span
                        title={`${pendingLearningHonorCount} đề xuất vinh danh chờ duyệt`}
                        className="px-1.5 py-0.5 rounded-full text-[10px] leading-none font-extrabold bg-amber-500 text-white tabular-nums"
                      >
                        {pendingLearningHonorCount}
                      </span>
                    )}
                  </button>
                );
              })
            : visiblePtItems.map((item) => {
                const Icon = item.icon;
                const isActive = ptSubTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectPtSubTab(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`h-9 px-3.5 rounded-xl text-xs xl:text-sm font-bold inline-flex items-center gap-2 border transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-gradient-to-r from-teal-50 to-sky-50/80 text-teal-900 border-teal-300/90 shadow-sm'
                        : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 border-transparent'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-teal-700' : 'text-slate-500'
                      }`}
                      strokeWidth={1.75}
                    />
                    <span>{item.label}</span>
                    {item.id === 'members' && showPendingPtHonorBadge && (
                      <span
                        title={`${pendingPtHonorCount} đề xuất vinh danh Thể Chất chờ duyệt`}
                        className="px-1.5 py-0.5 rounded-full text-[10px] leading-none font-extrabold bg-amber-500 text-white tabular-nums"
                      >
                        {pendingPtHonorCount}
                      </span>
                    )}
                  </button>
                );
              })}
        </nav>

        {/* Contextual Status Chips & Actions */}
        <div className="flex items-center gap-2.5 shrink-0">
          {isCrossReadOnly && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200">
              <Eye className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Chế độ chỉ đọc ({roleLabel})</span>
            </span>
          )}

          {lockedGroup && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-teal-50 text-teal-800 border border-teal-200">
              <span>
                Phụ trách:{' '}
                {getGroupDisplayName(lockedGroup, uiSettings.groupNames)}
              </span>
            </span>
          )}

          {activeModule === 'learning' && (
            <>
              {currentLearningWeek && (
                <div className="hidden xl:flex items-center gap-2 px-3 py-1 rounded-full bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-600 tabular-nums">
                  <span>{currentLearningWeek.label}</span>
                  <span className="text-slate-300">•</span>
                  <span>
                    Đạt chuẩn:{' '}
                    <strong className="text-emerald-700">
                      {uiSettings.showPercentage
                        ? `${learningQualifiedRate}%`
                        : `${learningQualifiedCount}/${learningTotalMembers}`}
                    </strong>
                  </span>
                </div>
              )}

              {canUseLearningPresentation && (
                <button
                  type="button"
                  onClick={onOpenLearningPresentation}
                  className="h-9 px-3.5 rounded-xl bg-gradient-to-r from-[#D47A12] to-[#BA6208] hover:opacity-95 text-white font-bold text-xs inline-flex items-center gap-1.5 transition-opacity shadow-sm"
                >
                  <Presentation className="w-4 h-4" strokeWidth={1.75} />
                  <span>Trình chiếu Zoom</span>
                </button>
              )}
            </>
          )}

          {activeModule === 'physical' && (
            <>
              {showGameshow && (
                <button
                  type="button"
                  onClick={onClickGameshow}
                  className="h-9 px-3.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold text-xs inline-flex items-center gap-1.5 transition-colors"
                >
                  <Trophy className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                  <span>Đấu Trường Vinh Danh</span>
                </button>
              )}

              {canUsePhysicalPresentation && (
                <button
                  type="button"
                  onClick={onOpenPtPresentation}
                  className="h-9 px-3.5 rounded-xl bg-gradient-to-r from-[#D47A12] to-[#BA6208] hover:opacity-95 text-white font-bold text-xs inline-flex items-center gap-1.5 transition-opacity shadow-sm"
                >
                  <Presentation className="w-4 h-4" strokeWidth={1.75} />
                  <span>Trình chiếu Zoom</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* =====================================================================
          3. MOBILE PERSISTENT TOP HEADER (CỐ ĐỊNH 2 DÒNG Ở CẢ 2 PHÂN HỆ)
         ===================================================================== */}
      <header className="lg:hidden sticky top-0 z-40 w-full max-w-full bg-surface/95 border-b border-slate-200 px-2.5 sm:px-3.5 pt-safe pb-2.5 space-y-2">
        <div className="h-11 flex items-center justify-between gap-1.5 min-w-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <PhoenixLogo size="sm" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-sm font-extrabold text-slate-900 truncate leading-tight">
                  {uiSettings.appName}
                </span>
                <span className="shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-teal-800 border border-teal-200/90">
                  {roleLabel}
                </span>
              </div>
              <div className="text-[11px] font-medium text-slate-500 truncate leading-tight">
                {currentAccount
                  ? `${currentAccount.displayName} (@${currentAccount.username})`
                  : cohortName}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <DisplayControls compact />

            {currentAccount ? (
              <button
                type="button"
                onClick={onLogout}
                aria-label="Đăng xuất"
                title="Đăng xuất"
                className="tap-compact h-8 min-h-[32px] px-2 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-200 font-bold text-xs inline-flex items-center justify-center"
              >
                <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenLogin}
                className={`tap-compact h-8 min-h-[32px] px-2.5 rounded-xl text-white font-bold text-xs inline-flex items-center gap-1 shadow-sm ${
                  activeModule === 'physical'
                    ? 'bg-gradient-to-r from-[#177B82] to-[#1C829C]'
                    : 'bg-gradient-to-r from-[#237A56] to-[#1E8468]'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span className="hidden xs:inline sm:inline">Đăng nhập</span>
                <span className="sm:hidden">Vào</span>
              </button>
            )}
          </div>
        </div>

        {/* Fixed Row 2: Module Switcher never moves! */}
        <ModuleSwitcher
          activeModule={activeModule}
          onSelectModule={onSelectModule}
          compact
        />
      </header>

      {/* =====================================================================
          4. MAIN CONTENT WORKSPACE
         ===================================================================== */}
      <main
        className={
          activeModule === 'learning'
            ? `w-full max-w-7xl min-w-0 mx-auto px-3 sm:px-6 lg:px-6 xl:px-8 pt-3.5 lg:py-6 ${
                hasMobileBottomNav ? 'pb-24' : 'pb-10'
              }`
            : `w-full max-w-full min-w-0 px-2.5 sm:px-4 lg:px-4 xl:px-6 pt-3.5 lg:py-5 ${
                hasMobileBottomNav ? 'pb-24' : 'pb-10'
              }`
        }
      >
        {children}
      </main>

      {/* =====================================================================
          5. UNIFIED MOBILE BOTTOM SUB-TAB BAR (DÙNG CHUNG CẢ 2 PHÂN HỆ)
         ===================================================================== */}
      {hasMobileBottomNav && (
        <nav
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-surface border-t border-slate-200 pb-safe"
          aria-label="Điều hướng phân mục di động"
        >
          <div className={`grid ${mobileGridCols}`}>
            {activeModule === 'learning'
              ? visibleLearningItems.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = learningTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => onSelectLearningTab(tab.id)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`relative flex flex-col items-center justify-center min-h-[58px] px-1 py-1.5 transition-colors ${
                        isActive
                          ? 'text-emerald-700'
                          : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-[#237A56]"
                        />
                      )}
                      <Icon
                        className={`w-5 h-5 mb-0.5 ${
                          isActive ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                        strokeWidth={1.75}
                      />
                      {tab.id === 'admin' && showPendingHonorBadge && (
                        <span className="absolute top-1.5 right-1/4 px-1.5 py-0.5 rounded-full text-[9px] leading-none font-extrabold bg-amber-500 text-white tabular-nums">
                          {pendingLearningHonorCount}
                        </span>
                      )}
                      <span
                        className={`text-[11px] leading-tight ${
                          isActive ? 'font-bold' : 'font-medium'
                        }`}
                      >
                        {tab.shortLabel}
                      </span>
                    </button>
                  );
                })
              : visiblePtItems.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = ptSubTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => onSelectPtSubTab(tab.id)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`relative flex flex-col items-center justify-center min-h-[58px] px-1 py-1.5 transition-colors ${
                        isActive
                          ? 'text-teal-700'
                          : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-[#177B82]"
                        />
                      )}
                      <Icon
                        className={`w-5 h-5 mb-0.5 ${
                          isActive ? 'text-teal-700' : 'text-slate-500'
                        }`}
                        strokeWidth={1.75}
                      />
                      {tab.id === 'members' && showPendingPtHonorBadge && (
                        <span className="absolute top-1.5 right-1/4 px-1.5 py-0.5 rounded-full text-[9px] leading-none font-extrabold bg-amber-500 text-white tabular-nums">
                          {pendingPtHonorCount}
                        </span>
                      )}
                      <span
                        className={`text-[11px] leading-tight ${
                          isActive ? 'font-bold' : 'font-medium'
                        }`}
                      >
                        {tab.shortLabel}
                      </span>
                    </button>
                  );
                })}
          </div>
        </nav>
      )}
    </div>
  );
};
