import {
  SEED_ACCOUNTS,
  SEED_GROUP_NOTES,
  SEED_LEARNING_HONORS,
  SEED_LOGS,
  SEED_MEMBERS,
  SEED_PT_RECORDS,
  SEED_PT_WEEKS,
  SEED_WEEKS,
} from '../data/seedData';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  AccountRole,
  AttendanceStatus,
  AuthLevel,
  CameraStatus,
  ClassBackupSnapshot,
  DailyLog,
  DailyLogWriteScope,
  DEFAULT_UI_SETTINGS,
  FINAL_GOAL_OPTIONS,
  FinalGoal,
  getGroupNumber,
  getGroupPresentationNoteKey,
  GroupId,
  GroupPresentationNoteMap,
  HomeworkStatus,
  isSafeHttpUrl,
  LearningHonorRecord,
  Member,
  MemberRole,
  MemberStatus,
  normalizeAccountRole,
  normalizeGroupId,
  normalizeNumericGroupId,
  PtNominationStatus,
  PtRecordPatch,
  PtWeek,
  PtWeeklyRecord,
  sortGroupIds,
  UiSettings,
  UserAccount,
  WeekConfig,
} from '../types';
import {
  computePtKmBreakdown,
  createEmptyPtDailyLogs,
  normalizePtDailyLogs,
  normalizePtNominationStatus,
  normalizePtStatus,
} from '../utils/ptAnalytics';

export type DataSourceMode = 'supabase' | 'local';

export interface LearningDataset {
  members: Member[];
  weeks: WeekConfig[];
  logs: DailyLog[];
  accounts: UserAccount[];
  uiSettings: UiSettings;
  groupNotes: GroupPresentationNoteMap;
  ptWeeks: PtWeek[];
  ptRecords: PtWeeklyRecord[];
  learningHonors: LearningHonorRecord[];
}

export interface AuthSession {
  accountId: string;
  username: string;
  /** Chỉ sử dụng khi chạy chế độ Local Fallback (không có Supabase). */
  password?: string;
  /** Token phiên ngẫu nhiên 256-bit (chỉ lưu hash SHA-256 trên Supabase). */
  sessionToken?: string;
  /** Phiên bản phiên để tự đăng xuất tức thì qua Realtime khi Admin đổi mật khẩu. */
  sessionVersion?: number;
  displayName?: string;
  role?: AccountRole;
  group_id?: number | null;
  groupId?: number | null;
  assignedGroup?: GroupId | null;
}

export interface ILearningDataService {
  isRemoteEnabled(): boolean;
  loadAll(): LearningDataset;
  syncFromRemote(): Promise<LearningDataset | null>;
  subscribeToRealtime(
    onUpdate: (dataset: LearningDataset) => void,
    onSessionVersionChange?: (payload: {
      username: string;
      sessionVersion: number | null;
      deleted: boolean;
    }) => void,
    onRemoteError?: (message: string) => void
  ): () => void;
  getMembers(): Member[];
  saveMember(member: Member): Member[];
  deleteMember(memberId: string): LearningDataset;
  getWeeks(): WeekConfig[];
  saveWeek(week: WeekConfig): WeekConfig[];
  deleteWeek(weekNumber: number): Promise<LearningDataset>;
  getLogs(): DailyLog[];
  upsertLog(log: DailyLog, scope?: DailyLogWriteScope): DailyLog[];
  upsertLogsBatch(
    logsToUpsert: DailyLog[],
    scope?: DailyLogWriteScope
  ): DailyLog[];
  getAccounts(): UserAccount[];
  authenticate(username: string, password: string): Promise<UserAccount | null>;
  logout(): Promise<void>;
  updateAccountDetails(
    accountId: string,
    updates: { displayName: string; newPassword?: string }
  ): Promise<UserAccount[]>;
  updateAccountPassword(
    accountId: string,
    newPassword: string
  ): Promise<UserAccount[]>;
  createAccount(input: {
    username: string;
    password: string;
    displayName: string;
    role: AccountRole;
    assignedGroup: GroupId | null;
  }): Promise<UserAccount[]>;
  deleteAccount(accountId: string): Promise<UserAccount[]>;
  getAuthSession(): AuthSession | null;
  setAuthSession(
    account: UserAccount | null,
    meta?: { sessionToken?: string; sessionVersion?: number }
  ): void;
  getLoggedInAccount(): UserAccount | null;
  verifySessionWithRemote(): Promise<{
    isValid: boolean;
    passwordChanged: boolean;
    account: UserAccount | null;
  }>;
  getLoggedInAccountId(): string | null;
  setLoggedInAccountId(accountId: string | null): void;
  getUiSettings(): UiSettings;
  saveUiSettings(settings: UiSettings): UiSettings;
  savePtSystemSettings(settings: {
    cohortName: string;
    gameshowUrl: string;
  }): Promise<UiSettings>;
  getGroupNotes(): GroupPresentationNoteMap;
  saveGroupNote(
    weekNumber: number,
    group: GroupId,
    note: string
  ): GroupPresentationNoteMap;
  getPtWeeks(): PtWeek[];
  getPtRecords(): PtWeeklyRecord[];
  createPtWeek(input: {
    weekNumber: number;
    title: string;
    startDate: string;
    endDate: string;
  }): Promise<{
    ptWeeks: PtWeek[];
    ptRecords: PtWeeklyRecord[];
    createdWeek: PtWeek;
  }>;
  updatePtWeek(week: PtWeek): Promise<PtWeek[]>;
  deletePtWeek(weekId: string): Promise<{
    ptWeeks: PtWeek[];
    ptRecords: PtWeeklyRecord[];
  }>;
  syncActiveMembersToPtWeek(weekId: string): Promise<{
    ptRecords: PtWeeklyRecord[];
    addedCount: number;
  }>;
  upsertPtWeeklyRecord(
    record: PtWeeklyRecord,
    actorRole: AuthLevel
  ): Promise<PtWeeklyRecord[]>;
  patchPtWeeklyRecord(
    patch: PtRecordPatch,
    actorRole: AuthLevel,
    onOptimistic?: (records: PtWeeklyRecord[]) => void
  ): Promise<PtWeeklyRecord[]>;
  deletePtWeeklyRecord(
    weekId: string,
    memberId: string
  ): Promise<PtWeeklyRecord[]>;
  getLearningHonors(): LearningHonorRecord[];
  upsertLearningHonor(
    input: {
      weekNumber: number;
      memberId: string;
      nominationStatus: PtNominationStatus;
      reason?: string;
    },
    actorRole: AuthLevel
  ): Promise<LearningHonorRecord[]>;
  buildFullBackupSnapshot(): Promise<ClassBackupSnapshot>;
  restoreFromBackupSnapshot(
    snapshot: ClassBackupSnapshot
  ): Promise<LearningDataset>;
}

const STORAGE_KEYS = {
  MEMBERS: 'nslt_v4_members',
  WEEKS: 'nslt_v4_weeks',
  LOGS: 'nslt_v4_logs',
  ACCOUNTS: 'nslt_v4_accounts',
  AUTH_ACCOUNT_ID: 'nslt_v4_auth_account_id',
  AUTH_PASSWORD: 'nslt_v4_auth_password',
  AUTH_SESSION: 'nslt_v4_auth_session',
  UI_SETTINGS: 'nslt_v4_ui_settings',
  GROUP_NOTES: 'nslt_v4_group_notes',
  PT_WEEKS: 'nslt_v4_pt_weeks',
  PT_RECORDS: 'nslt_v4_pt_records',
  LEARNING_HONORS: 'nslt_v4_learning_honors',
} as const;

interface LearningHonorRow {
  id: string;
  week_number: number;
  member_id: string;
  is_nominated: boolean | null;
  nomination_status: string | null;
  reason: string | null;
  updated_by_role?: string | null;
  updated_at?: string | null;
}

interface MemberRow {
  id: string;
  stt: number;
  full_name: string;
  group_code: string;
  group_id?: string | number | null;
  group?: string | number | null;
  role: string;
  status: string;
  joined_date: string;
  inactive_date: string | null;
  final_goal?: string | null;
  is_active?: boolean | null;
  avatar_url?: string | null;
}

interface PtWeekRow {
  id: string;
  week_number: number;
  title: string;
  start_date: string;
  end_date: string;
  created_at?: string;
}

interface PtWeeklyRecordRow {
  id: string;
  week_id: string;
  member_id: string;
  daily_logs: unknown;
  total_km: number | string;
  status: string;
  note: string | null;
  is_nominated: boolean | null;
  nomination_status: string | null;
  updated_by_role?: string | null;
  updated_at?: string | null;
}

interface WeekRow {
  week_number: number;
  label: string;
  topic: string;
  start_date: string;
  end_date: string;
  study_dates: string[];
}

interface DailyLogRow {
  id: string;
  log_date: string;
  week_number: number;
  member_id: string;
  attendance: string;
  homework: string;
  camera: string;
  morning_note: string;
  homework_feedback: string;
  general_note: string;
  scope?: DailyLogWriteScope;
}

interface AppSettingsRow {
  id: string;
  app_name: string;
  app_subtitle: string;
  group_names: Record<GroupId, string>;
  show_group_summary: boolean;
  show_percentage: boolean;
  allow_group_officer_view_other_groups: boolean;
  show_learning_prev_honors?: boolean | null;
  show_physical_prev_honors?: boolean | null;
  cohort_name?: string | null;
  gameshow_url?: string | null;
}

interface GroupNoteRow {
  week_number: number;
  group_code: string;
  content: string;
}

interface AccountRow {
  id?: string | number;
  username: string;
  password?: string;
  name?: string | null;
  display_name?: string | null;
  displayName?: string | null;
  role?: string | null;
  group_id?: string | number | null;
  groupId?: string | number | null;
  assigned_group?: string | number | null;
  assignedGroup?: string | number | null;
  session_version?: number | null;
}

interface SecLoginResult {
  ok: boolean;
  locked?: boolean;
  error?: string;
  token?: string;
  session_version?: number;
  account?: AccountRow;
}

interface SecVerifyResult {
  valid: boolean;
  session_version?: number;
  account?: AccountRow;
}

function cloneSeedMembers(): Member[] {
  return SEED_MEMBERS.map((m) => ({ ...m }));
}

function cloneSeedWeeks(): WeekConfig[] {
  return SEED_WEEKS.map((w) => ({
    ...w,
    studyDates: [...w.studyDates],
  }));
}

function cloneSeedLogs(): DailyLog[] {
  return SEED_LOGS.map((l) => ({ ...l }));
}

function cloneSeedAccounts(): UserAccount[] {
  return SEED_ACCOUNTS.map((a) => ({ ...a }));
}

function cloneDefaultUiSettings(): UiSettings {
  return {
    ...DEFAULT_UI_SETTINGS,
    groupNames: { ...DEFAULT_UI_SETTINGS.groupNames },
  };
}

function cloneSeedGroupNotes(): GroupPresentationNoteMap {
  return { ...SEED_GROUP_NOTES };
}

function cloneSeedPtWeeks(): PtWeek[] {
  return SEED_PT_WEEKS.map((w) => ({ ...w }));
}

function cloneSeedPtRecords(): PtWeeklyRecord[] {
  return SEED_PT_RECORDS.map((r) => ({
    ...r,
    dailyLogs: normalizePtDailyLogs(r.dailyLogs),
  }));
}

function cloneSeedLearningHonors(): LearningHonorRecord[] {
  return SEED_LEARNING_HONORS.map((r) => ({ ...r }));
}

function mapRowToLearningHonor(row: LearningHonorRow): LearningHonorRecord {
  const nominationStatus = normalizePtNominationStatus(
    row.nomination_status,
    Boolean(row.is_nominated)
  );
  return {
    id: String(row.id),
    weekNumber: Number(row.week_number),
    memberId: String(row.member_id),
    isNominated: nominationStatus !== 'none',
    nominationStatus,
    reason: row.reason ?? '',
    updatedAt: row.updated_at || new Date().toISOString(),
  };
}

function generateUuid(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function normalizeFinalGoal(raw: unknown): FinalGoal {
  const val = String(raw ?? '').trim() as FinalGoal;
  return FINAL_GOAL_OPTIONS.includes(val) ? val : '';
}

function normalizePtWeekOrder(weeks: PtWeek[]): PtWeek[] {
  return [...weeks].sort((a, b) => a.weekNumber - b.weekNumber);
}

function readStorageArray<T>(
  key: string,
  localFallbackFactory: () => T[]
): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      if (isSupabaseConfigured) {
        return [];
      }
      const initial = localFallbackFactory();
      window.localStorage.setItem(key, JSON.stringify(initial));
      return initial;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      if (isSupabaseConfigured) {
        return [];
      }
      const initial = localFallbackFactory();
      window.localStorage.setItem(key, JSON.stringify(initial));
      return initial;
    }
    return parsed as T[];
  } catch {
    if (isSupabaseConfigured) {
      return [];
    }
    const initial = localFallbackFactory();
    try {
      window.localStorage.setItem(key, JSON.stringify(initial));
    } catch {
      // Ignore storage quota errors
    }
    return initial;
  }
}

function writeStorageValue<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.error(`Không thể lưu dữ liệu vào localStorage (${key}):`, error);
  }
}

function normalizeMemberOrder(members: Member[]): Member[] {
  return [...members].sort((a, b) => a.stt - b.stt);
}

function normalizeWeekOrder(weeks: WeekConfig[]): WeekConfig[] {
  return [...weeks].sort((a, b) => a.weekNumber - b.weekNumber);
}

function sanitizeGroupNamesMap(
  rawGroupNames: unknown
): Record<GroupId, string> {
  const result: Record<GroupId, string> = {};
  if (rawGroupNames && typeof rawGroupNames === 'object' && !Array.isArray(rawGroupNames)) {
    const entries = Object.entries(rawGroupNames as Record<string, unknown>);
    const validKeys = sortGroupIds(entries.map(([k]) => k));
    for (const key of validKeys) {
      const matched = entries.find(([k]) => normalizeGroupId(k) === key);
      const rawVal = matched ? String(matched[1] ?? '').trim() : '';
      const num = getGroupNumber(key);
      result[key] = rawVal || (num < 9999 ? `Nhóm ${num}` : key);
    }
  }
  if (Object.keys(result).length === 0) {
    return { ...DEFAULT_UI_SETTINGS.groupNames };
  }
  return result;
}

function sanitizeUiSettings(
  raw: Partial<UiSettings> | null | undefined
): UiSettings {
  const defaults = cloneDefaultUiSettings();
  if (!raw || typeof raw !== 'object') return defaults;

  return {
    appName:
      typeof raw.appName === 'string' && raw.appName.trim().length > 0
        ? raw.appName.trim()
        : defaults.appName,
    appSubtitle:
      typeof raw.appSubtitle === 'string'
        ? raw.appSubtitle.trim()
        : defaults.appSubtitle,
    groupNames: sanitizeGroupNamesMap(raw.groupNames),
    showGroupSummary:
      typeof raw.showGroupSummary === 'boolean'
        ? raw.showGroupSummary
        : defaults.showGroupSummary,
    showPercentage:
      typeof raw.showPercentage === 'boolean'
        ? raw.showPercentage
        : defaults.showPercentage,
    allowGroupOfficerViewOtherGroups:
      typeof raw.allowGroupOfficerViewOtherGroups === 'boolean'
        ? raw.allowGroupOfficerViewOtherGroups
        : defaults.allowGroupOfficerViewOtherGroups,
    showLearningPrevHonors:
      typeof raw.showLearningPrevHonors === 'boolean'
        ? raw.showLearningPrevHonors
        : defaults.showLearningPrevHonors,
    showPhysicalPrevHonors:
      typeof raw.showPhysicalPrevHonors === 'boolean'
        ? raw.showPhysicalPrevHonors
        : defaults.showPhysicalPrevHonors,
    cohortName:
      typeof raw.cohortName === 'string' && raw.cohortName.trim().length > 0
        ? raw.cohortName.trim()
        : defaults.cohortName,
    gameshowUrl:
      typeof raw.gameshowUrl === 'string' ? raw.gameshowUrl.trim() : '',
  };
}

