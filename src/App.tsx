import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminSettings } from './components/admin/AdminSettings';
import { LoginModal } from './components/auth/LoginModal';
import { DailyCheckIn } from './components/checkin/DailyCheckIn';
import { WeeklyDashboard } from './components/dashboard/WeeklyDashboard';
import { InsightsSupport } from './components/insights/InsightsSupport';
import { Toast, ToastMessage } from './components/layout/Toast';
import { UnifiedAppShell } from './components/layout/UnifiedAppShell';
import { MemberJourneyModal } from './components/physical/MemberJourneyModal';
import { PhysicalTrainingModule } from './components/physical/PhysicalTrainingModule';
import { PtPresentationMode } from './components/physical/PtPresentationMode';
import { LearningSummaryTab } from './components/summary/LearningSummaryTab';
import { dataService } from './services/dataService';
import {
  AccountRole,
  AppModule,
  ClassBackupSnapshot,
  DailyLog,
  DailyLogWriteScope,
  getGroupIds,
  GroupId,
  GroupPresentationNoteMap,
  isSafeHttpUrl,
  LearningHonorRecord,
  Member,
  normalizeAccountRole,
  PtNominationStatus,
  PtRecordPatch,
  PtSubTabId,
  PtWeek,
  PtWeeklyRecord,
  TabId,
  UiSettings,
  UserAccount,
  WeekConfig,
} from './types';
import {
  computeWeeklyDashboard,
  pickDefaultPtWeekId,
  pickDefaultWeekNumber,
} from './utils/analytics';
import {
  canAccessPtManageTab,
  canManagePtSettings,
  canUsePresentationMode,
  canUsePtPresentation,
  canViewIndividualDetails,
  getAllowedTabs,
  getAuthLevel,
  getLockedGroup,
} from './utils/auth';