// ============================================================================
// Chuyển đổi dữ liệu giữa Supabase Rows (snake_case) và App Types (camelCase)
// ============================================================================

function mapRowToMember(row: MemberRow): Member {
  return {
    id: row.id,
    stt: Number(row.stt),
    fullName: row.full_name,
    group:
      normalizeGroupId(row.group_code ?? row.group_id ?? row.group) ?? 'G1',
    role: row.role as MemberRole,
    status: (row.status as MemberStatus) || 'active',
    joinedDate: String(row.joined_date).slice(0, 10),
    inactiveDate: row.inactive_date
      ? String(row.inactive_date).slice(0, 10)
      : undefined,
    finalGoal: normalizeFinalGoal(row.final_goal),
    isActive:
      typeof row.is_active === 'boolean'
        ? row.is_active
        : row.status !== 'inactive',
    avatarUrl: typeof row.avatar_url === 'string' ? row.avatar_url.trim() : '',
  };
}

function mapMemberToRow(member: Member): MemberRow {
  return {
    id: member.id,
    stt: member.stt,
    full_name: member.fullName,
    group_code: member.group,
    role: member.role,
    status: member.status,
    joined_date: member.joinedDate,
    inactive_date:
      member.status === 'inactive' && member.inactiveDate
        ? member.inactiveDate
        : null,
    final_goal: normalizeFinalGoal(member.finalGoal),
    is_active:
      typeof member.isActive === 'boolean'
        ? member.isActive
        : member.status === 'active',
    avatar_url: (member.avatarUrl ?? '').trim(),
  };
}

function mapRowToPtWeek(row: PtWeekRow): PtWeek {
  return {
    id: String(row.id),
    weekNumber: Number(row.week_number),
    title: row.title,
    startDate: String(row.start_date).slice(0, 10),
    endDate: String(row.end_date).slice(0, 10),
    createdAt: row.created_at,
  };
}

function mapPtWeekToRow(week: PtWeek): PtWeekRow {
  return {
    id: week.id,
    week_number: week.weekNumber,
    title: week.title,
    start_date: week.startDate,
    end_date: week.endDate,
  };
}

function mapRowToPtRecord(row: PtWeeklyRecordRow): PtWeeklyRecord {
  const dailyLogs = normalizePtDailyLogs(row.daily_logs);
  const breakdown = computePtKmBreakdown(dailyLogs);
  const nominationStatus = normalizePtNominationStatus(
    row.nomination_status,
    Boolean(row.is_nominated)
  );
  return {
    id: String(row.id),
    weekId: String(row.week_id),
    memberId: String(row.member_id),
    dailyLogs,
    totalKm: breakdown.totalKm,
    status: normalizePtStatus(row.status),
    note: row.note ?? '',
    isNominated: nominationStatus !== 'none',
    nominationStatus,
    updatedAt: row.updated_at || new Date().toISOString(),
  };
}

function mapPtRecordToRow(
  record: PtWeeklyRecord,
  actorRole?: AuthLevel
): PtWeeklyRecordRow {
  const dailyLogs = normalizePtDailyLogs(record.dailyLogs);
  const breakdown = computePtKmBreakdown(dailyLogs);
  const nominationStatus = normalizePtNominationStatus(
    record.nominationStatus,
    record.isNominated
  );
  return {
    id: record.id,
    week_id: record.weekId,
    member_id: record.memberId,
    daily_logs: dailyLogs,
    total_km: breakdown.totalKm,
    status: normalizePtStatus(record.status),
    note: record.note ?? '',
    is_nominated: nominationStatus !== 'none',
    nomination_status: nominationStatus,
    updated_by_role: actorRole ?? null,
    updated_at: record.updatedAt || new Date().toISOString(),
  };
}

function mapRowToWeek(row: WeekRow): WeekConfig {
  const dates = Array.isArray(row.study_dates)
    ? row.study_dates.map((d) => String(d).slice(0, 10)).sort()
    : [];
  return {
    weekNumber: Number(row.week_number),
    label: row.label,
    topic: row.topic ?? '',
    startDate: String(row.start_date).slice(0, 10),
    endDate: String(row.end_date).slice(0, 10),
    studyDates: dates,
  };
}

function mapWeekToRow(week: WeekConfig): WeekRow {
  return {
    week_number: week.weekNumber,
    label: week.label,
    topic: week.topic,
    start_date: week.startDate,
    end_date: week.endDate,
    study_dates: [...new Set(week.studyDates)].sort(),
  };
}

function mapRowToLog(row: DailyLogRow): DailyLog {
  const dateStr = String(row.log_date).slice(0, 10);
  return {
    id: row.id || `log-${dateStr}-${row.member_id}`,
    date: dateStr,
    weekNumber: Number(row.week_number),
    memberId: row.member_id,
    attendance: (row.attendance as AttendanceStatus) || 'Chưa chấm',
    homework: (row.homework as HomeworkStatus) || 'Chưa chấm',
    camera: (row.camera as CameraStatus) || 'Chưa chấm',
    morningNote: row.morning_note ?? '',
    homeworkFeedback: row.homework_feedback ?? '',
    generalNote: row.general_note ?? '',
  };
}

function mapLogToRow(log: DailyLog): DailyLogRow {
  return {
    id: log.id || `log-${log.date}-${log.memberId}`,
    log_date: log.date,
    week_number: log.weekNumber,
    member_id: log.memberId,
    attendance: log.attendance,
    homework: log.homework,
    camera: log.camera,
    morning_note: log.morningNote ?? '',
    homework_feedback: log.homeworkFeedback ?? '',
    general_note: log.generalNote ?? '',
  };
}

function mapRowToUiSettings(
  row: Partial<AppSettingsRow> | null,
  preservedGameshowUrl = ''
): UiSettings {
  if (!row) return cloneDefaultUiSettings();
  return sanitizeUiSettings({
    appName: row.app_name,
    appSubtitle: row.app_subtitle,
    groupNames: row.group_names,
    showGroupSummary: row.show_group_summary,
    showPercentage: row.show_percentage,
    allowGroupOfficerViewOtherGroups: row.allow_group_officer_view_other_groups,
    showLearningPrevHonors:
      typeof row.show_learning_prev_honors === 'boolean'
        ? row.show_learning_prev_honors
        : DEFAULT_UI_SETTINGS.showLearningPrevHonors,
    showPhysicalPrevHonors:
      typeof row.show_physical_prev_honors === 'boolean'
        ? row.show_physical_prev_honors
        : DEFAULT_UI_SETTINGS.showPhysicalPrevHonors,
    cohortName: row.cohort_name ?? DEFAULT_UI_SETTINGS.cohortName,
    gameshowUrl: row.gameshow_url ?? preservedGameshowUrl,
  });
}

function mapUiSettingsToRow(settings: UiSettings): Omit<AppSettingsRow, 'cohort_name' | 'gameshow_url'> {
  const clean = sanitizeUiSettings(settings);
  return {
    id: 'default',
    app_name: clean.appName,
    app_subtitle: clean.appSubtitle,
    group_names: clean.groupNames,
    show_group_summary: clean.showGroupSummary,
    show_percentage: clean.showPercentage,
    allow_group_officer_view_other_groups:
      clean.allowGroupOfficerViewOtherGroups,
    show_learning_prev_honors: clean.showLearningPrevHonors,
    show_physical_prev_honors: clean.showPhysicalPrevHonors,
  };
}

function mapRowToAccount(row: AccountRow): UserAccount {
  const normalizedUsername = String(row.username ?? '')
    .trim()
    .toLowerCase();
  const seedMatch = SEED_ACCOUNTS.find(
    (s) =>
      s.username.toLowerCase() === normalizedUsername ||
      (row.id !== undefined && row.id !== null && s.id === String(row.id))
  );

  const normalizedRole = normalizeAccountRole(
    row.role ?? seedMatch?.role,
    normalizedUsername
  );

  const rawGroup =
    row.group_id ??
    row.groupId ??
    row.assigned_group ??
    row.assignedGroup ??
    seedMatch?.group_id ??
    seedMatch?.assignedGroup ??
    null;

  const isGroupRole =
    normalizedRole === 'group' || normalizedRole === 'group_officer';

  const normalizedGroup = isGroupRole
    ? normalizeGroupId(rawGroup, normalizedUsername)
    : null;

  const numericGroupId = isGroupRole
    ? normalizeNumericGroupId(rawGroup, normalizedUsername)
    : null;

  return {
    id:
      row.id !== undefined &&
      row.id !== null &&
      String(row.id).trim().length > 0
        ? String(row.id)
        : seedMatch?.id || `acc-${normalizedUsername}`,
    username: row.username?.trim() || seedMatch?.username || normalizedUsername,
    password: String(row.password ?? ''),
    displayName:
      row.name?.trim() ||
      row.display_name?.trim() ||
      row.displayName?.trim() ||
      seedMatch?.displayName ||
      row.username ||
      normalizedUsername,
    role: normalizedRole,
    group_id: numericGroupId,
    groupId: numericGroupId,
    assignedGroup: normalizedGroup,
  };
}

function isValidBackupObject(raw: unknown): raw is ClassBackupSnapshot {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Partial<ClassBackupSnapshot>;
  if (obj.format !== 'nhan-sinh-class-backup' || obj.version !== 1) return false;
  if (!obj.data || typeof obj.data !== 'object') return false;
  const d = obj.data;
  return (
    Array.isArray(d.members) &&
    Array.isArray(d.weeks) &&
    Array.isArray(d.dailyLogs) &&
    Array.isArray(d.ptWeeks) &&
    Array.isArray(d.ptRecords)
  );
}

export interface ScopedDailyLogPatch {
  log: DailyLog;
  scope: DailyLogWriteScope;
  seq: number;
}

export function combineLogScopes(
  a: DailyLogWriteScope,
  b: DailyLogWriteScope
): DailyLogWriteScope {
  if (a === 'full' || b === 'full' || a !== b) return 'full';
  return a;
}

export function applyLogScopeMerge(
  base: DailyLog | undefined,
  incoming: DailyLog,
  scope: DailyLogWriteScope
): DailyLog {
  const id =
    incoming.id || base?.id || `log-${incoming.date}-${incoming.memberId}`;
  const includeMorning = scope === 'morning' || scope === 'full';
  const includeEvening = scope === 'evening' || scope === 'full';

  return {
    id,
    date: incoming.date,
    weekNumber: incoming.weekNumber,
    memberId: incoming.memberId,
    attendance: includeMorning
      ? incoming.attendance
      : (base?.attendance ?? 'Chưa chấm'),
    camera: includeMorning ? incoming.camera : (base?.camera ?? 'Chưa chấm'),
    morningNote: includeMorning
      ? (incoming.morningNote ?? '')
      : (base?.morningNote ?? ''),
    homework: includeEvening
      ? incoming.homework
      : (base?.homework ?? 'Chưa chấm'),
    homeworkFeedback: includeEvening
      ? (incoming.homeworkFeedback ?? '')
      : (base?.homeworkFeedback ?? ''),
    generalNote: includeEvening
      ? (incoming.generalNote ?? '')
      : (base?.generalNote ?? ''),
  };
}

function areDailyLogsEqual(a: DailyLog, b: DailyLog): boolean {
  return (
    a.date === b.date &&
    a.weekNumber === b.weekNumber &&
    a.memberId === b.memberId &&
    a.attendance === b.attendance &&
    a.camera === b.camera &&
    (a.morningNote ?? '') === (b.morningNote ?? '') &&
    a.homework === b.homework &&
    (a.homeworkFeedback ?? '') === (b.homeworkFeedback ?? '') &&
    (a.generalNote ?? '') === (b.generalNote ?? '')
  );
}

export function mergePtRecordPatches(
  existing: PtRecordPatch,
  next: PtRecordPatch
): PtRecordPatch {
  const mergedDays =
    existing.patchDays || next.patchDays
      ? {
          ...(existing.patchDays ?? {}),
          ...(next.patchDays ?? {}),
        }
      : undefined;

  return {
    weekId: next.weekId,
    memberId: next.memberId,
    recordId: next.recordId ?? existing.recordId,
    ...(mergedDays ? { patchDays: mergedDays } : {}),
    ...(next.status !== undefined
      ? { status: next.status }
      : existing.status !== undefined
        ? { status: existing.status }
        : {}),
    ...(next.note !== undefined
      ? { note: next.note }
      : existing.note !== undefined
        ? { note: existing.note }
        : {}),
    ...(next.nominationStatus !== undefined
      ? { nominationStatus: next.nominationStatus }
      : existing.nominationStatus !== undefined
        ? { nominationStatus: existing.nominationStatus }
        : {}),
  };
}

export function applyPtRecordPatch(
  base: PtWeeklyRecord | undefined,
  patch: PtRecordPatch,
  fallbackId?: string
): PtWeeklyRecord {
  const baseLogs = normalizePtDailyLogs(base?.dailyLogs);
  const dailyLogs = patch.patchDays
    ? normalizePtDailyLogs({ ...baseLogs, ...patch.patchDays })
    : baseLogs;
  const bd = computePtKmBreakdown(dailyLogs);
  const nominationStatus =
    patch.nominationStatus !== undefined
      ? normalizePtNominationStatus(
          patch.nominationStatus,
          patch.nominationStatus !== 'none'
        )
      : normalizePtNominationStatus(
          base?.nominationStatus,
          base?.isNominated
        );

  return {
    id: base?.id || patch.recordId || fallbackId || generateUuid(),
    weekId: patch.weekId,
    memberId: patch.memberId,
    dailyLogs,
    totalKm: bd.totalKm,
    status:
      patch.status !== undefined
        ? normalizePtStatus(patch.status)
        : normalizePtStatus(base?.status),
    note: patch.note !== undefined ? patch.note : (base?.note ?? ''),
    isNominated: nominationStatus !== 'none',
    nominationStatus,
    updatedAt: new Date().toISOString(),
  };
}

function arePtRecordsEqual(a: PtWeeklyRecord, b: PtWeeklyRecord): boolean {
  if (
    a.weekId !== b.weekId ||
    a.memberId !== b.memberId ||
    a.totalKm !== b.totalKm ||
    a.status !== b.status ||
    (a.note ?? '') !== (b.note ?? '') ||
    a.isNominated !== b.isNominated ||
    a.nominationStatus !== b.nominationStatus
  ) {
    return false;
  }
  const dayKeys = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7'] as const;
  for (const k of dayKeys) {
    if (
      a.dailyLogs[k].km !== b.dailyLogs[k].km ||
      a.dailyLogs[k].sport !== b.dailyLogs[k].sport
    ) {
      return false;
    }
  }
  return true;
}

function areLearningHonorsEqual(
  a: LearningHonorRecord,
  b: LearningHonorRecord
): boolean {
  return (
    a.weekNumber === b.weekNumber &&
    a.memberId === b.memberId &&
    a.isNominated === b.isNominated &&
    a.nominationStatus === b.nominationStatus &&
    (a.reason ?? '') === (b.reason ?? '')
  );
}

/**
 * Triển khai Hybrid DataService (Bảo mật Phương án A + Đồng bộ đa người dùng):
 * - Sử dụng Bcrypt + Session Token SHA-256 trên Supabase (không lưu mật khẩu gốc ở localStorage).
 * - Gộp nguyên tử theo ca/trường (`scope` cho `daily_logs`, `patch_mode = 'partial'` cho `pt_weekly_records`)
 *   và bảo vệ các bản ghi `inFlight` xuyên suốt vòng đời request để 3–4 cán sự cùng nhập không ghi đè nhau.
 * - Khi chưa cấu hình biến môi trường: tự động fallback về localStorage để chạy thử an toàn.
 */
export class HybridLearningDataService implements ILearningDataService {
  private logsCache: DailyLog[] | null = null;
  private logsIndexByKey: Map<string, number> | null = null;
  private logsStorageTimer: number | null = null;
  private pendingLogPatches = new Map<string, ScopedDailyLogPatch>();
  private inFlightLogPatches = new Map<string, ScopedDailyLogPatch>();
  private logNetworkFlushTimer: number | null = null;
  private recentLocalLogTs = new Map<string, number>();
  private recentLocalPtTs = new Map<string, number>();
  private mutationSeq = 0;
  private remoteErrorListeners = new Set<(message: string) => void>();
  private inFlightMemberSaves = new Map<
    string,
    { seq: number; member: Member }
  >();
  private inFlightMemberDeletes = new Map<string, number>();
  private inFlightPtStarterRecords = new Map<
    string,
    { seq: number; record: PtWeeklyRecord }
  >();
  private inFlightPtPatches = new Map<
    string,
    { seq: number; patch: PtRecordPatch }
  >();
  private inFlightHonorSaves = new Map<
    string,
    { seq: number; honor: LearningHonorRecord }
  >();
  private inFlightGroupNoteSaves = new Map<
    string,
    { seq: number; content: string }
  >();
  private inFlightWeekSaves = new Map<
    number,
    { seq: number; week: WeekConfig }
  >();

  private emitRemoteError(message: string): void {
    for (const listener of this.remoteErrorListeners) {
      listener(message);
    }
  }

  private requireSessionToken(): string {
    const token = this.getAuthSession()?.sessionToken?.trim() ?? '';
    return token;
  }

  constructor() {
    if (typeof window !== 'undefined') {
      const flushNow = () => {
        if (this.logsStorageTimer !== null && this.logsCache) {
          window.clearTimeout(this.logsStorageTimer);
          this.logsStorageTimer = null;
          writeStorageValue(STORAGE_KEYS.LOGS, this.logsCache);
        }
        if (supabase && this.pendingLogPatches.size > 0) {
          if (this.logNetworkFlushTimer !== null) {
            window.clearTimeout(this.logNetworkFlushTimer);
            this.logNetworkFlushTimer = null;
          }
          const token = this.requireSessionToken();
          const batch = Array.from(this.pendingLogPatches.values());
          this.pendingLogPatches.clear();
          if (token) {
            void supabase.rpc('sec_upsert_daily_logs', {
              p_token: token,
              p_logs: batch.map((item) => ({
                ...mapLogToRow(item.log),
                scope: item.scope,
              })),
            });
          }
        }
      };
      window.addEventListener('pagehide', flushNow);
      window.addEventListener('beforeunload', flushNow);
    }
  }

  private setLogsCache(logs: DailyLog[]): void {
    this.logsCache = logs;
    const idxMap = new Map<string, number>();
    for (let i = 0; i < logs.length; i++) {
      const item = logs[i];
      idxMap.set(`${item.date}::${item.memberId}`, i);
    }
    this.logsIndexByKey = idxMap;
  }

  private ensureLogsCache(): {
    logs: DailyLog[];
    indexMap: Map<string, number>;
  } {
    if (!this.logsCache || !this.logsIndexByKey) {
      const loaded = readStorageArray<DailyLog>(
        STORAGE_KEYS.LOGS,
        cloneSeedLogs
      );
      this.setLogsCache(loaded);
    }
    return {
      logs: this.logsCache!,
      indexMap: this.logsIndexByKey!,
    };
  }

  private applyScopedPatchesToLog(
    key: string,
    baseLog: DailyLog
  ): DailyLog {
    let result = baseLog;
    const inFlight = this.inFlightLogPatches.get(key);
    if (inFlight) {
      result = applyLogScopeMerge(result, inFlight.log, inFlight.scope);
    }
    const pending = this.pendingLogPatches.get(key);
    if (pending) {
      result = applyLogScopeMerge(result, pending.log, pending.scope);
    }
    return result;
  }

  private overlayPendingLogs(remoteLogs: DailyLog[]): DailyLog[] {
    if (
      this.inFlightLogPatches.size === 0 &&
      this.pendingLogPatches.size === 0
    ) {
      return remoteLogs;
    }
    const merged = [...remoteLogs];
    const indexByKey = new Map<string, number>();
    for (let i = 0; i < merged.length; i++) {
      indexByKey.set(`${merged[i].date}::${merged[i].memberId}`, i);
    }

    const applyMap = (map: Map<string, ScopedDailyLogPatch>) => {
      for (const [key, entry] of map.entries()) {
        const idx = indexByKey.get(key);
        if (idx !== undefined) {
          merged[idx] = applyLogScopeMerge(merged[idx], entry.log, entry.scope);
        } else {
          indexByKey.set(key, merged.length);
          merged.push(applyLogScopeMerge(undefined, entry.log, entry.scope));
        }
      }
    };

    applyMap(this.inFlightLogPatches);
    applyMap(this.pendingLogPatches);
    return merged;
  }

  private schedulePersistLogs(logs: DailyLog[]): void {
    if (typeof window === 'undefined') return;
    if (this.logsStorageTimer !== null) {
      window.clearTimeout(this.logsStorageTimer);
    }
    this.logsStorageTimer = window.setTimeout(() => {
      this.logsStorageTimer = null;
      writeStorageValue(STORAGE_KEYS.LOGS, this.logsCache ?? logs);
    }, 160);
  }

  private scheduleFlushPendingLogsToRemote(): void {
    if (!supabase || typeof window === 'undefined') return;
    if (this.logNetworkFlushTimer !== null) {
      window.clearTimeout(this.logNetworkFlushTimer);
    }
    this.logNetworkFlushTimer = window.setTimeout(() => {
      this.logNetworkFlushTimer = null;
      if (!supabase || this.pendingLogPatches.size === 0) return;

      const entries = Array.from(this.pendingLogPatches.entries());
      this.pendingLogPatches.clear();
      const now = Date.now();
      for (const [key, entry] of entries) {
        this.recentLocalLogTs.set(key, now);
        const existingInFlight = this.inFlightLogPatches.get(key);
        if (existingInFlight) {
          this.inFlightLogPatches.set(key, {
            log: applyLogScopeMerge(
              existingInFlight.log,
              entry.log,
              entry.scope
            ),
            scope: combineLogScopes(existingInFlight.scope, entry.scope),
            seq: entry.seq,
          });
        } else {
          this.inFlightLogPatches.set(key, entry);
        }
      }

      const token = this.requireSessionToken();
      if (!token) {
        for (const [key, entry] of entries) {
          if (this.inFlightLogPatches.get(key)?.seq === entry.seq) {
            this.inFlightLogPatches.delete(key);
          }
        }
        this.emitRemoteError(
          'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại để lưu nhật ký điểm danh.'
        );
        return;
      }

      const clearBatchInFlight = () => {
        for (const [key, entry] of entries) {
          const cur = this.inFlightLogPatches.get(key);
          if (cur && cur.seq <= entry.seq) {
            this.inFlightLogPatches.delete(key);
          }
        }
      };

      void supabase
        .rpc('sec_upsert_daily_logs', {
          p_token: token,
          p_logs: entries.map(([, entry]) => ({
            ...mapLogToRow(entry.log),
            scope: entry.scope,
          })),
        })
        .then(
          ({ error }) => {
            clearBatchInFlight();
            if (error) {
              console.warn(
                '[Supabase] Lỗi lưu nhật ký điểm danh:',
                error.message
              );
              this.emitRemoteError(
                `Không thể lưu nhật ký điểm danh lên máy chủ: ${error.message}`
              );
            }
          },
          (err: unknown) => {
            clearBatchInFlight();
            const message =
              err instanceof Error ? err.message : 'Lỗi kết nối máy chủ.';
            console.warn('[Supabase] Lỗi lưu nhật ký điểm danh:', message);
            this.emitRemoteError(
              `Không thể lưu nhật ký điểm danh lên máy chủ: ${message}`
            );
          }
        );
    }, 220);
  }

  isRemoteEnabled(): boolean {
    return isSupabaseConfigured && supabase !== null;
  }

  loadAll(): LearningDataset {
    return {
      members: this.getMembers(),
      weeks: this.getWeeks(),
      logs: this.getLogs(),
      accounts: this.getAccounts(),
      uiSettings: this.getUiSettings(),
      groupNotes: this.getGroupNotes(),
      ptWeeks: this.getPtWeeks(),
      ptRecords: this.getPtRecords(),
      learningHonors: this.getLearningHonors(),
    };
  }

  async syncFromRemote(): Promise<LearningDataset | null> {
    if (!supabase) return null;

    try {
      const activeSession = this.getAuthSession();
      const sessionToken = activeSession?.sessionToken?.trim() ?? '';
      const sessionRole = activeSession
        ? normalizeAccountRole(activeSession.role, activeSession.username)
        : 'guest';
      const canReadGameshowUrl =
        Boolean(sessionToken) &&
        (sessionRole === 'admin' || sessionRole === 'banthechat');
      const isAdminSession = Boolean(sessionToken) && sessionRole === 'admin';

      const [
        membersRes,
        weeksRes,
        logsRes,
        settingsRes,
        notesRes,
        ptWeeksRes,
        ptRecordsRes,
        learningHonorsRes,
      ] = await Promise.all([
        supabase
          .from('members')
          .select('*')
          .order('stt', { ascending: true }),
        supabase
          .from('weeks')
          .select('*')
          .order('week_number', { ascending: true }),
        supabase.from('daily_logs').select('*'),
        supabase
          .from('app_settings')
          .select(
            'id, app_name, app_subtitle, group_names, show_group_summary, show_percentage, allow_group_officer_view_other_groups, show_learning_prev_honors, show_physical_prev_honors, cohort_name'
          )
          .eq('id', 'default')
          .maybeSingle(),
        supabase.from('group_notes').select('*'),
        supabase
          .from('pt_weeks')
          .select('*')
          .order('week_number', { ascending: true }),
        supabase.from('pt_weekly_records').select('*'),
        supabase.from('learning_honors').select('*'),
      ]);

      // Fallback nếu cột cohort_name chưa được migrate trên bảng app_settings
      let resolvedSettingsRow: Partial<AppSettingsRow> | null =
        !settingsRes.error && settingsRes.data
          ? (settingsRes.data as Partial<AppSettingsRow>)
          : null;

      if (settingsRes.error) {
        const legacySettingsRes = await supabase
          .from('app_settings')
          .select(
            'id, app_name, app_subtitle, group_names, show_group_summary, show_percentage, allow_group_officer_view_other_groups'
          )
          .eq('id', 'default')
          .maybeSingle();
        if (!legacySettingsRes.error && legacySettingsRes.data) {
          resolvedSettingsRow = legacySettingsRes.data as Partial<AppSettingsRow>;
        }
      }

      if (resolvedSettingsRow && !resolvedSettingsRow.cohort_name) {
        try {
          const { data: cohortData } = await supabase.rpc(
            'get_public_cohort_name'
          );
          if (typeof cohortData === 'string' && cohortData.trim()) {
            resolvedSettingsRow = {
              ...resolvedSettingsRow,
              cohort_name: cohortData.trim(),
            };
          }
        } catch {
          // ignore if RPC not created yet
        }
      }

      let resolvedGameshowUrl = '';
      if (canReadGameshowUrl) {
        try {
          const { data: urlData, error: urlErr } = await supabase.rpc(
            'sec_get_pt_gameshow_url',
            { p_token: sessionToken }
          );
          if (!urlErr && typeof urlData === 'string') {
            resolvedGameshowUrl = urlData.trim();
          }
        } catch {
          // ignore
        }
      }

      // Tuyệt đối không tải bảng app_accounts về máy khách hoặc cán sự thường.
      // Chỉ duy nhất phiên Admin hợp lệ mới được nhận danh sách tài khoản (không bao giờ có cột password).
      let accounts: UserAccount[] = [];
      if (isAdminSession) {
        try {
          const { data: adminAccList, error: adminAccErr } = await supabase.rpc(
            'sec_admin_list_accounts',
            { p_token: sessionToken }
          );
          if (!adminAccErr && Array.isArray(adminAccList)) {
            accounts = (adminAccList as AccountRow[]).map((row) => ({
              ...mapRowToAccount(row),
              password: '',
            }));
            writeStorageValue(STORAGE_KEYS.ACCOUNTS, accounts);
          }
        } catch {
          // ignore
        }
      } else {
        try {
          window.localStorage.removeItem(STORAGE_KEYS.ACCOUNTS);
        } catch {
          // ignore
        }
      }

      if (membersRes.error || weeksRes.error || logsRes.error) {
        console.warn(
          '[Supabase] Không thể tải một số bảng dữ liệu từ Supabase, đang giữ dữ liệu cache hiện tại:',
          membersRes.error || weeksRes.error || logsRes.error
        );
        return {
          ...this.loadAll(),
          accounts,
        };
      }

      let rawMembers = ((membersRes.data ?? []) as MemberRow[]).map(
        mapRowToMember
      );
      if (this.inFlightMemberDeletes.size > 0) {
        rawMembers = rawMembers.filter(
          (m) => !this.inFlightMemberDeletes.has(m.id)
        );
      }
      if (this.inFlightMemberSaves.size > 0) {
        const memberIdx = new Map<string, number>();
        for (let i = 0; i < rawMembers.length; i++) {
          memberIdx.set(rawMembers[i].id, i);
        }
        for (const [id, entry] of this.inFlightMemberSaves.entries()) {
          const idx = memberIdx.get(id);
          if (idx !== undefined) {
            rawMembers[idx] = entry.member;
          } else {
            memberIdx.set(id, rawMembers.length);
            rawMembers.push(entry.member);
          }
        }
      }
      const members = normalizeMemberOrder(rawMembers);

      let rawWeeks = ((weeksRes.data ?? []) as WeekRow[]).map(mapRowToWeek);
      if (this.inFlightWeekSaves.size > 0) {
        const weekIdx = new Map<number, number>();
        for (let i = 0; i < rawWeeks.length; i++) {
          weekIdx.set(rawWeeks[i].weekNumber, i);
        }
        for (const [wn, entry] of this.inFlightWeekSaves.entries()) {
          const idx = weekIdx.get(wn);
          if (idx !== undefined) {
            rawWeeks[idx] = entry.week;
          } else {
            weekIdx.set(wn, rawWeeks.length);
            rawWeeks.push(entry.week);
          }
        }
      }
      const weeks = normalizeWeekOrder(rawWeeks);

      let rawLogs = ((logsRes.data ?? []) as DailyLogRow[]).map(mapRowToLog);
      if (this.inFlightMemberDeletes.size > 0) {
        rawLogs = rawLogs.filter(
          (l) => !this.inFlightMemberDeletes.has(l.memberId)
        );
      }
      const logs = this.overlayPendingLogs(rawLogs);
      this.setLogsCache(logs);

      const uiSettings = resolvedSettingsRow
        ? mapRowToUiSettings(resolvedSettingsRow, resolvedGameshowUrl)
        : this.getUiSettings();

      const groupNotes: GroupPresentationNoteMap = {};
      if (!notesRes.error && Array.isArray(notesRes.data)) {
        for (const row of notesRes.data as GroupNoteRow[]) {
          const key = getGroupPresentationNoteKey(
            Number(row.week_number),
            row.group_code as GroupId
          );
          groupNotes[key] = row.content ?? '';
        }
      }
      if (this.inFlightGroupNoteSaves.size > 0) {
        for (const [key, entry] of this.inFlightGroupNoteSaves.entries()) {
          groupNotes[key] = entry.content;
        }
      }

      const ptWeeks =
        !ptWeeksRes.error && Array.isArray(ptWeeksRes.data)
          ? normalizePtWeekOrder(
              (ptWeeksRes.data as PtWeekRow[]).map(mapRowToPtWeek)
            )
          : this.getPtWeeks();

      let ptRecords =
        !ptRecordsRes.error && Array.isArray(ptRecordsRes.data)
          ? (ptRecordsRes.data as PtWeeklyRecordRow[]).map(mapRowToPtRecord)
          : this.getPtRecords();
      if (this.inFlightMemberDeletes.size > 0) {
        ptRecords = ptRecords.filter(
          (r) => !this.inFlightMemberDeletes.has(r.memberId)
        );
      }
      if (this.inFlightPtStarterRecords.size > 0) {
        const existingKeys = new Set(
          ptRecords.map((r) => `${r.weekId}::${r.memberId}`)
        );
        for (const [key, entry] of this.inFlightPtStarterRecords.entries()) {
          if (
            !existingKeys.has(key) &&
            !this.inFlightMemberDeletes.has(entry.record.memberId)
          ) {
            ptRecords = [...ptRecords, entry.record];
          }
        }
      }
      if (this.inFlightPtPatches.size > 0) {
        const ptIdxMap = new Map<string, number>();
        for (let i = 0; i < ptRecords.length; i++) {
          ptIdxMap.set(`${ptRecords[i].weekId}::${ptRecords[i].memberId}`, i);
        }
        for (const [key, entry] of this.inFlightPtPatches.entries()) {
          if (this.inFlightMemberDeletes.has(entry.patch.memberId)) continue;
          const idx = ptIdxMap.get(key);
          if (idx !== undefined) {
            ptRecords[idx] = applyPtRecordPatch(ptRecords[idx], entry.patch);
          } else {
            ptIdxMap.set(key, ptRecords.length);
            ptRecords = [
              ...ptRecords,
              applyPtRecordPatch(undefined, entry.patch),
            ];
          }
        }
      }

      let learningHonors =
        !learningHonorsRes.error && Array.isArray(learningHonorsRes.data)
          ? (learningHonorsRes.data as LearningHonorRow[]).map(
              mapRowToLearningHonor
            )
          : this.getLearningHonors();
      if (this.inFlightMemberDeletes.size > 0) {
        learningHonors = learningHonors.filter(
          (h) => !this.inFlightMemberDeletes.has(h.memberId)
        );
      }
      if (this.inFlightHonorSaves.size > 0) {
        const honorIdxMap = new Map<string, number>();
        for (let i = 0; i < learningHonors.length; i++) {
          honorIdxMap.set(
            `${learningHonors[i].weekNumber}::${learningHonors[i].memberId}`,
            i
          );
        }
        for (const [key, entry] of this.inFlightHonorSaves.entries()) {
          if (this.inFlightMemberDeletes.has(entry.honor.memberId)) continue;
          const idx = honorIdxMap.get(key);
          if (idx !== undefined) {
            learningHonors[idx] = entry.honor;
          } else {
            honorIdxMap.set(key, learningHonors.length);
            learningHonors = [...learningHonors, entry.honor];
          }
        }
      }

      // Cập nhật cache localStorage theo đúng dữ liệu thật từ Supabase
      writeStorageValue(STORAGE_KEYS.MEMBERS, members);
      writeStorageValue(STORAGE_KEYS.WEEKS, weeks);
      writeStorageValue(STORAGE_KEYS.LOGS, logs);
      writeStorageValue(STORAGE_KEYS.UI_SETTINGS, uiSettings);
      writeStorageValue(STORAGE_KEYS.GROUP_NOTES, groupNotes);
      if (isAdminSession && accounts.length > 0) {
        writeStorageValue(STORAGE_KEYS.ACCOUNTS, accounts);
      }
      if (!ptWeeksRes.error) {
        writeStorageValue(STORAGE_KEYS.PT_WEEKS, ptWeeks);
      }
      if (!ptRecordsRes.error) {
        writeStorageValue(STORAGE_KEYS.PT_RECORDS, ptRecords);
      }
      if (!learningHonorsRes.error) {
        writeStorageValue(STORAGE_KEYS.LEARNING_HONORS, learningHonors);
      }

      return {
        members,
        weeks,
        logs,
        accounts,
        uiSettings,
        groupNotes,
        ptWeeks,
        ptRecords,
        learningHonors,
      };
    } catch (error) {
      console.warn(
        '[Supabase] Lỗi kết nối Supabase, tạm dùng dữ liệu localStorage:',
        error
      );
      return null;
    }
  }