export function App() {
  const initialData = useMemo(() => dataService.loadAll(), []);

  const [members, setMembers] = useState<Member[]>(initialData.members);
  const [weeks, setWeeks] = useState<WeekConfig[]>(initialData.weeks);
  const [logs, setLogs] = useState<DailyLog[]>(initialData.logs);
  const [accounts, setAccounts] = useState<UserAccount[]>(initialData.accounts);
  const [uiSettings, setUiSettings] = useState<UiSettings>(
    initialData.uiSettings
  );
  const [groupNotes, setGroupNotes] = useState<GroupPresentationNoteMap>(
    initialData.groupNotes
  );
  const [ptWeeks, setPtWeeks] = useState<PtWeek[]>(initialData.ptWeeks);
  const [ptRecords, setPtRecords] = useState<PtWeeklyRecord[]>(
    initialData.ptRecords
  );
  const [learningHonors, setLearningHonors] = useState<LearningHonorRecord[]>(
    initialData.learningHonors
  );

  const [currentUser, setCurrentUser] = useState<UserAccount | null>(() =>
    dataService.getLoggedInAccount()
  );
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const handleOpenLoginModal = useCallback(() => setIsLoginModalOpen(true), []);
  const handleCloseLoginModal = useCallback(
    () => setIsLoginModalOpen(false),
    []
  );

  // Điều hướng 2 phân hệ & các tab con
  const [activeModule, setActiveModule] = useState<AppModule>(() => {
    try {
      const saved = window.localStorage.getItem('nslt_active_module');
      return saved === 'physical' ? 'physical' : 'learning';
    } catch {
      return 'learning';
    }
  });
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [ptSubTab, setPtSubTab] = useState<PtSubTabId>('tracker');

  // Tuần đang chọn của từng phân hệ (ưu tiên tuần đang diễn ra theo ngày hôm nay)
  const hadInitialWeeksRef = useRef(initialData.weeks.length > 0);
  const hadInitialPtWeeksRef = useRef(initialData.ptWeeks.length > 0);

  const [selectedWeek, setSelectedWeek] = useState<number>(() =>
    pickDefaultWeekNumber(initialData.weeks)
  );
  const [selectedPtWeekId, setSelectedPtWeekId] = useState<string>(() =>
    pickDefaultPtWeekId(initialData.ptWeeks)
  );

  // Trình chiếu Zoom cho Học Tập & Thể Chất
  const [isLearningPresentation, setIsLearningPresentation] = useState(false);
  const [isPtPresentation, setIsPtPresentation] = useState(false);
  const [presentationJourneyMember, setPresentationJourneyMember] =
    useState<Member | null>(null);
  const [isGameshowOpen, setIsGameshowOpen] = useState(false);

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback(
    (text: string, tone: 'success' | 'info' = 'success') => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({ id: Date.now(), text, tone });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, 3400);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Ẩn mượt màn hình chào Phượng Hoàng (#app-splash) sau khi ứng dụng khởi tạo xong
  useEffect(() => {
    const splash = document.getElementById('app-splash');
    if (!splash) return;
    const hideTimer = window.setTimeout(() => {
      splash.classList.add('splash-hidden');
    }, 420);
    const removeTimer = window.setTimeout(() => {
      splash.remove();
    }, 820);
    return () => {
      window.clearTimeout(hideTimer);
      window.clearTimeout(removeTimer);
    };
  }, []);

  const handleSelectModule = useCallback((mod: AppModule) => {
    setActiveModule(mod);
    setIsLearningPresentation(false);
    setIsPtPresentation(false);
    try {
      window.localStorage.setItem('nslt_active_module', mod);
      window.scrollTo({ top: 0, behavior: 'auto' });
    } catch {
      // ignore
    }
  }, []);

  const forceLogoutDueToPasswordChange = useCallback(() => {
    const activeSession = dataService.getAuthSession();
    if (!activeSession) return;
    void dataService.logout();
    setCurrentUser(null);
    setAccounts([]);
    setIsLearningPresentation(false);
    setIsPtPresentation(false);
    setActiveTab('dashboard');
    setPtSubTab('tracker');
    setUiSettings((prev) => ({ ...prev, gameshowUrl: '' }));
    notify(
      'Phiên đăng nhập đã hết hạn hoặc mật khẩu vừa được thay đổi. Vui lòng đăng nhập lại.',
      'info'
    );
  }, [notify]);

  const checkSessionValidity = useCallback(async () => {
    const activeSession = dataService.getAuthSession();
    if (!activeSession) return;

    const result = await dataService.verifySessionWithRemote();
    // Nếu người dùng đã bấm Đăng xuất (hoặc đổi tài khoản khác) trong lúc chờ mạng thì bỏ qua kết quả cũ
    const sessionAfter = dataService.getAuthSession();
    if (
      !sessionAfter ||
      sessionAfter.username.toLowerCase() !==
        activeSession.username.toLowerCase()
    ) {
      return;
    }

    if (result.passwordChanged) {
      forceLogoutDueToPasswordChange();
    } else if (result.account) {
      dataService.setAuthSession(result.account);
      setAccounts(dataService.getAccounts());
      setCurrentUser(result.account);
    }
  }, [forceLogoutDueToPasswordChange]);

  const applyDataset = useCallback(
    (dataset: ReturnType<typeof dataService.loadAll>) => {
      setMembers(dataset.members);
      setWeeks(dataset.weeks);
      setLogs(dataset.logs);
      setAccounts(dataset.accounts);
      setUiSettings(dataset.uiSettings);
      setGroupNotes(dataset.groupNotes);
      setPtWeeks(dataset.ptWeeks);
      setPtRecords(dataset.ptRecords);
      setLearningHonors(dataset.learningHonors);

      if (dataset.weeks.length > 0) {
        const shouldPickSmartDefault = !hadInitialWeeksRef.current;
        hadInitialWeeksRef.current = true;
        setSelectedWeek((prev) => {
          if (shouldPickSmartDefault) {
            return pickDefaultWeekNumber(dataset.weeks);
          }
          const exists = dataset.weeks.some((w) => w.weekNumber === prev);
          if (exists) return prev;
          return pickDefaultWeekNumber(dataset.weeks);
        });
      } else {
        hadInitialWeeksRef.current = false;
      }

      if (dataset.ptWeeks.length > 0) {
        const shouldPickSmartPtDefault = !hadInitialPtWeeksRef.current;
        hadInitialPtWeeksRef.current = true;
        setSelectedPtWeekId((prev) => {
          if (shouldPickSmartPtDefault) {
            return pickDefaultPtWeekId(dataset.ptWeeks);
          }
          const exists = dataset.ptWeeks.some((w) => w.id === prev);
          if (exists) return prev;
          return pickDefaultPtWeekId(dataset.ptWeeks);
        });
      } else {
        hadInitialPtWeeksRef.current = false;
      }

      const activeSession = dataService.getAuthSession();
      if (activeSession && dataset.accounts.length > 0) {
        const matchedAccount = dataset.accounts.find(
          (a) =>
            a.username.toLowerCase() === activeSession.username.toLowerCase() ||
            a.id === activeSession.accountId
        );
        if (matchedAccount) {
          dataService.setAuthSession(matchedAccount);
          setCurrentUser(matchedAccount);
        }
      }
    },
    [forceLogoutDueToPasswordChange]
  );

  // Tự động đồng bộ từ Supabase, kiểm tra đối chiếu mật khẩu khi tải trang / quay lại tab / Realtime UPDATE
  useEffect(() => {
    let isMounted = true;

    void checkSessionValidity();

    if (dataService.isRemoteEnabled()) {
      void dataService.syncFromRemote().then((remoteDataset) => {
        if (isMounted && remoteDataset) {
          applyDataset(remoteDataset);
        }
      });
    }

    const unsubscribe = dataService.subscribeToRealtime(
      (updatedDataset) => {
        if (isMounted) {
          applyDataset(updatedDataset);
        }
      },
      ({ username, deleted }) => {
        if (!isMounted) return;
        const activeSession = dataService.getAuthSession();
        if (
          activeSession &&
          username.toLowerCase() === activeSession.username.toLowerCase() &&
          deleted
        ) {
          forceLogoutDueToPasswordChange();
          return;
        }
        void checkSessionValidity();
      },
      (errorMessage) => {
        if (!isMounted) return;
        notify(errorMessage, 'info');
        void checkSessionValidity();
        if (dataService.isRemoteEnabled()) {
          void dataService.syncFromRemote().then((remoteDataset) => {
            if (isMounted && remoteDataset) {
              applyDataset(remoteDataset);
            }
          });
        }
      }
    );

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void checkSessionValidity();
      }
    };

    const handleWindowFocus = () => {
      void checkSessionValidity();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleWindowFocus);

    return () => {
      isMounted = false;
      unsubscribe();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [applyDataset, checkSessionValidity, forceLogoutDueToPasswordChange]);

  // Đồng bộ tiêu đề tab trình duyệt
  useEffect(() => {
    const moduleLabel =
      activeModule === 'physical' ? 'Ban Thể Chất' : 'Ban Học Tập';
    document.title = `${uiSettings.appName} — ${moduleLabel}`;
  }, [uiSettings.appName, activeModule]);

  const currentAccount = useMemo(() => {
    if (!currentUser) return null;
    const matched = accounts.find(
      (a) =>
        a.username.toLowerCase() === currentUser.username.toLowerCase() ||
        a.id === currentUser.id
    );
    return matched ?? currentUser;
  }, [accounts, currentUser]);

  const authLevel = useMemo(
    () => getAuthLevel(currentAccount),
    [currentAccount]
  );
  const allowedTabs = useMemo(
    () => getAllowedTabs(authLevel, Boolean(currentAccount)),
    [authLevel, currentAccount]
  );
  const lockedGroup = useMemo(
    () => getLockedGroup(currentAccount),
    [currentAccount]
  );
  const canUseLearningPresentation = useMemo(
    () => canUsePresentationMode(authLevel),
    [authLevel]
  );
  const canUsePhysicalPresentation = useMemo(
    () => canUsePtPresentation(authLevel),
    [authLevel]
  );
  const canViewIndividuals = useMemo(
    () => canViewIndividualDetails(authLevel),
    [authLevel]
  );

  // Bảo vệ quyền truy cập sub-tab của cả 2 phân hệ
  useEffect(() => {
    if (!allowedTabs.includes(activeTab)) {
      setActiveTab('dashboard');
    }
  }, [allowedTabs, activeTab]);

  useEffect(() => {
    if (ptSubTab === 'members' && !canAccessPtManageTab(authLevel)) {
      setPtSubTab('tracker');
    } else if (ptSubTab === 'settings' && !canManagePtSettings(authLevel)) {
      setPtSubTab('tracker');
    }
  }, [ptSubTab, authLevel]);

  // Bảo vệ chế độ trình chiếu
  useEffect(() => {
    if (!canUseLearningPresentation && isLearningPresentation) {
      setIsLearningPresentation(false);
    }
    if (!canUsePhysicalPresentation && isPtPresentation) {
      setIsPtPresentation(false);
    }
  }, [
    canUseLearningPresentation,
    isLearningPresentation,
    canUsePhysicalPresentation,
    isPtPresentation,
  ]);

  // Thoát chế độ trình chiếu Zoom bằng phím Escape
  useEffect(() => {
    if (!isLearningPresentation && !isPtPresentation) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (document.querySelector('[role="dialog"]')) return;
        setIsLearningPresentation(false);
        setIsPtPresentation(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLearningPresentation, isPtPresentation]);

  const currentWeek = useMemo(
    () => weeks.find((w) => w.weekNumber === selectedWeek) ?? weeks[0],
    [weeks, selectedWeek]
  );

  const activeGroupIds = useMemo(
    () =>
      getGroupIds(
        uiSettings.groupNames,
        members.map((m) => m.group)
      ),
    [uiSettings.groupNames, members]
  );

  const sidebarSummary = useMemo(
    () =>
      computeWeeklyDashboard(
        members,
        logs,
        selectedWeek,
        currentWeek?.studyDates,
        activeGroupIds
      ),
    [members, logs, selectedWeek, currentWeek, activeGroupIds]
  );

  const dashboardGroupFilter = useMemo(() => {
    if (
      (authLevel === 'group' || authLevel === 'group_officer') &&
      !uiSettings.allowGroupOfficerViewOtherGroups
    ) {
      return lockedGroup;
    }
    return null;
  }, [authLevel, uiSettings.allowGroupOfficerViewOtherGroups, lockedGroup]);

  const handleAuthenticate = (username: string, password: string) => {
    return dataService.authenticate(username, password);
  };

  const handleLoginSuccess = (account: UserAccount) => {
    dataService.setAuthSession(account);
    setAccounts(dataService.getAccounts());
    setCurrentUser(account);
    setIsLoginModalOpen(false);
    const normalizedRole = normalizeAccountRole(account.role, account.username);
    if (normalizedRole === 'banthechat') {
      handleSelectModule('physical');
    } else if (normalizedRole === 'banhoctap') {
      handleSelectModule('learning');
    }
    if (dataService.isRemoteEnabled()) {
      void dataService.syncFromRemote().then((remoteDataset) => {
        if (remoteDataset) {
          applyDataset(remoteDataset);
        }
      });
    }
    notify(`Xin chào ${account.displayName} (@${account.username})!`, 'success');
  };

  const handleLogout = () => {
    void dataService.logout();
    setCurrentUser(null);
    setAccounts([]);
    setIsLearningPresentation(false);
    setIsPtPresentation(false);
    setActiveTab('dashboard');
    setPtSubTab('tracker');
    setUiSettings((prev) => ({ ...prev, gameshowUrl: '' }));
    notify('Đã đăng xuất về chế độ xem công khai.', 'info');
  };

  const handleSelectLearningTab = (tab: TabId) => {
    if (!allowedTabs.includes(tab)) {
      setActiveTab('dashboard');
      return;
    }
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleSelectPtSubTab = (tab: PtSubTabId) => {
    setPtSubTab(tab);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleOpenLearningPresentation = () => {
    if (!canUseLearningPresentation) return;
    setActiveModule('learning');
    setActiveTab('dashboard');
    setIsLearningPresentation(true);
  };

  const handleOpenPtPresentation = () => {
    if (!canUsePhysicalPresentation) return;
    setActiveModule('physical');
    setPtSubTab('tracker');
    setIsPtPresentation(true);
  };

  const handleClickGameshow = () => {
    const url = uiSettings.gameshowUrl?.trim();
    if (url && isSafeHttpUrl(url)) {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      setIsGameshowOpen(true);
    }
  };

  // Ban Học Tập handlers (bọc useCallback ổn định tham chiếu để React.memo chỉ render đúng 1 dòng vừa bấm!)
  const handleUpsertLog = useCallback(
    (nextLog: DailyLog, scope: DailyLogWriteScope = 'full') => {
      const updatedLogs = dataService.upsertLog(nextLog, scope);
      setLogs(updatedLogs);
    },
    []
  );

  const handleUpsertLogsBatch = useCallback(
    (batch: DailyLog[], scope: DailyLogWriteScope = 'full') => {
      const updatedLogs = dataService.upsertLogsBatch(batch, scope);
      setLogs(updatedLogs);
    },
    []
  );

  const handleSaveMember = useCallback((member: Member) => {
    const updatedMembers = dataService.saveMember(member);
    setMembers(updatedMembers);
    setPtRecords(dataService.getPtRecords());
  }, []);

  const handleDeleteMember = useCallback((memberId: string) => {
    const updated = dataService.deleteMember(memberId);
    setMembers(updated.members);
    setLogs(updated.logs);
    setPtRecords(updated.ptRecords);
    setLearningHonors(updated.learningHonors);
  }, []);

  const handleSaveWeek = useCallback((week: WeekConfig) => {
    const updatedWeeks = dataService.saveWeek(week);
    setWeeks(updatedWeeks);
    setLogs(dataService.getLogs());
  }, []);

  const handleDeleteWeek = useCallback(async (weekNumber: number) => {
    const updated = await dataService.deleteWeek(weekNumber);
    setWeeks(updated.weeks);
    setLogs(updated.logs);
    setGroupNotes(updated.groupNotes);
    setLearningHonors(updated.learningHonors);
    if (updated.weeks.length > 0) {
      setSelectedWeek((prev) =>
        updated.weeks.some((w) => w.weekNumber === prev)
          ? prev
          : pickDefaultWeekNumber(updated.weeks)
      );
    }
  }, []);

  const handleUpdateAccountDetails = async (
    accountId: string,
    updates: { displayName: string; newPassword?: string }
  ) => {
    const sessionBefore = dataService.getAuthSession();
    const updatedAccounts = await dataService.updateAccountDetails(
      accountId,
      updates
    );
    setAccounts(updatedAccounts);

    if (sessionBefore) {
      const currentAccAfter = updatedAccounts.find(
        (a) =>
          a.username.toLowerCase() === sessionBefore.username.toLowerCase() ||
          a.id === sessionBefore.accountId
      );
      if (currentAccAfter) {
        setCurrentUser(currentAccAfter);
      }
    }
  };

  const handleExportBackup = useCallback(() => {
    return dataService.buildFullBackupSnapshot();
  }, []);

  const handleRestoreBackup = useCallback(
    async (snapshot: ClassBackupSnapshot) => {
      const restored = await dataService.restoreFromBackupSnapshot(snapshot);
      applyDataset(restored);
    },
    [applyDataset]
  );

  const handleSaveUiSettings = (settings: UiSettings) => {
    const saved = dataService.saveUiSettings(settings);
    setUiSettings(saved);
  };

  const handleSaveGroupNote = (
    weekNumber: number,
    group: GroupId,
    note: string
  ) => {
    const updated = dataService.saveGroupNote(weekNumber, group, note);
    setGroupNotes(updated);
  };

  const handleUpsertLearningHonor = async (input: {
    weekNumber: number;
    memberId: string;
    nominationStatus: PtNominationStatus;
    reason?: string;
  }) => {
    const next = await dataService.upsertLearningHonor(input, authLevel);
    setLearningHonors(next);
  };

  // Ban Thể Chất handlers
  const handleCreatePtWeek = async (input: {
    weekNumber: number;
    title: string;
    startDate: string;
    endDate: string;
  }): Promise<PtWeek> => {
    const res = await dataService.createPtWeek(input);
    setPtWeeks(res.ptWeeks);
    setPtRecords(res.ptRecords);
    return res.createdWeek;
  };

  const handleUpdatePtWeek = async (week: PtWeek) => {
    const nextWeeks = await dataService.updatePtWeek(week);
    setPtWeeks(nextWeeks);
  };

  const handleDeletePtWeek = async (weekId: string) => {
    const res = await dataService.deletePtWeek(weekId);
    setPtWeeks(res.ptWeeks);
    setPtRecords(res.ptRecords);
    setSelectedPtWeekId((prev) =>
      res.ptWeeks.some((w) => w.id === prev)
        ? prev
        : pickDefaultPtWeekId(res.ptWeeks)
    );
  };

  const handleSyncMembersToPtWeek = async (weekId: string): Promise<number> => {
    const res = await dataService.syncActiveMembersToPtWeek(weekId);
    setPtRecords(res.ptRecords);
    return res.addedCount;
  };

  const handleSavePtRecord = async (record: PtWeeklyRecord) => {
    const next = await dataService.upsertPtWeeklyRecord(record, authLevel);
    setPtRecords(next);
  };

  const handlePatchPtRecord = useCallback(
    async (patch: PtRecordPatch) => {
      const next = await dataService.patchPtWeeklyRecord(
        patch,
        authLevel,
        setPtRecords
      );
      setPtRecords(next);
    },
    [authLevel]
  );

  const handleDeletePtRecord = async (weekId: string, memberId: string) => {
    const next = await dataService.deletePtWeeklyRecord(weekId, memberId);
    setPtRecords(next);
  };

  const handleSavePtSystemSettings = async (input: {
    cohortName: string;
    gameshowUrl: string;
  }) => {
    const next = await dataService.savePtSystemSettings(input);
    setUiSettings(next);
  };

  const handleCreateAccount = async (input: {
    username: string;
    password: string;
    displayName: string;
    role: AccountRole;
    assignedGroup: GroupId | null;
  }) => {
    const next = await dataService.createAccount(input);
    setAccounts(next);
  };

  const handleDeleteAccount = async (accountId: string) => {
    const next = await dataService.deleteAccount(accountId);
    setAccounts(next);
  };

  const pendingLearningHonorCount = useMemo(
    () =>
      learningHonors.filter(
        (h) => h.weekNumber === selectedWeek && h.nominationStatus === 'pending'
      ).length,
    [learningHonors, selectedWeek]
  );

  const pendingPtHonorCount = useMemo(() => {
    const activeWeekId =
      selectedPtWeekId ||
      (ptWeeks.length > 0
        ? [...ptWeeks].sort((a, b) => a.weekNumber - b.weekNumber)[
            ptWeeks.length - 1
          ].id
        : '');
    if (!activeWeekId) return 0;
    return ptRecords.filter(
      (r) => r.weekId === activeWeekId && r.nominationStatus === 'pending'
    ).length;
  }, [ptRecords, ptWeeks, selectedPtWeekId]);

  const handleUpdateMemberAvatar = (member: Member, nextAvatarUrl: string) => {
    handleSaveMember({
      ...member,
      avatarUrl: nextAvatarUrl,
    });
  };

  const handleToggleLearningPrevHonors = () => {
    if (authLevel !== 'admin' && authLevel !== 'banhoctap') return;
    const nextValue = !uiSettings.showLearningPrevHonors;
    handleSaveUiSettings({
      ...uiSettings,
      showLearningPrevHonors: nextValue,
    });
    notify(
      nextValue
        ? 'Đã bật hiển thị Banner Vinh Danh Tuần Trước (Ban Học Tập) cho cả lớp.'
        : 'Đã ẩn Banner Vinh Danh Tuần Trước (Ban Học Tập) khỏi cả lớp.',
      nextValue ? 'success' : 'info'
    );
  };

  const handleTogglePhysicalPrevHonors = () => {
    if (authLevel !== 'admin' && authLevel !== 'banthechat') return;
    const nextValue = !uiSettings.showPhysicalPrevHonors;
    handleSaveUiSettings({
      ...uiSettings,
      showPhysicalPrevHonors: nextValue,
    });
    notify(
      nextValue
        ? 'Đã bật hiển thị Banner Vinh Danh Tuần Trước (Ban Thể Chất) cho cả lớp.'
        : 'Đã ẩn Banner Vinh Danh Tuần Trước (Ban Thể Chất) khỏi cả lớp.',
      nextValue ? 'success' : 'info'
    );
  };

  // Fullscreen Presentation Mode — Ban Học Tập
  if (isLearningPresentation && canUseLearningPresentation) {
    return (
      <div className="min-h-screen bg-canvas text-slate-900">
        <WeeklyDashboard
          members={members}
          logs={logs}
          weeks={weeks}
          selectedWeek={selectedWeek}
          onSelectWeek={setSelectedWeek}
          uiSettings={uiSettings}
          groupNotes={groupNotes}
          learningHonors={learningHonors}
          authLevel={authLevel}
          onSaveGroupNote={handleSaveGroupNote}
          onUpdateMemberAvatar={handleUpdateMemberAvatar}
          canUsePresentation={canUseLearningPresentation}
          canViewIndividualDetails={canViewIndividuals}
          lockedGroup={lockedGroup}
          visibleGroupFilter={dashboardGroupFilter}
          isAdmin={authLevel === 'admin'}
          isPresentationMode={true}
          onTogglePresentation={setIsLearningPresentation}
          onNotify={notify}
        />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </div>
    );
  }

  // Fullscreen Presentation Mode — Ban Thể Chất
  if (isPtPresentation && canUsePhysicalPresentation) {
    return (
      <>
        <PtPresentationMode
          ptWeeks={ptWeeks}
          selectedWeekId={selectedPtWeekId}
          onSelectWeek={setSelectedPtWeekId}
          members={members}
          ptRecords={ptRecords}
          cohortName={uiSettings.cohortName?.trim() || 'Nhân Sinh'}
          groupNames={uiSettings.groupNames}
          onSelectMember={setPresentationJourneyMember}
          onExit={() => setIsPtPresentation(false)}
          onNotify={notify}
        />
        <MemberJourneyModal
          member={presentationJourneyMember}
          ptWeeks={ptWeeks}
          ptRecords={ptRecords}
          groupNames={uiSettings.groupNames}
          onClose={() => setPresentationJourneyMember(null)}
        />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  return (
    <>
      <UnifiedAppShell
        activeModule={activeModule}
        onSelectModule={handleSelectModule}
        learningTab={activeTab}
        allowedLearningTabs={allowedTabs}
        onSelectLearningTab={handleSelectLearningTab}
        currentLearningWeek={currentWeek}
        learningTotalMembers={sidebarSummary.totalMembers}
        learningQualifiedCount={sidebarSummary.qualifiedCount}
        learningQualifiedRate={sidebarSummary.qualifiedRate}
        pendingLearningHonorCount={pendingLearningHonorCount}
        canUseLearningPresentation={canUseLearningPresentation}
        onOpenLearningPresentation={handleOpenLearningPresentation}
        ptSubTab={ptSubTab}
        pendingPtHonorCount={pendingPtHonorCount}
        onSelectPtSubTab={handleSelectPtSubTab}
        onOpenPtPresentation={handleOpenPtPresentation}
        onClickGameshow={handleClickGameshow}
        currentAccount={currentAccount}
        authLevel={authLevel}
        lockedGroup={lockedGroup}
        uiSettings={uiSettings}
        onOpenLogin={handleOpenLoginModal}
        onLogout={handleLogout}
      >
        {activeModule === 'learning' ? (
          <>
            {activeTab === 'dashboard' && (
              <WeeklyDashboard
                members={members}
                logs={logs}
                weeks={weeks}
                selectedWeek={selectedWeek}
                onSelectWeek={setSelectedWeek}
                uiSettings={uiSettings}
                groupNotes={groupNotes}
                learningHonors={learningHonors}
                authLevel={authLevel}
                onSaveGroupNote={handleSaveGroupNote}
                onUpdateMemberAvatar={handleUpdateMemberAvatar}
                onToggleLearningPrevHonors={handleToggleLearningPrevHonors}
                onOpenHonorManagement={() => handleSelectLearningTab('admin')}
                canUsePresentation={canUseLearningPresentation}
                canViewIndividualDetails={canViewIndividuals}
                lockedGroup={lockedGroup}
                visibleGroupFilter={dashboardGroupFilter}
                isAdmin={authLevel === 'admin'}
                isPresentationMode={false}
                onTogglePresentation={setIsLearningPresentation}
                onNotify={notify}
              />
            )}

            {activeTab === 'summary' &&
              Boolean(currentAccount) &&
              allowedTabs.includes('summary') && (
                <LearningSummaryTab
                  members={members}
                  logs={logs}
                  weeks={weeks}
                  learningHonors={learningHonors}
                  selectedWeek={selectedWeek}
                  onSelectWeek={setSelectedWeek}
                  uiSettings={uiSettings}
                  authLevel={authLevel}
                  lockedGroup={lockedGroup}
                  onNotify={notify}
                />
              )}

            {activeTab === 'checkin' &&
              Boolean(currentAccount) &&
              allowedTabs.includes('checkin') && (
                <DailyCheckIn
                  members={members}
                  logs={logs}
                  weeks={weeks}
                  selectedWeek={selectedWeek}
                  onSelectWeek={setSelectedWeek}
                  lockedGroup={lockedGroup}
                  currentAccount={currentAccount}
                  groupNames={uiSettings.groupNames}
                  onUpsertLog={handleUpsertLog}
                  onUpsertLogsBatch={handleUpsertLogsBatch}
                  onNotify={notify}
                />
              )}

            {activeTab === 'insights' && allowedTabs.includes('insights') && (
              <InsightsSupport
                members={members}
                logs={logs}
                weeks={weeks}
                selectedWeek={selectedWeek}
                groupNames={uiSettings.groupNames}
                learningHonors={learningHonors}
                onSelectWeek={setSelectedWeek}
              />
            )}

            {activeTab === 'admin' && allowedTabs.includes('admin') && (
              <AdminSettings
                members={members}
                weeks={weeks}
                logs={logs}
                learningHonors={learningHonors}
                accounts={accounts}
                uiSettings={uiSettings}
                selectedWeek={selectedWeek}
                authLevel={authLevel}
                lockedGroup={lockedGroup}
                isAdmin={authLevel === 'admin'}
                onSelectWeek={setSelectedWeek}
                onUpsertLearningHonor={handleUpsertLearningHonor}
                onSaveMember={handleSaveMember}
                onDeleteMember={handleDeleteMember}
                onSaveWeek={handleSaveWeek}
                onDeleteWeek={handleDeleteWeek}
                ptWeekCount={ptWeeks.length}
                ptRecordCount={ptRecords.length}
                onExportBackup={handleExportBackup}
                onRestoreBackup={handleRestoreBackup}
                onUpdateAccountDetails={handleUpdateAccountDetails}
                onCreateAccount={handleCreateAccount}
                onDeleteAccount={handleDeleteAccount}
                onSaveUiSettings={handleSaveUiSettings}
                onNotify={notify}
              />
            )}
          </>
        ) : (
          <PhysicalTrainingModule
            subTab={ptSubTab}
            selectedWeekId={selectedPtWeekId}
            onSelectWeekId={setSelectedPtWeekId}
            authLevel={authLevel}
            lockedGroup={lockedGroup}
            members={members}
            ptWeeks={ptWeeks}
            ptRecords={ptRecords}
            accounts={accounts}
            uiSettings={uiSettings}
            isGameshowOpen={isGameshowOpen}
            onOpenGameshowModal={() => setIsGameshowOpen(true)}
            onCloseGameshowModal={() => setIsGameshowOpen(false)}
            onClickGameshow={handleClickGameshow}
            onOpenPresentation={handleOpenPtPresentation}
            onOpenLogin={handleOpenLoginModal}
            onSelectSubTab={handleSelectPtSubTab}
            onSaveMember={handleSaveMember}
            onDeleteMember={handleDeleteMember}
            onCreatePtWeek={handleCreatePtWeek}
            onUpdatePtWeek={handleUpdatePtWeek}
            onDeletePtWeek={handleDeletePtWeek}
            onSyncMembersToWeek={handleSyncMembersToPtWeek}
            onSavePtRecord={handleSavePtRecord}
            onPatchPtRecord={handlePatchPtRecord}
            onDeletePtRecord={handleDeletePtRecord}
            onSavePtSystemSettings={handleSavePtSystemSettings}
            onSaveUiSettings={handleSaveUiSettings}
            onTogglePhysicalPrevHonors={handleTogglePhysicalPrevHonors}
            onJumpToAccountAdmin={() => {
              setActiveModule('learning');
              setActiveTab('admin');
            }}
            onNotify={notify}
          />
        )}
      </UnifiedAppShell>

      <LoginModal
        isOpen={isLoginModalOpen}
        onClose={handleCloseLoginModal}
        onAuthenticate={handleAuthenticate}
        onLoginSuccess={handleLoginSuccess}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </>
  );
}

export default App;