  subscribeToRealtime(
    onUpdate: (dataset: LearningDataset) => void,
    onSessionVersionChange?: (payload: {
      username: string;
      sessionVersion: number | null;
      deleted: boolean;
    }) => void,
    onRemoteError?: (message: string) => void
  ): () => void {
    if (onRemoteError) {
      this.remoteErrorListeners.add(onRemoteError);
    }
    let debounceTimer: number | null = null;

    const triggerRefresh = () => {
      if (debounceTimer) {
        window.clearTimeout(debounceTimer);
      }
      debounceTimer = window.setTimeout(async () => {
        if (supabase) {
          const remote = await this.syncFromRemote();
          if (remote) {
            onUpdate(remote);
          }
        } else {
          onUpdate(this.loadAll());
        }
      }, 280);
    };

    const handleStorageEvent = (event: StorageEvent) => {
      if (event.key && event.key.startsWith('nslt_v4_')) {
        if (event.key === STORAGE_KEYS.LOGS) {
          this.logsCache = null;
          this.logsIndexByKey = null;
        }
        onUpdate(this.loadAll());
      }
    };

    window.addEventListener('storage', handleStorageEvent);

    if (!supabase) {
      return () => {
        if (onRemoteError) {
          this.remoteErrorListeners.delete(onRemoteError);
        }
        if (debounceTimer) window.clearTimeout(debounceTimer);
        window.removeEventListener('storage', handleStorageEvent);
      };
    }

    const client = supabase;
    const channel = client
      .channel('nhan-sinh-realtime-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'members' },
        triggerRefresh
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'weeks' },
        triggerRefresh
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'daily_logs' },
        (payload) => {
          if (
            (payload.eventType === 'INSERT' ||
              payload.eventType === 'UPDATE') &&
            payload.new &&
            typeof payload.new === 'object'
          ) {
            const row = payload.new as DailyLogRow;
            if (row.log_date && row.member_id) {
              const key = `${String(row.log_date).slice(0, 10)}::${row.member_id}`;
              if (this.inFlightMemberDeletes.has(row.member_id)) return;
              // Gộp trường đang chờ lưu/đang bay của máy này lên dữ liệu Realtime từ người khác
              const merged = this.applyScopedPatchesToLog(
                key,
                mapRowToLog(row)
              );
              const { logs, indexMap } = this.ensureLogsCache();
              const existingIdx = indexMap.get(key);
              if (
                existingIdx !== undefined &&
                areDailyLogsEqual(logs[existingIdx], merged)
              ) {
                return;
              }
              const nextLogs = [...logs];
              if (existingIdx !== undefined) {
                nextLogs[existingIdx] = merged;
              } else {
                indexMap.set(key, nextLogs.length);
                nextLogs.push(merged);
              }
              this.logsCache = nextLogs;
              this.schedulePersistLogs(nextLogs);
              onUpdate(this.loadAll());
              return;
            }
          }
          triggerRefresh();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'app_settings' },
        triggerRefresh
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'group_notes' },
        triggerRefresh
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'account_session_versions' },
        (payload) => {
          if (
            payload.eventType === 'DELETE' &&
            payload.old &&
            typeof payload.old === 'object'
          ) {
            const oldRow = payload.old as { username?: string };
            if (oldRow.username) {
              onSessionVersionChange?.({
                username: String(oldRow.username),
                sessionVersion: null,
                deleted: true,
              });
            }
          } else if (payload.new && typeof payload.new === 'object') {
            const row = payload.new as {
              username?: string;
              session_version?: number;
            };
            if (row.username) {
              onSessionVersionChange?.({
                username: String(row.username),
                sessionVersion:
                  typeof row.session_version === 'number'
                    ? row.session_version
                    : null,
                deleted: false,
              });
            }
          }
          triggerRefresh();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pt_weeks' },
        triggerRefresh
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pt_weekly_records' },
        (payload) => {
          if (
            (payload.eventType === 'INSERT' ||
              payload.eventType === 'UPDATE') &&
            payload.new &&
            typeof payload.new === 'object'
          ) {
            const row = payload.new as PtWeeklyRecordRow;
            if (row.week_id && row.member_id) {
              if (this.inFlightMemberDeletes.has(row.member_id)) return;
              const key = `${String(row.week_id)}::${String(row.member_id)}`;
              let incoming = mapRowToPtRecord(row);
              const inFlight = this.inFlightPtPatches.get(key);
              if (inFlight) {
                incoming = applyPtRecordPatch(incoming, inFlight.patch);
              }
              const current = this.getPtRecords();
              const existingIdx = current.findIndex(
                (r) =>
                  r.weekId === incoming.weekId &&
                  r.memberId === incoming.memberId
              );
              if (
                existingIdx >= 0 &&
                arePtRecordsEqual(current[existingIdx], incoming)
              ) {
                return;
              }
              const nextRecords = [...current];
              if (existingIdx >= 0) {
                nextRecords[existingIdx] = incoming;
              } else {
                nextRecords.push(incoming);
              }
              writeStorageValue(STORAGE_KEYS.PT_RECORDS, nextRecords);
              onUpdate(this.loadAll());
              return;
            }
          }
          triggerRefresh();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'learning_honors' },
        (payload) => {
          if (
            (payload.eventType === 'INSERT' ||
              payload.eventType === 'UPDATE') &&
            payload.new &&
            typeof payload.new === 'object'
          ) {
            const row = payload.new as LearningHonorRow;
            if (row.week_number && row.member_id) {
              if (this.inFlightMemberDeletes.has(row.member_id)) return;
              const key = `${Number(row.week_number)}::${String(row.member_id)}`;
              const inFlight = this.inFlightHonorSaves.get(key);
              const incoming = inFlight
                ? inFlight.honor
                : mapRowToLearningHonor(row);
              const current = this.getLearningHonors();
              const existingIdx = current.findIndex(
                (h) =>
                  h.weekNumber === incoming.weekNumber &&
                  h.memberId === incoming.memberId
              );
              if (
                existingIdx >= 0 &&
                areLearningHonorsEqual(current[existingIdx], incoming)
              ) {
                return;
              }
              const nextHonors = [...current];
              if (existingIdx >= 0) {
                nextHonors[existingIdx] = incoming;
              } else {
                nextHonors.push(incoming);
              }
              writeStorageValue(STORAGE_KEYS.LEARNING_HONORS, nextHonors);
              onUpdate(this.loadAll());
              return;
            }
          }
          triggerRefresh();
        }
      )
      .subscribe();

    const handleWindowFocus = () => {
      triggerRefresh();
    };

    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('online', handleWindowFocus);

    return () => {
      if (onRemoteError) {
        this.remoteErrorListeners.delete(onRemoteError);
      }
      if (debounceTimer) window.clearTimeout(debounceTimer);
      window.removeEventListener('storage', handleStorageEvent);
      window.removeEventListener('focus', handleWindowFocus);
      window.removeEventListener('online', handleWindowFocus);
      void client.removeChannel(channel);
    };
  }

  getMembers(): Member[] {
    const members = readStorageArray<Member>(
      STORAGE_KEYS.MEMBERS,
      cloneSeedMembers
    ).map((m) => ({
      ...m,
      group: normalizeGroupId(m.group) ?? 'G1',
      finalGoal: normalizeFinalGoal(m.finalGoal),
      isActive:
        typeof m.isActive === 'boolean' ? m.isActive : m.status !== 'inactive',
      avatarUrl: typeof m.avatarUrl === 'string' ? m.avatarUrl.trim() : '',
    }));
    return normalizeMemberOrder(members);
  }

  saveMember(member: Member): Member[] {
    const current = this.getMembers();
    const existing = current.find((m) => m.id === member.id);
    const normalizedMember: Member = {
      ...member,
      finalGoal: normalizeFinalGoal(member.finalGoal ?? existing?.finalGoal),
      isActive:
        typeof member.isActive === 'boolean'
          ? member.isActive
          : member.status === 'active',
      avatarUrl:
        member.avatarUrl !== undefined
          ? member.avatarUrl.trim()
          : (existing?.avatarUrl ?? ''),
    };

    let next: Member[];
    if (existing) {
      next = current.map((m) =>
        m.id === normalizedMember.id ? normalizedMember : m
      );
    } else {
      next = [...current, normalizedMember];
    }

    const sorted = normalizeMemberOrder(next);
    writeStorageValue(STORAGE_KEYS.MEMBERS, sorted);

    // Tự động thêm thành viên mới (hoặc vừa kích hoạt lại) vào tuần Thể Chất mới nhất,
    // tuyệt đối không thêm ngược về các tuần quá khứ
    let starterPtRecord: PtWeeklyRecord | null = null;
    const becameActive =
      normalizedMember.isActive !== false &&
      (!existing || existing.isActive === false);
    if (becameActive) {
      const ptWeeks = this.getPtWeeks();
      if (ptWeeks.length > 0) {
        const latestWeek = ptWeeks[ptWeeks.length - 1];
        const ptRecords = this.getPtRecords();
        const alreadyInLatest = ptRecords.some(
          (r) =>
            r.weekId === latestWeek.id && r.memberId === normalizedMember.id
        );
        if (!alreadyInLatest) {
          starterPtRecord = {
            id: generateUuid(),
            weekId: latestWeek.id,
            memberId: normalizedMember.id,
            dailyLogs: createEmptyPtDailyLogs(),
            totalKm: 0,
            status: 'Chưa chấm',
            note: '',
            isNominated: false,
            nominationStatus: 'none',
            updatedAt: new Date().toISOString(),
          };
          const nextPtRecords = [...ptRecords, starterPtRecord];
          writeStorageValue(STORAGE_KEYS.PT_RECORDS, nextPtRecords);
        }
      }
    }

    if (supabase) {
      const token = this.requireSessionToken();
      if (!token) {
        this.emitRemoteError(
          'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại để lưu thành viên.'
        );
        return sorted;
      }

      const seq = ++this.mutationSeq;
      this.inFlightMemberDeletes.delete(normalizedMember.id);
      this.inFlightMemberSaves.set(normalizedMember.id, {
        seq,
        member: normalizedMember,
      });

      const starterKey = starterPtRecord
        ? `${starterPtRecord.weekId}::${starterPtRecord.memberId}`
        : null;
      if (starterPtRecord && starterKey) {
        this.inFlightPtStarterRecords.set(starterKey, {
          seq,
          record: starterPtRecord,
        });
      }

      const memberPayload = starterPtRecord
        ? {
            ...mapMemberToRow(normalizedMember),
            initial_pt_record_id: starterPtRecord.id,
          }
        : mapMemberToRow(normalizedMember);

      const clearInFlight = () => {
        const saveEntry = this.inFlightMemberSaves.get(normalizedMember.id);
        if (saveEntry && saveEntry.seq === seq) {
          this.inFlightMemberSaves.delete(normalizedMember.id);
        }
        if (starterKey) {
          const ptEntry = this.inFlightPtStarterRecords.get(starterKey);
          if (ptEntry && ptEntry.seq === seq) {
            this.inFlightPtStarterRecords.delete(starterKey);
          }
        }
      };

      void supabase
        .rpc('sec_save_member', {
          p_token: token,
          p_member: memberPayload,
        })
        .then(
          ({ error }) => {
            clearInFlight();
            if (error) {
              console.warn('[Supabase] Lỗi lưu thành viên:', error.message);
              this.emitRemoteError(
                `Không thể lưu thành viên lên máy chủ: ${error.message}`
              );
            }
          },
          (err: unknown) => {
            clearInFlight();
            const message =
              err instanceof Error ? err.message : 'Lỗi kết nối máy chủ.';
            console.warn('[Supabase] Lỗi lưu thành viên:', message);
            this.emitRemoteError(
              `Không thể lưu thành viên lên máy chủ: ${message}`
            );
          }
        );
    }

    return sorted;
  }

  deleteMember(memberId: string): LearningDataset {
    const nextMembers = this.getMembers().filter((m) => m.id !== memberId);
    const nextLogs = this.getLogs().filter((l) => l.memberId !== memberId);
    const nextPtRecords = this.getPtRecords().filter(
      (r) => r.memberId !== memberId
    );
    const nextLearningHonors = this.getLearningHonors().filter(
      (r) => r.memberId !== memberId
    );
    const weeks = this.getWeeks();
    const ptWeeks = this.getPtWeeks();
    const accounts = this.getAccounts();
    const uiSettings = this.getUiSettings();
    const groupNotes = this.getGroupNotes();

    writeStorageValue(STORAGE_KEYS.MEMBERS, nextMembers);
    this.setLogsCache(nextLogs);
    for (const key of Array.from(this.pendingLogPatches.keys())) {
      if (key.endsWith(`::${memberId}`)) {
        this.pendingLogPatches.delete(key);
      }
    }
    for (const key of Array.from(this.inFlightLogPatches.keys())) {
      if (key.endsWith(`::${memberId}`)) {
        this.inFlightLogPatches.delete(key);
      }
    }
    for (const key of Array.from(this.inFlightPtPatches.keys())) {
      if (key.endsWith(`::${memberId}`)) {
        this.inFlightPtPatches.delete(key);
      }
    }
    for (const key of Array.from(this.inFlightHonorSaves.keys())) {
      if (key.endsWith(`::${memberId}`)) {
        this.inFlightHonorSaves.delete(key);
      }
    }
    writeStorageValue(STORAGE_KEYS.LOGS, nextLogs);
    writeStorageValue(STORAGE_KEYS.PT_RECORDS, nextPtRecords);
    writeStorageValue(STORAGE_KEYS.LEARNING_HONORS, nextLearningHonors);

    if (supabase) {
      const token = this.requireSessionToken();
      if (!token) {
        this.emitRemoteError(
          'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại để xóa thành viên.'
        );
      } else {
        const seq = ++this.mutationSeq;
        this.inFlightMemberSaves.delete(memberId);
        for (const key of Array.from(this.inFlightPtStarterRecords.keys())) {
          if (key.endsWith(`::${memberId}`)) {
            this.inFlightPtStarterRecords.delete(key);
          }
        }
        this.inFlightMemberDeletes.set(memberId, seq);
        const clearDelete = () => {
          if (this.inFlightMemberDeletes.get(memberId) === seq) {
            this.inFlightMemberDeletes.delete(memberId);
          }
        };
        void supabase
          .rpc('sec_delete_member', {
            p_token: token,
            p_member_id: memberId,
          })
          .then(
            ({ error }) => {
              clearDelete();
              if (error) {
                console.warn('[Supabase] Lỗi xóa thành viên:', error.message);
                this.emitRemoteError(
                  `Không thể xóa thành viên trên máy chủ: ${error.message}`
                );
              }
            },
            (err: unknown) => {
              clearDelete();
              const message =
                err instanceof Error ? err.message : 'Lỗi kết nối máy chủ.';
              console.warn('[Supabase] Lỗi xóa thành viên:', message);
              this.emitRemoteError(
                `Không thể xóa thành viên trên máy chủ: ${message}`
              );
            }
          );
      }
    }

    return {
      members: nextMembers,
      weeks,
      logs: nextLogs,
      accounts,
      uiSettings,
      groupNotes,
      ptWeeks,
      ptRecords: nextPtRecords,
      learningHonors: nextLearningHonors,
    };
  }

  getWeeks(): WeekConfig[] {
    const weeks = readStorageArray<WeekConfig>(
      STORAGE_KEYS.WEEKS,
      cloneSeedWeeks
    );
    return normalizeWeekOrder(weeks);
  }

  saveWeek(week: WeekConfig): WeekConfig[] {
    const current = this.getWeeks();
    const sortedDates = [...new Set(week.studyDates)].sort((a, b) =>
      a.localeCompare(b)
    );
    const normalized: WeekConfig = {
      ...week,
      studyDates: sortedDates,
    };
    const exists = current.some((w) => w.weekNumber === week.weekNumber);
    const next = exists
      ? current.map((w) =>
          w.weekNumber === week.weekNumber ? normalized : w
        )
      : [...current, normalized];

    const sorted = normalizeWeekOrder(next);
    writeStorageValue(STORAGE_KEYS.WEEKS, sorted);

    // Đồng bộ lại weekNumber cho các bản ghi daily_logs nằm trong studyDates của tuần vừa lưu
    if (sortedDates.length > 0) {
      const dateSet = new Set(sortedDates);
      const { logs } = this.ensureLogsCache();
      let logsChanged = false;
      const realignedLogs = logs.map((l) => {
        if (dateSet.has(l.date) && l.weekNumber !== normalized.weekNumber) {
          logsChanged = true;
          return { ...l, weekNumber: normalized.weekNumber };
        }
        return l;
      });
      if (logsChanged) {
        this.setLogsCache(realignedLogs);
        this.schedulePersistLogs(realignedLogs);
      }
      for (const [k, entry] of this.pendingLogPatches.entries()) {
        if (
          dateSet.has(entry.log.date) &&
          entry.log.weekNumber !== normalized.weekNumber
        ) {
          this.pendingLogPatches.set(k, {
            ...entry,
            log: { ...entry.log, weekNumber: normalized.weekNumber },
          });
        }
      }
    }

    if (supabase) {
      const token = this.requireSessionToken();
      if (!token) {
        this.emitRemoteError(
          'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại để lưu tuần học.'
        );
      } else {
        const seq = ++this.mutationSeq;
        this.inFlightWeekSaves.set(normalized.weekNumber, {
          seq,
          week: normalized,
        });
        const clearWeek = () => {
          const entry = this.inFlightWeekSaves.get(normalized.weekNumber);
          if (entry && entry.seq === seq) {
            this.inFlightWeekSaves.delete(normalized.weekNumber);
          }
        };
        void supabase
          .rpc('sec_save_week', {
            p_token: token,
            p_week: mapWeekToRow(normalized),
          })
          .then(
            ({ error }) => {
              clearWeek();
              if (error) {
                console.warn('[Supabase] Lỗi lưu tuần học:', error.message);
                this.emitRemoteError(
                  `Không thể lưu tuần học lên máy chủ: ${error.message}`
                );
              }
            },
            (err: unknown) => {
              clearWeek();
              const message =
                err instanceof Error ? err.message : 'Lỗi kết nối máy chủ.';
              console.warn('[Supabase] Lỗi lưu tuần học:', message);
              this.emitRemoteError(
                `Không thể lưu tuần học lên máy chủ: ${message}`
              );
            }
          );
      }
    }

    return sorted;
  }

  async deleteWeek(weekNumber: number): Promise<LearningDataset> {
    const allWeeks = this.getWeeks();
    const targetWeek = allWeeks.find((w) => w.weekNumber === weekNumber);
    const nextWeeks = allWeeks.filter((w) => w.weekNumber !== weekNumber);

    // Bản đồ các ngày học thuộc sở hữu của các tuần CÒN LẠI để bảo vệ 100% không bao giờ xóa nhầm log của tuần khác
    const remainingOwnerByDate = new Map<string, number>();
    for (const w of nextWeeks) {
      for (const d of w.studyDates) {
        if (!remainingOwnerByDate.has(d)) {
          remainingOwnerByDate.set(d, w.weekNumber);
        }
      }
    }

    const exclusiveDeletedDates = (targetWeek?.studyDates ?? []).filter(
      (d) => !remainingOwnerByDate.has(d)
    );
    const exclusiveDeletedDateSet = new Set(exclusiveDeletedDates);

    if (supabase) {
      const token = this.requireSessionToken();
      if (!token) {
        throw new Error('Vui lòng đăng nhập lại để thực hiện xóa tuần học.');
      }
      const { error } = await supabase.rpc('sec_delete_week', {
        p_token: token,
        p_week_number: weekNumber,
      });
      if (error) {
        throw new Error(error.message);
      }
    }

    writeStorageValue(STORAGE_KEYS.WEEKS, nextWeeks);

    const cleanupLogPatchMap = (map: Map<string, ScopedDailyLogPatch>) => {
      for (const [key, entry] of Array.from(map.entries())) {
        const rightfulOwner = remainingOwnerByDate.get(entry.log.date);
        if (rightfulOwner !== undefined) {
          if (entry.log.weekNumber === weekNumber) {
            map.set(key, {
              ...entry,
              log: { ...entry.log, weekNumber: rightfulOwner },
            });
          }
        } else if (
          entry.log.weekNumber === weekNumber ||
          exclusiveDeletedDateSet.has(entry.log.date)
        ) {
          map.delete(key);
        }
      }
    };
    cleanupLogPatchMap(this.pendingLogPatches);
    cleanupLogPatchMap(this.inFlightLogPatches);
    for (const key of Array.from(this.inFlightHonorSaves.keys())) {
      if (key.startsWith(`${weekNumber}::`)) {
        this.inFlightHonorSaves.delete(key);
      }
    }
    for (const key of Array.from(this.inFlightGroupNoteSaves.keys())) {
      if (key.startsWith(`${weekNumber}::`)) {
        this.inFlightGroupNoteSaves.delete(key);
      }
    }

    const nextLogs: DailyLog[] = [];
    for (const l of this.getLogs()) {
      const rightfulOwner = remainingOwnerByDate.get(l.date);
      if (rightfulOwner !== undefined) {
        nextLogs.push(
          l.weekNumber === weekNumber ? { ...l, weekNumber: rightfulOwner } : l
        );
      } else if (
        l.weekNumber !== weekNumber &&
        !exclusiveDeletedDateSet.has(l.date)
      ) {
        nextLogs.push(l);
      }
    }

    this.setLogsCache(nextLogs);
    if (this.logsStorageTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.logsStorageTimer);
      this.logsStorageTimer = null;
    }
    writeStorageValue(STORAGE_KEYS.LOGS, nextLogs);

    const currentNotes = this.getGroupNotes();
    const nextGroupNotes: GroupPresentationNoteMap = {};
    const notePrefix = `${weekNumber}::`;
    for (const [k, v] of Object.entries(currentNotes)) {
      if (!k.startsWith(notePrefix)) {
        nextGroupNotes[k] = v;
      }
    }
    writeStorageValue(STORAGE_KEYS.GROUP_NOTES, nextGroupNotes);

    const nextLearningHonors = this.getLearningHonors().filter(
      (r) => r.weekNumber !== weekNumber
    );
    writeStorageValue(STORAGE_KEYS.LEARNING_HONORS, nextLearningHonors);

    return {
      members: this.getMembers(),
      weeks: nextWeeks,
      logs: nextLogs,
      accounts: this.getAccounts(),
      uiSettings: this.getUiSettings(),
      groupNotes: nextGroupNotes,
      ptWeeks: this.getPtWeeks(),
      ptRecords: this.getPtRecords(),
      learningHonors: nextLearningHonors,
    };
  }

  getLogs(): DailyLog[] {
    return this.ensureLogsCache().logs;
  }

  upsertLog(log: DailyLog, scope: DailyLogWriteScope = 'full'): DailyLog[] {
    return this.upsertLogsBatch([log], scope);
  }

  upsertLogsBatch(
    logsToUpsert: DailyLog[],
    scope: DailyLogWriteScope = 'full'
  ): DailyLog[] {
    if (logsToUpsert.length === 0) {
      return this.getLogs();
    }

    const { logs: current, indexMap } = this.ensureLogsCache();
    const next = [...current];
    const now = Date.now();

    for (const incoming of logsToUpsert) {
      const key = `${incoming.date}::${incoming.memberId}`;
      const existingIdx = indexMap.get(key);
      const base = existingIdx !== undefined ? next[existingIdx] : undefined;
      const merged = applyLogScopeMerge(base, incoming, scope);

      if (existingIdx !== undefined) {
        next[existingIdx] = merged;
      } else {
        indexMap.set(key, next.length);
        next.push(merged);
      }

      this.recentLocalLogTs.set(key, now);
      if (supabase) {
        const seq = ++this.mutationSeq;
        const prevPending = this.pendingLogPatches.get(key);
        if (prevPending) {
          this.pendingLogPatches.set(key, {
            log: applyLogScopeMerge(prevPending.log, incoming, scope),
            scope: combineLogScopes(prevPending.scope, scope),
            seq,
          });
        } else {
          this.pendingLogPatches.set(key, {
            log: merged,
            scope,
            seq,
          });
        }
      }
    }

    this.logsCache = next;
    this.schedulePersistLogs(next);

    if (supabase) {
      this.scheduleFlushPendingLogsToRemote();
    }

    return next;
  }

  getAccounts(): UserAccount[] {
    if (isSupabaseConfigured) {
      try {
        const session = this.getAuthSession();
        if (!session || normalizeAccountRole(session.role, session.username) !== 'admin') {
          return [];
        }
        const raw = window.localStorage.getItem(STORAGE_KEYS.ACCOUNTS);
        if (raw) {
          const parsed: unknown = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            return (parsed as AccountRow[]).map((r) => ({
              ...mapRowToAccount(r),
              password: '',
            }));
          }
        }
      } catch {
        return [];
      }
      return [];
    }
    try {
      const raw = window.localStorage.getItem(STORAGE_KEYS.ACCOUNTS);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return (parsed as AccountRow[]).map(mapRowToAccount);
        }
      }
    } catch {
      // Fallback below
    }
    const initial = cloneSeedAccounts();
    writeStorageValue(STORAGE_KEYS.ACCOUNTS, initial);
    return initial;
  }

  async authenticate(
    username: string,
    password: string
  ): Promise<UserAccount | null> {
    const normalizedUsername = username.trim().toLowerCase();
    if (!normalizedUsername || !password) return null;

    // Khi đã cấu hình Supabase: xác thực bcrypt & tạo Session Token qua RPC sec_login
    if (supabase) {
      const { data, error } = await supabase.rpc('sec_login', {
        p_username: normalizedUsername,
        p_password: password,
      });

      if (error) {
        console.error('[Supabase] Lỗi gọi sec_login:', error.message);
        throw new Error('Không thể kết nối máy chủ xác thực lúc này.');
      }

      const result = data as SecLoginResult | null;
      if (!result || !result.ok || !result.token || !result.account) {
        if (result?.locked && result.error) {
          throw new Error(result.error);
        }
        return null;
      }

      const matchedAccount: UserAccount = {
        ...mapRowToAccount(result.account),
        password: '',
      };

      this.setAuthSession(matchedAccount, {
        sessionToken: result.token,
        sessionVersion: result.session_version ?? 1,
      });

      // Chỉ Admin mới được tải danh sách tài khoản (không bao giờ có password)
      if (normalizeAccountRole(matchedAccount.role, matchedAccount.username) === 'admin') {
        try {
          const { data: adminAccs } = await supabase.rpc(
            'sec_admin_list_accounts',
            { p_token: result.token }
          );
          if (Array.isArray(adminAccs)) {
            writeStorageValue(
              STORAGE_KEYS.ACCOUNTS,
              (adminAccs as AccountRow[]).map((row) => ({
                ...mapRowToAccount(row),
                password: '',
              }))
            );
          }
        } catch {
          // ignore
        }
      } else {
        try {
          window.localStorage.removeItem(STORAGE_KEYS.ACCOUNTS);
        } catch {
          // ignore
        }
      }

      return matchedAccount;
    }

    // Chỉ fallback về tài khoản mẫu khi chưa cấu hình Supabase (chạy thử offline)
    const accounts = this.getAccounts();
    const matched = accounts.find(
      (acc) =>
        acc.username.toLowerCase() === normalizedUsername &&
        (acc.password === password ||
          (password.trim().length > 0 && acc.password === password.trim()))
    );
    if (matched) {
      this.setAuthSession(matched, { sessionVersion: 1 });
      return { ...matched };
    }
    return null;
  }

  async logout(): Promise<void> {
    const activeToken = this.requireSessionToken();
    this.setAuthSession(null);
    if (supabase && activeToken) {
      try {
        await supabase.rpc('sec_logout', { p_token: activeToken });
      } catch {
        // ignore network error on logout
      }
    }
  }

  async updateAccountDetails(
    accountId: string,
    updates: { displayName: string; newPassword?: string }
  ): Promise<UserAccount[]> {
    const current = this.getAccounts();
    const targetAccount = current.find(
      (acc) =>
        acc.id === accountId ||
        acc.username.toLowerCase() === accountId.toLowerCase()
    );
    if (!targetAccount) {
      throw new Error('Không tìm thấy tài khoản cần cập nhật.');
    }

    const nextDisplayName =
      updates.displayName.trim() || targetAccount.displayName;
    const nextPassword = (updates.newPassword ?? '').trim();

    if (supabase) {
      const token = this.requireSessionToken();
      if (!token) {
        throw new Error('Vui lòng đăng nhập lại bằng tài khoản Quản trị viên.');
      }
      const { data, error } = await supabase.rpc('sec_admin_update_account', {
        p_token: token,
        p_username: targetAccount.username,
        p_name: nextDisplayName,
        p_new_password: nextPassword || null,
      });
      if (error) {
        throw new Error(error.message);
      }
      const nextList = Array.isArray(data)
        ? (data as AccountRow[]).map((row) => ({
            ...mapRowToAccount(row),
            password: '',
          }))
        : current.map((acc) =>
            acc.username.toLowerCase() === targetAccount.username.toLowerCase()
              ? { ...acc, displayName: nextDisplayName }
              : acc
          );
      writeStorageValue(STORAGE_KEYS.ACCOUNTS, nextList);

      const activeSession = this.getAuthSession();
      if (activeSession && Array.isArray(data)) {
        const selfRow = (data as AccountRow[]).find(
          (row) =>
            String(row.username ?? '').trim().toLowerCase() ===
            activeSession.username.toLowerCase()
        );
        if (selfRow) {
          this.setAuthSession(
            { ...mapRowToAccount(selfRow), password: '' },
            {
              sessionToken: activeSession.sessionToken,
              sessionVersion:
                typeof selfRow.session_version === 'number'
                  ? selfRow.session_version
                  : activeSession.sessionVersion,
            }
          );
        }
      }
      return nextList;
    }

    const next = current.map((acc) =>
      acc.id === accountId ||
      acc.username.toLowerCase() === targetAccount.username.toLowerCase()
        ? {
            ...acc,
            displayName: nextDisplayName,
            password: nextPassword || acc.password,
          }
        : acc
    );
    writeStorageValue(STORAGE_KEYS.ACCOUNTS, next);
    const activeSession = this.getAuthSession();
    if (activeSession) {
      const updatedSelf = next.find(
        (acc) =>
          acc.username.toLowerCase() === activeSession.username.toLowerCase() ||
          acc.id === activeSession.accountId
      );
      if (updatedSelf) {
        this.setAuthSession(updatedSelf);
      }
    }
    return next;
  }

  async updateAccountPassword(
    accountId: string,
    newPassword: string
  ): Promise<UserAccount[]> {
    const current = this.getAccounts();
    const targetAccount = current.find(
      (acc) =>
        acc.id === accountId ||
        acc.username.toLowerCase() === accountId.toLowerCase()
    );
    return this.updateAccountDetails(accountId, {
      displayName: targetAccount?.displayName ?? '',
      newPassword,
    });
  }

  async createAccount(input: {
    username: string;
    password: string;
    displayName: string;
    role: AccountRole;
    assignedGroup: GroupId | null;
  }): Promise<UserAccount[]> {
    const usernameClean = input.username.trim().toLowerCase();
    const displayNameClean = input.displayName.trim() || usernameClean;
    const passwordClean = input.password.trim();
    const normalizedRole = normalizeAccountRole(input.role, usernameClean);
    const isGroup =
      normalizedRole === 'group' || normalizedRole === 'group_officer';
    const assignedGroup = isGroup
      ? normalizeGroupId(input.assignedGroup, usernameClean) ?? 'G1'
      : null;
    const numericGroupId = isGroup
      ? normalizeNumericGroupId(assignedGroup, usernameClean)
      : null;

    if (supabase) {
      const token = this.requireSessionToken();
      if (!token) {
        throw new Error('Vui lòng đăng nhập lại bằng tài khoản Quản trị viên.');
      }
      const { data, error } = await supabase.rpc('sec_admin_create_account', {
        p_token: token,
        p_username: usernameClean,
        p_password: passwordClean,
        p_name: displayNameClean,
        p_role: isGroup ? 'group' : normalizedRole,
        p_group_id: numericGroupId,
      });
      if (error) {
        throw new Error(error.message);
      }
      const next = Array.isArray(data)
        ? (data as AccountRow[]).map((row) => ({
            ...mapRowToAccount(row),
            password: '',
          }))
        : this.getAccounts();
      writeStorageValue(STORAGE_KEYS.ACCOUNTS, next);
      return next;
    }

    const current = this.getAccounts();
    if (
      current.some((acc) => acc.username.toLowerCase() === usernameClean)
    ) {
      throw new Error(`Tên đăng nhập "${usernameClean}" đã tồn tại.`);
    }

    const newAccount: UserAccount = {
      id: `acc-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      username: usernameClean,
      password: passwordClean,
      displayName: displayNameClean,
      role: normalizedRole,
      group_id: numericGroupId,
      groupId: numericGroupId,
      assignedGroup,
    };

    const next = [...current, newAccount];
    writeStorageValue(STORAGE_KEYS.ACCOUNTS, next);
    return next;
  }

  async deleteAccount(accountId: string): Promise<UserAccount[]> {
    const current = this.getAccounts();
    const target = current.find(
      (a) =>
        a.id === accountId ||
        a.username.toLowerCase() === accountId.toLowerCase()
    );
    if (!target) return current;
    if (target.username.toLowerCase() === 'admin' || target.id === 'acc-admin') {
      throw new Error('Không thể xóa tài khoản Quản trị viên gốc.');
    }

    if (supabase) {
      const token = this.requireSessionToken();
      if (!token) {
        throw new Error('Vui lòng đăng nhập lại bằng tài khoản Quản trị viên.');
      }
      const { data, error } = await supabase.rpc('sec_admin_delete_account', {
        p_token: token,
        p_username: target.username,
      });
      if (error) {
        throw new Error(error.message);
      }
      const next = Array.isArray(data)
        ? (data as AccountRow[]).map((row) => ({
            ...mapRowToAccount(row),
            password: '',
          }))
        : current.filter((a) => a.id !== target.id);
      writeStorageValue(STORAGE_KEYS.ACCOUNTS, next);
      return next;
    }

    const next = current.filter((a) => a.id !== target.id);
    writeStorageValue(STORAGE_KEYS.ACCOUNTS, next);
    return next;
  }

  getAuthSession(): AuthSession | null {
    try {
      const rawSession = window.localStorage.getItem(STORAGE_KEYS.AUTH_SESSION);
      if (rawSession) {
        const parsed = JSON.parse(rawSession) as Partial<AuthSession> &
          Partial<AccountRow>;
        if (
          parsed &&
          typeof parsed.username === 'string' &&
          parsed.username.trim().length > 0
        ) {
          const usernameTrimmed = parsed.username.trim();
          const role = normalizeAccountRole(parsed.role, usernameTrimmed);
          const isGroup = role === 'group' || role === 'group_officer';
          const rawGrp =
            parsed.group_id ??
            parsed.groupId ??
            parsed.assignedGroup ??
            parsed.assigned_group ??
            null;
          const numericGroupId = isGroup
            ? normalizeNumericGroupId(rawGrp, usernameTrimmed)
            : null;
          const assignedGroup = isGroup
            ? normalizeGroupId(rawGrp, usernameTrimmed)
            : null;

          return {
            accountId: String(parsed.accountId || `acc-${usernameTrimmed}`),
            username: usernameTrimmed,
            password:
              !isSupabaseConfigured && typeof parsed.password === 'string'
                ? parsed.password
                : undefined,
            sessionToken:
              typeof parsed.sessionToken === 'string' &&
              parsed.sessionToken.trim().length > 0
                ? parsed.sessionToken.trim()
                : undefined,
            sessionVersion:
              typeof parsed.sessionVersion === 'number'
                ? parsed.sessionVersion
                : undefined,
            displayName: parsed.displayName || parsed.name || usernameTrimmed,
            role,
            group_id: numericGroupId,
            groupId: numericGroupId,
            assignedGroup,
          };
        }
      }
      return null;
    } catch {
      return null;
    }
  }

  setAuthSession(
    account: UserAccount | null,
    meta?: { sessionToken?: string; sessionVersion?: number }
  ): void {
    try {
      if (account) {
        const prevSession = this.getAuthSession();
        const normalized = mapRowToAccount({
          id: account.id,
          username: account.username,
          password: '',
          displayName: account.displayName,
          role: account.role,
          group_id:
            account.group_id ?? account.groupId ?? account.assignedGroup,
          assignedGroup: account.assignedGroup,
        });
        const sameUser =
          prevSession &&
          prevSession.username.toLowerCase() ===
            normalized.username.toLowerCase();
        const sessionToken =
          meta?.sessionToken ??
          (sameUser ? prevSession?.sessionToken : undefined);
        const sessionVersion =
          meta?.sessionVersion ??
          (sameUser ? prevSession?.sessionVersion : undefined);

        const session: AuthSession = {
          accountId: normalized.id,
          username: normalized.username,
          sessionToken,
          sessionVersion,
          displayName: normalized.displayName,
          role: normalized.role,
          group_id: normalized.group_id,
          groupId: normalized.group_id,
          assignedGroup: normalized.assignedGroup,
          ...(isSupabaseConfigured ? {} : { password: account.password }),
        };

        window.localStorage.setItem(
          STORAGE_KEYS.AUTH_ACCOUNT_ID,
          normalized.id
        );
        // Tuyệt đối không lưu mật khẩu gốc vào localStorage khi chạy với Supabase
        window.localStorage.removeItem(STORAGE_KEYS.AUTH_PASSWORD);
        window.localStorage.setItem(
          STORAGE_KEYS.AUTH_SESSION,
          JSON.stringify(session)
        );
      } else {
        window.localStorage.removeItem(STORAGE_KEYS.AUTH_ACCOUNT_ID);
        window.localStorage.removeItem(STORAGE_KEYS.AUTH_PASSWORD);
        window.localStorage.removeItem(STORAGE_KEYS.AUTH_SESSION);
        if (isSupabaseConfigured) {
          window.localStorage.removeItem(STORAGE_KEYS.ACCOUNTS);
        }
      }
    } catch (error) {
      console.error('Không thể cập nhật phiên đăng nhập:', error);
    }
  }

  getLoggedInAccount(): UserAccount | null {
    const session = this.getAuthSession();
    if (!session) return null;

    return mapRowToAccount({
      id: session.accountId,
      username: session.username,
      password: '',
      displayName: session.displayName || session.username,
      role: session.role,
      group_id: session.group_id ?? session.groupId ?? session.assignedGroup,
      assignedGroup: session.assignedGroup,
    });
  }

  async verifySessionWithRemote(): Promise<{
    isValid: boolean;
    passwordChanged: boolean;
    account: UserAccount | null;
  }> {
    const session = this.getAuthSession();
    if (!session) {
      return { isValid: false, passwordChanged: false, account: null };
    }

    if (supabase) {
      if (!session.sessionToken) {
        // Phiên bản cũ trước khi nâng cấp bảo mật (chỉ có password cũ trong localStorage) -> yêu cầu đăng nhập lại 1 lần để nhận Session Token an toàn
        return { isValid: false, passwordChanged: true, account: null };
      }

      try {
        const { data, error } = await supabase.rpc('sec_verify_session', {
          p_token: session.sessionToken,
        });

        if (error) {
          return { isValid: true, passwordChanged: false, account: null };
        }

        const res = data as SecVerifyResult | null;
        if (!res || !res.valid || !res.account) {
          return { isValid: false, passwordChanged: true, account: null };
        }

        const remoteAccount: UserAccount = {
          ...mapRowToAccount(res.account),
          password: '',
        };
        this.setAuthSession(remoteAccount, {
          sessionToken: session.sessionToken,
          sessionVersion: res.session_version ?? session.sessionVersion,
        });

        return {
          isValid: true,
          passwordChanged: false,
          account: remoteAccount,
        };
      } catch {
        return { isValid: true, passwordChanged: false, account: null };
      }
    }

    const localAccount = this.getAccounts().find(
      (a) =>
        a.username.toLowerCase() === session.username.toLowerCase() ||
        a.id === session.accountId
    );
    if (!localAccount || (session.password && localAccount.password !== session.password)) {
      return { isValid: false, passwordChanged: true, account: null };
    }
    return { isValid: true, passwordChanged: false, account: localAccount };
  }

  getLoggedInAccountId(): string | null {
    const session = this.getAuthSession();
    if (session) return session.accountId;
    try {
      const value = window.localStorage.getItem(STORAGE_KEYS.AUTH_ACCOUNT_ID);
      return value && value.trim().length > 0 ? value : null;
    } catch {
      return null;
    }
  }

  setLoggedInAccountId(accountId: string | null): void {
    try {
      if (accountId) {
        const matched = this.getAccounts().find(
          (a) =>
            a.id === accountId ||
            a.username.toLowerCase() === accountId.toLowerCase()
        );
        if (matched) {
          this.setAuthSession(matched);
        } else {
          window.localStorage.setItem(STORAGE_KEYS.AUTH_ACCOUNT_ID, accountId);
        }
      } else {
        this.setAuthSession(null);
      }
    } catch (error) {
      console.error('Không thể cập nhật phiên đăng nhập:', error);
    }
  }

  getUiSettings(): UiSettings {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEYS.UI_SETTINGS);
      if (!raw) {
        const initial = cloneDefaultUiSettings();
        window.localStorage.setItem(
          STORAGE_KEYS.UI_SETTINGS,
          JSON.stringify(initial)
        );
        return initial;
      }
      const parsed = JSON.parse(raw) as Partial<UiSettings>;
      return sanitizeUiSettings(parsed);
    } catch {
      const initial = cloneDefaultUiSettings();
      writeStorageValue(STORAGE_KEYS.UI_SETTINGS, initial);
      return initial;
    }
  }

  saveUiSettings(settings: UiSettings): UiSettings {
    const clean = sanitizeUiSettings(settings);
    writeStorageValue(STORAGE_KEYS.UI_SETTINGS, clean);

    if (supabase) {
      const token = this.requireSessionToken();
      if (!token) {
        this.emitRemoteError(
          'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại để lưu cấu hình giao diện.'
        );
      } else {
        void supabase
          .rpc('sec_save_ui_settings', {
            p_token: token,
            p_settings: mapUiSettingsToRow(clean),
          })
          .then(({ error }) => {
            if (error) {
              console.warn('[Supabase] Lỗi lưu cấu hình giao diện:', error.message);
              this.emitRemoteError(
                `Không thể lưu cấu hình giao diện lên máy chủ: ${error.message}`
              );
            }
          });
      }
    }

    return clean;
  }

  async savePtSystemSettings(settings: {
    cohortName: string;
    gameshowUrl: string;
  }): Promise<UiSettings> {
    const cleanUrl = settings.gameshowUrl.trim();
    if (cleanUrl && !isSafeHttpUrl(cleanUrl)) {
      throw new Error(
        'Link Gameshow chỉ chấp nhận đường dẫn bắt đầu bằng https:// hoặc http://'
      );
    }

    const current = this.getUiSettings();
    const next: UiSettings = {
      ...current,
      cohortName: settings.cohortName.trim() || DEFAULT_UI_SETTINGS.cohortName,
      gameshowUrl: cleanUrl,
    };

    if (supabase) {
      const token = this.requireSessionToken();
      if (!token) {
        throw new Error('Cần đăng nhập Quản trị viên hoặc Ban Thể Chất để lưu cài đặt.');
      }
      const { error } = await supabase.rpc('sec_save_pt_settings', {
        p_token: token,
        p_cohort_name: next.cohortName,
        p_gameshow_url: next.gameshowUrl,
      });
      if (error) {
        throw new Error(error.message);
      }
    }

    writeStorageValue(STORAGE_KEYS.UI_SETTINGS, next);
    return next;
  }

  getGroupNotes(): GroupPresentationNoteMap {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEYS.GROUP_NOTES);
      if (!raw) {
        if (isSupabaseConfigured) {
          return {};
        }
        const initial = cloneSeedGroupNotes();
        window.localStorage.setItem(
          STORAGE_KEYS.GROUP_NOTES,
          JSON.stringify(initial)
        );
        return initial;
      }
      const parsed = JSON.parse(raw) as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        if (isSupabaseConfigured) {
          return {};
        }
        const initial = cloneSeedGroupNotes();
        writeStorageValue(STORAGE_KEYS.GROUP_NOTES, initial);
        return initial;
      }
      return parsed as GroupPresentationNoteMap;
    } catch {
      if (isSupabaseConfigured) {
        return {};
      }
      const initial = cloneSeedGroupNotes();
      writeStorageValue(STORAGE_KEYS.GROUP_NOTES, initial);
      return initial;
    }
  }

  saveGroupNote(
    weekNumber: number,
    group: GroupId,
    note: string
  ): GroupPresentationNoteMap {
    const current = this.getGroupNotes();
    const key = getGroupPresentationNoteKey(weekNumber, group);
    const next: GroupPresentationNoteMap = {
      ...current,
      [key]: note,
    };
    writeStorageValue(STORAGE_KEYS.GROUP_NOTES, next);

    if (supabase) {
      const token = this.requireSessionToken();
      if (!token) {
        this.emitRemoteError(
          'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại để lưu ghi chú trình bày nhóm.'
        );
      } else {
        const seq = ++this.mutationSeq;
        this.inFlightGroupNoteSaves.set(key, { seq, content: note });
        const clearNoteInFlight = () => {
          const cur = this.inFlightGroupNoteSaves.get(key);
          if (cur && cur.seq === seq) {
            this.inFlightGroupNoteSaves.delete(key);
          }
        };
        void supabase
          .rpc('sec_save_group_note', {
            p_token: token,
            p_week_number: weekNumber,
            p_group_code: group,
            p_content: note,
          })
          .then(
            ({ error }) => {
              clearNoteInFlight();
              if (error) {
                console.warn(
                  '[Supabase] Lỗi lưu ghi chú trình bày nhóm:',
                  error.message
                );
                this.emitRemoteError(
                  `Không thể lưu ghi chú trình bày nhóm lên máy chủ: ${error.message}`
                );
              }
            },
            (err: unknown) => {
              clearNoteInFlight();
              const message =
                err instanceof Error ? err.message : 'Lỗi kết nối máy chủ.';
              console.warn(
                '[Supabase] Lỗi lưu ghi chú trình bày nhóm:',
                message
              );
              this.emitRemoteError(
                `Không thể lưu ghi chú trình bày nhóm lên máy chủ: ${message}`
              );
            }
          );
      }
    }

    return next;
  }

  // ==========================================================================
  // Ban Thể Chất: Tuần & Bản ghi rèn luyện tuần
  // ==========================================================================

  getPtWeeks(): PtWeek[] {
    const weeks = readStorageArray<PtWeek>(
      STORAGE_KEYS.PT_WEEKS,
      cloneSeedPtWeeks
    );
    return normalizePtWeekOrder(weeks);
  }

  getPtRecords(): PtWeeklyRecord[] {
    const records = readStorageArray<PtWeeklyRecord>(
      STORAGE_KEYS.PT_RECORDS,
      cloneSeedPtRecords
    );
    return records.map((r) => {
      const dailyLogs = normalizePtDailyLogs(r.dailyLogs);
      const bd = computePtKmBreakdown(dailyLogs);
      const nominationStatus = normalizePtNominationStatus(
        r.nominationStatus,
        r.isNominated
      );
      return {
        ...r,
        dailyLogs,
        totalKm: bd.totalKm,
        status: normalizePtStatus(r.status),
        note: r.note ?? '',
        isNominated: nominationStatus !== 'none',
        nominationStatus,
        updatedAt: r.updatedAt || new Date().toISOString(),
      };
    });
  }

  async createPtWeek(input: {
    weekNumber: number;
    title: string;
    startDate: string;
    endDate: string;
  }): Promise<{
    ptWeeks: PtWeek[];
    ptRecords: PtWeeklyRecord[];
    createdWeek: PtWeek;
  }> {
    const weekId = generateUuid();
    const createdWeek: PtWeek = {
      id: weekId,
      weekNumber: input.weekNumber,
      title: input.title.trim() || `Tuần ${input.weekNumber}`,
      startDate: input.startDate,
      endDate: input.endDate,
      createdAt: new Date().toISOString(),
    };

    const currentWeeks = this.getPtWeeks();
    let finalWeek = createdWeek;

    if (supabase) {
      const token = this.requireSessionToken();
      if (!token) {
        throw new Error('Vui lòng đăng nhập lại để tạo tuần thể chất.');
      }
      const { data: rpcRes, error: weekError } = await supabase.rpc(
        'sec_create_pt_week',
        {
          p_token: token,
          p_id: createdWeek.id,
          p_week_number: createdWeek.weekNumber,
          p_title: createdWeek.title,
          p_start_date: createdWeek.startDate,
          p_end_date: createdWeek.endDate,
        }
      );
      if (weekError) {
        throw new Error(weekError.message);
      }
      const payload = rpcRes as {
        week?: PtWeekRow;
        records?: PtWeeklyRecordRow[];
      } | null;
      if (payload?.week) {
        finalWeek = mapRowToPtWeek(payload.week);
      }
      const persistedRecords = Array.isArray(payload?.records)
        ? payload.records.map(mapRowToPtRecord)
        : [];
      const nextWeeks = normalizePtWeekOrder([...currentWeeks, finalWeek]);
      const existingRecords = this.getPtRecords().filter(
        (r) => r.weekId !== finalWeek.id
      );
      const nextRecords = [...existingRecords, ...persistedRecords];
      writeStorageValue(STORAGE_KEYS.PT_WEEKS, nextWeeks);
      writeStorageValue(STORAGE_KEYS.PT_RECORDS, nextRecords);
      return {
        ptWeeks: nextWeeks,
        ptRecords: nextRecords,
        createdWeek: finalWeek,
      };
    }

    const nextWeeks = normalizePtWeekOrder([...currentWeeks, finalWeek]);
    writeStorageValue(STORAGE_KEYS.PT_WEEKS, nextWeeks);

    // Local fallback: khởi tạo pt_weekly_records cho toàn bộ thành viên is_active = true
    const activeMembers = this.getMembers().filter(
      (m) => m.isActive !== false
    );
    const nowIso = new Date().toISOString();
    const newRecords: PtWeeklyRecord[] = activeMembers.map((member) => ({
      id: generateUuid(),
      weekId: finalWeek.id,
      memberId: member.id,
      dailyLogs: createEmptyPtDailyLogs(),
      totalKm: 0,
      status: 'Chưa chấm',
      note: '',
      isNominated: false,
      nominationStatus: 'none',
      updatedAt: nowIso,
    }));

    const existingRecords = this.getPtRecords().filter(
      (r) => r.weekId !== finalWeek.id
    );
    const nextRecords = [...existingRecords, ...newRecords];
    writeStorageValue(STORAGE_KEYS.PT_RECORDS, nextRecords);

    return {
      ptWeeks: nextWeeks,
      ptRecords: nextRecords,
      createdWeek: finalWeek,
    };
  }

  async updatePtWeek(week: PtWeek): Promise<PtWeek[]> {
    const normalized: PtWeek = {
      ...week,
      title: week.title.trim() || `Tuần ${week.weekNumber}`,
    };

    if (supabase) {
      const token = this.requireSessionToken();
      if (!token) {
        throw new Error('Vui lòng đăng nhập lại để cập nhật tuần thể chất.');
      }
      const { error } = await supabase.rpc('sec_update_pt_week', {
        p_token: token,
        p_id: normalized.id,
        p_week_number: normalized.weekNumber,
        p_title: normalized.title,
        p_start_date: normalized.startDate,
        p_end_date: normalized.endDate,
      });
      if (error) {
        throw new Error(error.message);
      }
    }

    const next = normalizePtWeekOrder(
      this.getPtWeeks().map((w) => (w.id === normalized.id ? normalized : w))
    );
    writeStorageValue(STORAGE_KEYS.PT_WEEKS, next);
    return next;
  }

  async deletePtWeek(weekId: string): Promise<{
    ptWeeks: PtWeek[];
    ptRecords: PtWeeklyRecord[];
  }> {
    if (supabase) {
      const token = this.requireSessionToken();
      if (!token) {
        throw new Error('Vui lòng đăng nhập lại để xóa tuần thể chất.');
      }
      const { error } = await supabase.rpc('sec_delete_pt_week', {
        p_token: token,
        p_week_id: weekId,
      });
      if (error) {
        throw new Error(error.message);
      }
    }

    const nextWeeks = this.getPtWeeks().filter((w) => w.id !== weekId);
    const nextRecords = this.getPtRecords().filter((r) => r.weekId !== weekId);
    writeStorageValue(STORAGE_KEYS.PT_WEEKS, nextWeeks);
    writeStorageValue(STORAGE_KEYS.PT_RECORDS, nextRecords);

    return {
      ptWeeks: nextWeeks,
      ptRecords: nextRecords,
    };
  }

  async syncActiveMembersToPtWeek(weekId: string): Promise<{
    ptRecords: PtWeeklyRecord[];
    addedCount: number;
  }> {
    const currentRecords = this.getPtRecords();

    if (supabase) {
      const token = this.requireSessionToken();
      if (!token) {
        throw new Error('Vui lòng đăng nhập lại để đồng bộ thành viên.');
      }
      const { data, error } = await supabase.rpc('sec_sync_pt_week_members', {
        p_token: token,
        p_week_id: weekId,
      });
      if (error) {
        throw new Error(error.message);
      }
      const inserted = Array.isArray(data)
        ? (data as PtWeeklyRecordRow[]).map(mapRowToPtRecord)
        : [];
      if (inserted.length === 0) {
        return { ptRecords: currentRecords, addedCount: 0 };
      }
      const nextRecords = [...currentRecords, ...inserted];
      writeStorageValue(STORAGE_KEYS.PT_RECORDS, nextRecords);
      return {
        ptRecords: nextRecords,
        addedCount: inserted.length,
      };
    }

    const existingMemberIds = new Set(
      currentRecords.filter((r) => r.weekId === weekId).map((r) => r.memberId)
    );
    const missingActiveMembers = this.getMembers().filter(
      (m) => m.isActive !== false && !existingMemberIds.has(m.id)
    );

    if (missingActiveMembers.length === 0) {
      return { ptRecords: currentRecords, addedCount: 0 };
    }

    const nowIso = new Date().toISOString();
    const newRecords: PtWeeklyRecord[] = missingActiveMembers.map((member) => ({
      id: generateUuid(),
      weekId,
      memberId: member.id,
      dailyLogs: createEmptyPtDailyLogs(),
      totalKm: 0,
      status: 'Chưa chấm',
      note: '',
      isNominated: false,
      nominationStatus: 'none',
      updatedAt: nowIso,
    }));

    const nextRecords = [...currentRecords, ...newRecords];
    writeStorageValue(STORAGE_KEYS.PT_RECORDS, nextRecords);
    return {
      ptRecords: nextRecords,
      addedCount: newRecords.length,
    };
  }

  async patchPtWeeklyRecord(
    patch: PtRecordPatch,
    actorRole: AuthLevel,
    onOptimistic?: (records: PtWeeklyRecord[]) => void
  ): Promise<PtWeeklyRecord[]> {
    const key = `${patch.weekId}::${patch.memberId}`;
    const current = this.getPtRecords();
    const existingIdx = current.findIndex(
      (r) => r.weekId === patch.weekId && r.memberId === patch.memberId
    );
    const existing = existingIdx >= 0 ? current[existingIdx] : undefined;
    const optimisticRecord = applyPtRecordPatch(existing, patch);
    const optimistic =
      existingIdx >= 0
        ? current.map((r, i) => (i === existingIdx ? optimisticRecord : r))
        : [...current, optimisticRecord];

    writeStorageValue(STORAGE_KEYS.PT_RECORDS, optimistic);
    onOptimistic?.(optimistic);
    this.recentLocalPtTs.set(key, Date.now());

    if (!supabase) {
      return optimistic;
    }

    const token = this.requireSessionToken();
    if (!token) {
      throw new Error('Vui lòng đăng nhập lại để cập nhật số liệu thể chất.');
    }

    const seq = ++this.mutationSeq;
    const prevInFlight = this.inFlightPtPatches.get(key);
    this.inFlightPtPatches.set(key, {
      seq,
      patch: prevInFlight ? mergePtRecordPatches(prevInFlight.patch, patch) : patch,
    });

    const rpcPayload: Record<string, unknown> = {
      id: optimisticRecord.id,
      week_id: patch.weekId,
      member_id: patch.memberId,
      patch_mode: 'partial',
      has_status: patch.status !== undefined,
      has_note: patch.note !== undefined,
      has_nomination: patch.nominationStatus !== undefined,
      updated_by_role: actorRole,
      updated_at: optimisticRecord.updatedAt,
    };

    if (patch.patchDays && Object.keys(patch.patchDays).length > 0) {
      rpcPayload.patch_days = patch.patchDays;
    }
    if (patch.status !== undefined) {
      rpcPayload.status = normalizePtStatus(patch.status);
    }
    if (patch.note !== undefined) {
      rpcPayload.note = patch.note;
    }
    if (patch.nominationStatus !== undefined) {
      const nom = normalizePtNominationStatus(
        patch.nominationStatus,
        patch.nominationStatus !== 'none'
      );
      rpcPayload.nomination_status = nom;
      rpcPayload.is_nominated = nom !== 'none';
    }

    try {
      const { data, error } = await supabase.rpc(
        'sec_upsert_pt_weekly_record',
        {
          p_token: token,
          p_record: rpcPayload,
        }
      );

      if (error) {
        console.warn('[Supabase] Lỗi lưu bản ghi Thể Chất:', error.message);
        throw new Error(error.message);
      }

      const curInFlight = this.inFlightPtPatches.get(key);
      if (curInFlight && curInFlight.seq === seq) {
        this.inFlightPtPatches.delete(key);
      }

      if (data) {
        let persisted = mapRowToPtRecord(data as PtWeeklyRecordRow);
        const newerInFlight = this.inFlightPtPatches.get(key);
        if (newerInFlight && newerInFlight.seq > seq) {
          persisted = applyPtRecordPatch(persisted, newerInFlight.patch);
        }
        // Luôn đọc lại danh sách MỚI NHẤT sau await để không ghi đè thao tác của chính mình hoặc Realtime của người khác
        const latest = this.getPtRecords();
        const latestIdx = latest.findIndex(
          (r) => r.weekId === persisted.weekId && r.memberId === persisted.memberId
        );
        const synced =
          latestIdx >= 0
            ? latest.map((r, i) => (i === latestIdx ? persisted : r))
            : [...latest, persisted];
        writeStorageValue(STORAGE_KEYS.PT_RECORDS, synced);
        return synced;
      }

      return this.getPtRecords();
    } catch (err) {
      const curInFlight = this.inFlightPtPatches.get(key);
      if (curInFlight && curInFlight.seq === seq) {
        this.inFlightPtPatches.delete(key);
      }
      throw err;
    }
  }

  async upsertPtWeeklyRecord(
    record: PtWeeklyRecord,
    actorRole: AuthLevel
  ): Promise<PtWeeklyRecord[]> {
    const key = `${record.weekId}::${record.memberId}`;
    const dailyLogs = normalizePtDailyLogs(record.dailyLogs);
    const bd = computePtKmBreakdown(dailyLogs);
    const nominationStatus = normalizePtNominationStatus(
      record.nominationStatus,
      record.isNominated
    );
    const normalized: PtWeeklyRecord = {
      ...record,
      id: record.id || generateUuid(),
      dailyLogs,
      totalKm: bd.totalKm,
      status: normalizePtStatus(record.status),
      note: record.note ?? '',
      isNominated: nominationStatus !== 'none',
      nominationStatus,
      updatedAt: new Date().toISOString(),
    };

    const current = this.getPtRecords();
    const exists = current.some(
      (r) =>
        r.id === normalized.id ||
        (r.weekId === normalized.weekId && r.memberId === normalized.memberId)
    );
    const optimistic = exists
      ? current.map((r) =>
          r.id === normalized.id ||
          (r.weekId === normalized.weekId && r.memberId === normalized.memberId)
            ? normalized
            : r
        )
      : [...current, normalized];

    writeStorageValue(STORAGE_KEYS.PT_RECORDS, optimistic);
    this.recentLocalPtTs.set(key, Date.now());

    if (supabase) {
      const token = this.requireSessionToken();
      if (!token) {
        throw new Error('Vui lòng đăng nhập lại để cập nhật số liệu thể chất.');
      }

      const seq = ++this.mutationSeq;
      const fullPatch: PtRecordPatch = {
        weekId: normalized.weekId,
        memberId: normalized.memberId,
        recordId: normalized.id,
        patchDays: normalized.dailyLogs,
        status: normalized.status,
        note: normalized.note,
        nominationStatus: normalized.nominationStatus,
      };
      this.inFlightPtPatches.set(key, { seq, patch: fullPatch });

      try {
        const { data, error } = await supabase.rpc(
          'sec_upsert_pt_weekly_record',
          {
            p_token: token,
            p_record: mapPtRecordToRow(normalized, actorRole),
          }
        );

        if (error) {
          console.warn('[Supabase] Lỗi lưu bản ghi Thể Chất:', error.message);
          throw new Error(error.message);
        }

        const curInFlight = this.inFlightPtPatches.get(key);
        if (curInFlight && curInFlight.seq === seq) {
          this.inFlightPtPatches.delete(key);
        }

        if (data) {
          let persisted = mapRowToPtRecord(data as PtWeeklyRecordRow);
          const newerInFlight = this.inFlightPtPatches.get(key);
          if (newerInFlight && newerInFlight.seq > seq) {
            persisted = applyPtRecordPatch(persisted, newerInFlight.patch);
          }
          const latest = this.getPtRecords();
          const latestIdx = latest.findIndex(
            (r) =>
              r.weekId === persisted.weekId && r.memberId === persisted.memberId
          );
          const synced =
            latestIdx >= 0
              ? latest.map((r, i) => (i === latestIdx ? persisted : r))
              : [...latest, persisted];
          writeStorageValue(STORAGE_KEYS.PT_RECORDS, synced);
          return synced;
        }
        return this.getPtRecords();
      } catch (err) {
        const curInFlight = this.inFlightPtPatches.get(key);
        if (curInFlight && curInFlight.seq === seq) {
          this.inFlightPtPatches.delete(key);
        }
        throw err;
      }
    }

    return optimistic;
  }

  async deletePtWeeklyRecord(
    weekId: string,
    memberId: string
  ): Promise<PtWeeklyRecord[]> {
    if (supabase) {
      const token = this.requireSessionToken();
      if (!token) {
        throw new Error('Vui lòng đăng nhập lại để xóa bản ghi thể chất.');
      }
      const { error } = await supabase.rpc('sec_delete_pt_weekly_record', {
        p_token: token,
        p_week_id: weekId,
        p_member_id: memberId,
      });
      if (error) {
        throw new Error(error.message);
      }
    }

    const next = this.getPtRecords().filter(
      (r) => !(r.weekId === weekId && r.memberId === memberId)
    );
    writeStorageValue(STORAGE_KEYS.PT_RECORDS, next);
    return next;
  }

  // ==========================================================================
  // Ban Học Tập: Đề xuất & Duyệt Vinh Danh Học Tập theo tuần
  // ==========================================================================

  getLearningHonors(): LearningHonorRecord[] {
    const records = readStorageArray<LearningHonorRecord>(
      STORAGE_KEYS.LEARNING_HONORS,
      cloneSeedLearningHonors
    );
    return records.map((r) => {
      const nominationStatus = normalizePtNominationStatus(
        r.nominationStatus,
        r.isNominated
      );
      return {
        ...r,
        isNominated: nominationStatus !== 'none',
        nominationStatus,
        reason: r.reason ?? '',
        updatedAt: r.updatedAt || new Date().toISOString(),
      };
    });
  }

  async upsertLearningHonor(
    input: {
      weekNumber: number;
      memberId: string;
      nominationStatus: PtNominationStatus;
      reason?: string;
    },
    actorRole: AuthLevel
  ): Promise<LearningHonorRecord[]> {
    const current = this.getLearningHonors();
    const existing = current.find(
      (r) =>
        r.weekNumber === input.weekNumber && r.memberId === input.memberId
    );
    const nominationStatus = normalizePtNominationStatus(
      input.nominationStatus,
      input.nominationStatus !== 'none'
    );
    const record: LearningHonorRecord = {
      id: existing?.id || generateUuid(),
      weekNumber: input.weekNumber,
      memberId: input.memberId,
      isNominated: nominationStatus !== 'none',
      nominationStatus,
      reason:
        input.reason !== undefined
          ? input.reason
          : (existing?.reason ?? ''),
      updatedAt: new Date().toISOString(),
    };

    const optimistic = existing
      ? current.map((r) =>
          r.weekNumber === record.weekNumber && r.memberId === record.memberId
            ? record
            : r
        )
      : [...current, record];

    writeStorageValue(STORAGE_KEYS.LEARNING_HONORS, optimistic);

    if (supabase) {
      const token = this.requireSessionToken();
      if (!token) {
        throw new Error('Vui lòng đăng nhập lại để cập nhật vinh danh học tập.');
      }
      const key = `${record.weekNumber}::${record.memberId}`;
      const seq = ++this.mutationSeq;
      this.inFlightHonorSaves.set(key, { seq, honor: record });

      try {
        const { data, error } = await supabase.rpc('sec_upsert_learning_honor', {
          p_token: token,
          p_record: {
            id: record.id,
            week_number: record.weekNumber,
            member_id: record.memberId,
            is_nominated: record.isNominated,
            nomination_status: record.nominationStatus,
            reason: record.reason,
            updated_by_role: actorRole,
            updated_at: record.updatedAt,
          },
        });

        if (error) {
          console.warn('[Supabase] Lỗi lưu vinh danh học tập:', error.message);
          throw new Error(error.message);
        }

        const curInFlight = this.inFlightHonorSaves.get(key);
        if (curInFlight && curInFlight.seq === seq) {
          this.inFlightHonorSaves.delete(key);
        }

        if (data) {
          const newerInFlight = this.inFlightHonorSaves.get(key);
          const persisted =
            newerInFlight && newerInFlight.seq > seq
              ? newerInFlight.honor
              : mapRowToLearningHonor(data as LearningHonorRow);
          // Luôn đọc lại mảng MỚI NHẤT sau await để không đè vinh danh của người khác
          const latest = this.getLearningHonors();
          const latestIdx = latest.findIndex(
            (r) =>
              r.weekNumber === persisted.weekNumber &&
              r.memberId === persisted.memberId
          );
          const synced =
            latestIdx >= 0
              ? latest.map((r, i) => (i === latestIdx ? persisted : r))
              : [...latest, persisted];
          writeStorageValue(STORAGE_KEYS.LEARNING_HONORS, synced);
          return synced;
        }
        return this.getLearningHonors();
      } catch (err) {
        const curInFlight = this.inFlightHonorSaves.get(key);
        if (curInFlight && curInFlight.seq === seq) {
          this.inFlightHonorSaves.delete(key);
        }
        throw err;
      }
    }

    return optimistic;
  }

  // ==========================================================================
  // Sao lưu & Khôi phục nguyên tử toàn bộ dữ liệu lớp (Độc quyền Admin)
  // ==========================================================================

  async buildFullBackupSnapshot(): Promise<ClassBackupSnapshot> {
    // Đẩy nốt mọi log đang chờ lưu trước khi đóng gói bản sao lưu
    if (supabase && this.pendingLogPatches.size > 0) {
      const token = this.requireSessionToken();
      if (token) {
        if (this.logNetworkFlushTimer !== null) {
          window.clearTimeout(this.logNetworkFlushTimer);
          this.logNetworkFlushTimer = null;
        }
        const batch = Array.from(this.pendingLogPatches.values());
        this.pendingLogPatches.clear();
        await supabase.rpc('sec_upsert_daily_logs', {
          p_token: token,
          p_logs: batch.map((entry) => ({
            ...mapLogToRow(entry.log),
            scope: entry.scope,
          })),
        });
      }
    }

    const remote = supabase ? await this.syncFromRemote() : null;
    const dataset = remote ?? this.loadAll();

    return {
      format: 'nhan-sinh-class-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      cohortName: dataset.uiSettings.cohortName || 'Nhân Sinh',
      counts: {
        members: dataset.members.length,
        weeks: dataset.weeks.length,
        dailyLogs: dataset.logs.length,
        groupNotes: Object.keys(dataset.groupNotes).length,
        learningHonors: dataset.learningHonors.length,
        ptWeeks: dataset.ptWeeks.length,
        ptRecords: dataset.ptRecords.length,
      },
      data: {
        members: dataset.members,
        weeks: dataset.weeks,
        dailyLogs: dataset.logs,
        groupNotes: dataset.groupNotes,
        learningHonors: dataset.learningHonors,
        ptWeeks: dataset.ptWeeks,
        ptRecords: dataset.ptRecords,
        uiSettings: dataset.uiSettings,
      },
    };
  }

  async restoreFromBackupSnapshot(
    snapshot: ClassBackupSnapshot
  ): Promise<LearningDataset> {
    if (!isValidBackupObject(snapshot)) {
      throw new Error(
        'File sao lưu không đúng định dạng Lớp Nhân Sinh (.json).'
      );
    }

    const { data } = snapshot;

    if (supabase) {
      const token = this.requireSessionToken();
      if (!token) {
        throw new Error(
          'Vui lòng đăng nhập bằng tài khoản Quản trị viên để khôi phục dữ liệu.'
        );
      }

      const groupNotesRows: GroupNoteRow[] = [];
      for (const [key, content] of Object.entries(data.groupNotes ?? {})) {
        const sep = key.indexOf('::');
        if (sep <= 0) continue;
        const wk = Number(key.slice(0, sep));
        const grp = key.slice(sep + 2);
        if (Number.isFinite(wk) && grp) {
          groupNotesRows.push({
            week_number: wk,
            group_code: grp,
            content: String(content ?? ''),
          });
        }
      }

      const cleanSettings = sanitizeUiSettings(data.uiSettings);
      const rpcPayload = {
        members: (data.members ?? []).map(mapMemberToRow),
        weeks: (data.weeks ?? []).map(mapWeekToRow),
        daily_logs: (data.dailyLogs ?? []).map(mapLogToRow),
        group_notes: groupNotesRows,
        learning_honors: (data.learningHonors ?? []).map((h) => ({
          id: h.id || generateUuid(),
          week_number: h.weekNumber,
          member_id: h.memberId,
          is_nominated: h.nominationStatus !== 'none',
          nomination_status: h.nominationStatus,
          reason: h.reason ?? '',
        })),
        pt_weeks: (data.ptWeeks ?? []).map(mapPtWeekToRow),
        pt_weekly_records: (data.ptRecords ?? []).map((r) =>
          mapPtRecordToRow(r, 'admin')
        ),
        app_settings: {
          ...mapUiSettingsToRow(cleanSettings),
          cohort_name: cleanSettings.cohortName,
          gameshow_url: isSafeHttpUrl(cleanSettings.gameshowUrl)
            ? cleanSettings.gameshowUrl
            : '',
        },
      };

      const { error } = await supabase.rpc('sec_admin_restore_backup', {
        p_token: token,
        p_data: rpcPayload,
      });
      if (error) {
        throw new Error(error.message);
      }

      this.pendingLogPatches.clear();
      this.inFlightLogPatches.clear();
      this.inFlightPtPatches.clear();
      this.inFlightHonorSaves.clear();
      this.inFlightGroupNoteSaves.clear();
      const synced = await this.syncFromRemote();
      if (synced) return synced;
      return this.loadAll();
    }

    // Local fallback
    const members = normalizeMemberOrder(data.members ?? []);
    const weeks = normalizeWeekOrder(data.weeks ?? []);
    const logs = data.dailyLogs ?? [];
    const groupNotes = data.groupNotes ?? {};
    const learningHonors = data.learningHonors ?? [];
    const ptWeeks = normalizePtWeekOrder(data.ptWeeks ?? []);
    const ptRecords = data.ptRecords ?? [];
    const uiSettings = sanitizeUiSettings(data.uiSettings);

    writeStorageValue(STORAGE_KEYS.MEMBERS, members);
    writeStorageValue(STORAGE_KEYS.WEEKS, weeks);
    this.setLogsCache(logs);
    writeStorageValue(STORAGE_KEYS.LOGS, logs);
    writeStorageValue(STORAGE_KEYS.GROUP_NOTES, groupNotes);
    writeStorageValue(STORAGE_KEYS.LEARNING_HONORS, learningHonors);
    writeStorageValue(STORAGE_KEYS.PT_WEEKS, ptWeeks);
    writeStorageValue(STORAGE_KEYS.PT_RECORDS, ptRecords);
    writeStorageValue(STORAGE_KEYS.UI_SETTINGS, uiSettings);

    return this.loadAll();
  }
}

export const dataService: ILearningDataService =
  new HybridLearningDataService();
