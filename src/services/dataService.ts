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
  DailyLog,
  DEFAULT_UI_SETTINGS,
  FINAL_GOAL_OPTIONS,
  FinalGoal,
  getGroupPresentationNoteKey,
  GroupId,
  GroupPresentationNoteMap,
  HomeworkStatus,
  LearningHonorRecord,
  Member,
  MemberRole,
  MemberStatus,
  normalizeAccountRole,
  normalizeGroupId,
  normalizeNumericGroupId,
  PtNominationStatus,
  PtWeek,
  PtWeeklyRecord,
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
  password: string;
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
    onAccountRealtimeUpdate?: (updatedAccount: UserAccount) => void
  ): () => void;
  getMembers(): Member[];
  saveMember(member: Member): Member[];
  deleteMember(memberId: string): LearningDataset;
  getWeeks(): WeekConfig[];
  saveWeek(week: WeekConfig): WeekConfig[];
  deleteWeek(weekNumber: number): Promise<LearningDataset>;
  getLogs(): DailyLog[];
  upsertLog(log: DailyLog): DailyLog[];
  upsertLogsBatch(logsToUpsert: DailyLog[]): DailyLog[];
  getAccounts(): UserAccount[];
  authenticate(username: string, password: string): Promise<UserAccount | null>;
  updateAccountDetails(
    accountId: string,
    updates: { displayName: string; password: string }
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
  setAuthSession(account: UserAccount | null): void;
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
  password: string;
  name?: string | null;
  display_name?: string | null;
  displayName?: string | null;
  role?: string | null;
  group_id?: string | number | null;
  groupId?: string | number | null;
  assigned_group?: string | number | null;
  assignedGroup?: string | number | null;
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
    groupNames: {
      G1: raw.groupNames?.G1?.trim() || defaults.groupNames.G1,
      G2: raw.groupNames?.G2?.trim() || defaults.groupNames.G2,
      G3: raw.groupNames?.G3?.trim() || defaults.groupNames.G3,
      G4: raw.groupNames?.G4?.trim() || defaults.groupNames.G4,
    },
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

function mapMemberToLegacyRow(
  member: Member
): Omit<MemberRow, 'final_goal' | 'is_active' | 'avatar_url'> {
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

function mergeRemoteAccounts(rows: AccountRow[]): UserAccount[] {
  const mappedRows = rows.map(mapRowToAccount);
  const mergedFromSeed = SEED_ACCOUNTS.map((seed) => {
    const matched = mappedRows.find(
      (r) =>
        r.username.toLowerCase() === seed.username.toLowerCase() ||
        r.id === seed.id
    );
    return matched ? { ...matched } : { ...seed };
  });

  const extraAccounts = mappedRows.filter(
    (r) =>
      !SEED_ACCOUNTS.some(
        (seed) =>
          seed.username.toLowerCase() === r.username.toLowerCase() ||
          seed.id === r.id
      )
  );

  return [...mergedFromSeed, ...extraAccounts];
}

/**
 * Triển khai Hybrid DataService:
 * - Khi có cấu hình VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY: luôn ưu tiên đọc/ghi
 *   trực tiếp từ Supabase PostgreSQL và lắng nghe đồng bộ thời gian thực (Realtime),
 *   tuyệt đối không tự ý ghi đè dữ liệu mẫu cứng (seed data) lên database thật.
 * - Khi chưa cấu hình biến môi trường: tự động fallback về localStorage để không
 *   bao giờ xảy ra lỗi màn hình trắng.
 */
export class HybridLearningDataService implements ILearningDataService {
  private logsCache: DailyLog[] | null = null;
  private logsIndexByKey: Map<string, number> | null = null;
  private logsStorageTimer: number | null = null;
  private pendingLogUpserts = new Map<string, DailyLog>();
  private logNetworkFlushTimer: number | null = null;
  private recentLocalLogTs = new Map<string, number>();
  private recentLocalPtTs = new Map<string, number>();

  constructor() {
    if (typeof window !== 'undefined') {
      const flushNow = () => {
        if (this.logsStorageTimer !== null && this.logsCache) {
          window.clearTimeout(this.logsStorageTimer);
          this.logsStorageTimer = null;
          writeStorageValue(STORAGE_KEYS.LOGS, this.logsCache);
        }
        if (supabase && this.pendingLogUpserts.size > 0) {
          if (this.logNetworkFlushTimer !== null) {
            window.clearTimeout(this.logNetworkFlushTimer);
            this.logNetworkFlushTimer = null;
          }
          const batch = Array.from(this.pendingLogUpserts.values());
          this.pendingLogUpserts.clear();
          void supabase.from('daily_logs').upsert(batch.map(mapLogToRow), {
            onConflict: 'log_date,member_id',
          });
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

  private overlayPendingLogs(remoteLogs: DailyLog[]): DailyLog[] {
    if (this.pendingLogUpserts.size === 0) return remoteLogs;
    const merged = [...remoteLogs];
    const indexByKey = new Map<string, number>();
    for (let i = 0; i < merged.length; i++) {
      indexByKey.set(`${merged[i].date}::${merged[i].memberId}`, i);
    }
    for (const [key, pending] of this.pendingLogUpserts.entries()) {
      const idx = indexByKey.get(key);
      if (idx !== undefined) {
        merged[idx] = pending;
      } else {
        indexByKey.set(key, merged.length);
        merged.push(pending);
      }
    }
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
      if (!supabase || this.pendingLogUpserts.size === 0) return;

      const batch = Array.from(this.pendingLogUpserts.values());
      this.pendingLogUpserts.clear();
      const now = Date.now();
      for (const item of batch) {
        this.recentLocalLogTs.set(`${item.date}::${item.memberId}`, now);
      }

      void supabase
        .from('daily_logs')
        .upsert(batch.map(mapLogToRow), {
          onConflict: 'log_date,member_id',
        })
        .then(({ error }) => {
          if (error) {
            console.warn(
              '[Supabase] Lỗi lưu nhật ký điểm danh:',
              error.message
            );
          }
        });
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
      const sessionRole = activeSession
        ? normalizeAccountRole(activeSession.role, activeSession.username)
        : 'guest';
      const canReadGameshowUrl =
        sessionRole === 'admin' || sessionRole === 'banthechat';

      const [
        membersRes,
        weeksRes,
        logsRes,
        settingsRes,
        notesRes,
        accountsRes,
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
        supabase.from('app_accounts').select('*'),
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
      if (canReadGameshowUrl && activeSession) {
        try {
          const { data: urlData, error: urlErr } = await supabase.rpc(
            'get_pt_gameshow_url',
            {
              p_username: activeSession.username,
              p_password: activeSession.password,
            }
          );
          if (!urlErr && typeof urlData === 'string') {
            resolvedGameshowUrl = urlData.trim();
          } else if (urlErr) {
            const directRes = await supabase
              .from('app_settings')
              .select('gameshow_url')
              .eq('id', 'default')
              .maybeSingle();
            if (!directRes.error && directRes.data) {
              resolvedGameshowUrl = String(
                (directRes.data as { gameshow_url?: string | null })
                  .gameshow_url ?? ''
              ).trim();
            }
          }
        } catch {
          // ignore
        }
      }

      let accounts = this.getAccounts();
      if (
        !accountsRes.error &&
        Array.isArray(accountsRes.data) &&
        accountsRes.data.length > 0
      ) {
        accounts = mergeRemoteAccounts(accountsRes.data as AccountRow[]);
        writeStorageValue(STORAGE_KEYS.ACCOUNTS, accounts);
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

      const members = normalizeMemberOrder(
        ((membersRes.data ?? []) as MemberRow[]).map(mapRowToMember)
      );
      const weeks = normalizeWeekOrder(
        ((weeksRes.data ?? []) as WeekRow[]).map(mapRowToWeek)
      );
      const rawLogs = ((logsRes.data ?? []) as DailyLogRow[]).map(mapRowToLog);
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

      const ptWeeks =
        !ptWeeksRes.error && Array.isArray(ptWeeksRes.data)
          ? normalizePtWeekOrder(
              (ptWeeksRes.data as PtWeekRow[]).map(mapRowToPtWeek)
            )
          : this.getPtWeeks();

      const ptRecords =
        !ptRecordsRes.error && Array.isArray(ptRecordsRes.data)
          ? (ptRecordsRes.data as PtWeeklyRecordRow[]).map(mapRowToPtRecord)
          : this.getPtRecords();

      const learningHonors =
        !learningHonorsRes.error && Array.isArray(learningHonorsRes.data)
          ? (learningHonorsRes.data as LearningHonorRow[]).map(
              mapRowToLearningHonor
            )
          : this.getLearningHonors();

      // Cập nhật cache localStorage theo đúng dữ liệu thật từ Supabase
      writeStorageValue(STORAGE_KEYS.MEMBERS, members);
      writeStorageValue(STORAGE_KEYS.WEEKS, weeks);
      writeStorageValue(STORAGE_KEYS.LOGS, logs);
      writeStorageValue(STORAGE_KEYS.UI_SETTINGS, uiSettings);
      writeStorageValue(STORAGE_KEYS.GROUP_NOTES, groupNotes);
      writeStorageValue(STORAGE_KEYS.ACCOUNTS, accounts);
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
    onAccountRealtimeUpdate?: (updatedAccount: UserAccount) => void
  ): () => void {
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
              const key = `${row.log_date}::${row.member_id}`;
              // Bỏ qua tiếng vọng Realtime của chính thao tác vừa bấm trên máy này để không giật/nháy nút
              if (
                this.pendingLogUpserts.has(key) ||
                Date.now() - (this.recentLocalLogTs.get(key) ?? 0) < 2000
              ) {
                return;
              }
              // Gộp trực tiếp 1 dòng từ máy cán sự khác trong O(1) thay vì tải lại cả 9 bảng
              const incoming = mapRowToLog(row);
              const { logs, indexMap } = this.ensureLogsCache();
              const nextLogs = [...logs];
              const existingIdx = indexMap.get(key);
              if (existingIdx !== undefined) {
                nextLogs[existingIdx] = incoming;
                this.logsCache = nextLogs;
              } else {
                indexMap.set(key, nextLogs.length);
                nextLogs.push(incoming);
                this.logsCache = nextLogs;
              }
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
        { event: 'UPDATE', schema: 'public', table: 'app_accounts' },
        (payload) => {
          if (payload.new && typeof payload.new === 'object') {
            const row = payload.new as AccountRow;
            if (row.username) {
              onAccountRealtimeUpdate?.(mapRowToAccount(row));
            }
          }
          triggerRefresh();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'app_accounts' },
        triggerRefresh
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
              const key = `${row.week_id}::${row.member_id}`;
              if (Date.now() - (this.recentLocalPtTs.get(key) ?? 0) < 2000) {
                return;
              }
            }
          }
          triggerRefresh();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'learning_honors' },
        triggerRefresh
      )
      .subscribe();

    const handleWindowFocus = () => {
      triggerRefresh();
    };

    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('online', handleWindowFocus);

    return () => {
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

    if (supabase) {
      const client = supabase;
      void client
        .from('members')
        .upsert([mapMemberToRow(normalizedMember)], { onConflict: 'id' })
        .then(({ error }) => {
          if (error) {
            console.warn(
              '[Supabase] Lỗi lưu thành viên (thử fallback cột cũ):',
              error.message
            );
            void client
              .from('members')
              .upsert([mapMemberToLegacyRow(normalizedMember)], {
                onConflict: 'id',
              });
          }
        });
    }

    // Tự động thêm thành viên mới (hoặc vừa kích hoạt lại) vào tuần Thể Chất mới nhất,
    // tuyệt đối không thêm ngược về các tuần quá khứ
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
          const newRecord: PtWeeklyRecord = {
            id: generateUuid(),
            weekId: latestWeek.id,
            memberId: normalizedMember.id,
            dailyLogs: createEmptyPtDailyLogs(),
            totalKm: 0,
            status: 'Chưa đạt',
            note: '',
            isNominated: false,
            nominationStatus: 'none',
            updatedAt: new Date().toISOString(),
          };
          const nextPtRecords = [...ptRecords, newRecord];
          writeStorageValue(STORAGE_KEYS.PT_RECORDS, nextPtRecords);
          if (supabase) {
            void supabase
              .from('pt_weekly_records')
              .upsert([mapPtRecordToRow(newRecord)], {
                onConflict: 'week_id,member_id',
              });
          }
        }
      }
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
    for (const key of Array.from(this.pendingLogUpserts.keys())) {
      if (key.endsWith(`::${memberId}`)) {
        this.pendingLogUpserts.delete(key);
      }
    }
    writeStorageValue(STORAGE_KEYS.LOGS, nextLogs);
    writeStorageValue(STORAGE_KEYS.PT_RECORDS, nextPtRecords);
    writeStorageValue(STORAGE_KEYS.LEARNING_HONORS, nextLearningHonors);

    if (supabase) {
      void supabase
        .from('members')
        .delete()
        .eq('id', memberId)
        .then(({ error }) => {
          if (error) {
            console.warn('[Supabase] Lỗi xóa thành viên:', error.message);
          }
        });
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
      for (const [k, pending] of this.pendingLogUpserts.entries()) {
        if (
          dateSet.has(pending.date) &&
          pending.weekNumber !== normalized.weekNumber
        ) {
          this.pendingLogUpserts.set(k, {
            ...pending,
            weekNumber: normalized.weekNumber,
          });
        }
      }
    }

    if (supabase) {
      const client = supabase;
      void client
        .from('weeks')
        .upsert([mapWeekToRow(normalized)], { onConflict: 'week_number' })
        .then(({ error }) => {
          if (error) {
            console.warn('[Supabase] Lỗi lưu tuần học:', error.message);
            return;
          }
          if (sortedDates.length > 0) {
            void client
              .from('daily_logs')
              .update({ week_number: normalized.weekNumber })
              .in('log_date', sortedDates);
          }
        });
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
      // 1. Giải cứu trước các bản ghi daily_logs đang mang week_number cũ nhưng ngày học thuộc về tuần khác còn lại
      const rescueDatesByTargetWeek = new Map<number, string[]>();
      for (const l of this.getLogs()) {
        if (l.weekNumber !== weekNumber) continue;
        const rightfulOwner = remainingOwnerByDate.get(l.date);
        if (rightfulOwner !== undefined && rightfulOwner !== weekNumber) {
          const list = rescueDatesByTargetWeek.get(rightfulOwner) ?? [];
          if (!list.includes(l.date)) {
            list.push(l.date);
          }
          rescueDatesByTargetWeek.set(rightfulOwner, list);
        }
      }
      for (const [ownerWeekNum, datesToRescue] of rescueDatesByTargetWeek) {
        const { error: rescueErr } = await supabase
          .from('daily_logs')
          .update({ week_number: ownerWeekNum })
          .eq('week_number', weekNumber)
          .in('log_date', datesToRescue);
        if (rescueErr) {
          throw new Error(rescueErr.message);
        }
      }

      // 2. Xóa các bản ghi thuộc các ngày học độc quyền của tuần bị xóa (phòng trường hợp lệch week_number cũ)
      if (exclusiveDeletedDates.length > 0) {
        const { error: cleanDatesErr } = await supabase
          .from('daily_logs')
          .delete()
          .in('log_date', exclusiveDeletedDates);
        if (cleanDatesErr) {
          throw new Error(cleanDatesErr.message);
        }
      }

      // 3. Xóa tuần trên Supabase (ON DELETE CASCADE tự dọn daily_logs, group_notes, learning_honors còn lại của week_number)
      const { error } = await supabase
        .from('weeks')
        .delete()
        .eq('week_number', weekNumber);
      if (error) {
        throw new Error(error.message);
      }
    }

    writeStorageValue(STORAGE_KEYS.WEEKS, nextWeeks);

    for (const [key, pending] of Array.from(this.pendingLogUpserts.entries())) {
      const rightfulOwner = remainingOwnerByDate.get(pending.date);
      if (rightfulOwner !== undefined) {
        if (pending.weekNumber === weekNumber) {
          this.pendingLogUpserts.set(key, {
            ...pending,
            weekNumber: rightfulOwner,
          });
        }
      } else if (
        pending.weekNumber === weekNumber ||
        exclusiveDeletedDateSet.has(pending.date)
      ) {
        this.pendingLogUpserts.delete(key);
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

  upsertLog(log: DailyLog): DailyLog[] {
    return this.upsertLogsBatch([log]);
  }

  upsertLogsBatch(logsToUpsert: DailyLog[]): DailyLog[] {
    if (logsToUpsert.length === 0) {
      return this.getLogs();
    }

    const { logs: current, indexMap } = this.ensureLogsCache();
    const next = [...current];
    const now = Date.now();

    for (const incoming of logsToUpsert) {
      const key = `${incoming.date}::${incoming.memberId}`;
      const normalizedId =
        incoming.id || `log-${incoming.date}-${incoming.memberId}`;
      const record: DailyLog = {
        ...incoming,
        id: normalizedId,
      };

      const existingIdx = indexMap.get(key);
      if (existingIdx !== undefined) {
        next[existingIdx] = record;
      } else {
        indexMap.set(key, next.length);
        next.push(record);
      }

      this.recentLocalLogTs.set(key, now);
      if (supabase) {
        this.pendingLogUpserts.set(key, record);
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

    // Khi đã cấu hình Supabase: truy vấn trực tiếp bảng app_accounts trên Supabase
    if (supabase) {
      const { data, error } = await supabase
        .from('app_accounts')
        .select('*')
        .ilike('username', normalizedUsername)
        .eq('password', password)
        .maybeSingle();

      if (error) {
        console.error(
          '[Supabase] Lỗi truy vấn bảng app_accounts khi đăng nhập:',
          error.message
        );
        return null;
      }

      if (!data) {
        return null;
      }

      const matchedAccount = mapRowToAccount(data as AccountRow);

      // Đồng bộ lại tài khoản vào bộ nhớ đệm cục bộ để UI nhất quán
      const currentAccounts = this.getAccounts();
      const updatedAccounts = currentAccounts.some(
        (acc) =>
          acc.id === matchedAccount.id ||
          acc.username.toLowerCase() === matchedAccount.username.toLowerCase()
      )
        ? currentAccounts.map((acc) =>
            acc.id === matchedAccount.id ||
            acc.username.toLowerCase() === matchedAccount.username.toLowerCase()
              ? matchedAccount
              : acc
          )
        : [...currentAccounts, matchedAccount];

      writeStorageValue(STORAGE_KEYS.ACCOUNTS, updatedAccounts);
      this.setAuthSession(matchedAccount);
      return matchedAccount;
    }

    // Chỉ fallback về tài khoản mặc định khi chưa cấu hình Supabase
    const accounts = this.getAccounts();
    const matched = accounts.find(
      (acc) =>
        acc.username.toLowerCase() === normalizedUsername &&
        acc.password === password
    );
    if (matched) {
      this.setAuthSession(matched);
      return { ...matched };
    }
    return null;
  }

  async updateAccountDetails(
    accountId: string,
    updates: { displayName: string; password: string }
  ): Promise<UserAccount[]> {
    const current = this.getAccounts();
    const targetAccount = current.find(
      (acc) =>
        acc.id === accountId ||
        acc.username.toLowerCase() === accountId.toLowerCase()
    );

    const nextDisplayName =
      updates.displayName.trim() || targetAccount?.displayName || '';
    const nextPassword = updates.password.trim();

    let next = current.map((acc) =>
      acc.id === accountId ||
      (targetAccount &&
        acc.username.toLowerCase() === targetAccount.username.toLowerCase())
        ? {
            ...acc,
            displayName: nextDisplayName,
            password: nextPassword,
          }
        : acc
    );

    if (supabase && targetAccount) {
      let { data: updatedByUsername, error: usernameError } = await supabase
        .from('app_accounts')
        .update({
          name: nextDisplayName,
          password: nextPassword,
        })
        .ilike('username', targetAccount.username)
        .select('*');

      // Fallback nếu bảng sử dụng tên cột display_name thay vì name
      if (usernameError) {
        const fallbackRes = await supabase
          .from('app_accounts')
          .update({
            display_name: nextDisplayName,
            password: nextPassword,
          })
          .ilike('username', targetAccount.username)
          .select('*');
        updatedByUsername = fallbackRes.data;
        usernameError = fallbackRes.error;
      }

      if (usernameError) {
        console.error(
          '[Supabase] Lỗi cập nhật thông tin tài khoản trên bảng app_accounts:',
          usernameError.message
        );
        throw new Error(usernameError.message);
      }

      if (!updatedByUsername || updatedByUsername.length === 0) {
        let { data: updatedById, error: idError } = await supabase
          .from('app_accounts')
          .update({
            name: nextDisplayName,
            password: nextPassword,
          })
          .eq('id', targetAccount.id)
          .select('*');

        if (idError) {
          const fallbackIdRes = await supabase
            .from('app_accounts')
            .update({
              display_name: nextDisplayName,
              password: nextPassword,
            })
            .eq('id', targetAccount.id)
            .select('*');
          updatedById = fallbackIdRes.data;
          idError = fallbackIdRes.error;
        }

        if (idError) {
          console.error(
            '[Supabase] Lỗi cập nhật thông tin tài khoản theo id trên bảng app_accounts:',
            idError.message
          );
          throw new Error(idError.message);
        }

        if (updatedById && updatedById.length > 0) {
          const mapped = mapRowToAccount(updatedById[0] as AccountRow);
          next = next.map((acc) =>
            acc.username.toLowerCase() === mapped.username.toLowerCase()
              ? mapped
              : acc
          );
        }
      } else {
        const mapped = mapRowToAccount(updatedByUsername[0] as AccountRow);
        next = next.map((acc) =>
          acc.username.toLowerCase() === mapped.username.toLowerCase()
            ? mapped
            : acc
        );
      }
    }

    writeStorageValue(STORAGE_KEYS.ACCOUNTS, next);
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
      password: newPassword,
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

    const current = this.getAccounts();
    if (
      current.some(
        (acc) => acc.username.toLowerCase() === usernameClean
      )
    ) {
      throw new Error(`Tên đăng nhập "${usernameClean}" đã tồn tại.`);
    }

    const dbRole = isGroup ? 'group_officer' : normalizedRole;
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

    if (supabase) {
      let { data, error } = await supabase
        .from('app_accounts')
        .insert([
          {
            username: usernameClean,
            password: passwordClean,
            name: displayNameClean,
            role: isGroup ? 'group' : normalizedRole,
            group_id: numericGroupId,
          },
        ])
        .select('*')
        .maybeSingle();

      if (error) {
        const fallbackInsert = await supabase
          .from('app_accounts')
          .insert([
            {
              id: newAccount.id,
              username: usernameClean,
              password: passwordClean,
              name: displayNameClean,
              role: dbRole,
              group_id: assignedGroup,
            },
          ])
          .select('*')
          .maybeSingle();
        data = fallbackInsert.data;
        error = fallbackInsert.error;
      }

      if (error) {
        throw new Error(error.message);
      }

      const mapped = data ? mapRowToAccount(data as AccountRow) : newAccount;
      const next = [...current, mapped];
      writeStorageValue(STORAGE_KEYS.ACCOUNTS, next);
      return next;
    }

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
      const { error } = await supabase
        .from('app_accounts')
        .delete()
        .ilike('username', target.username);
      if (error) {
        throw new Error(error.message);
      }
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
          parsed.username.trim().length > 0 &&
          typeof parsed.password === 'string'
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
            accountId: String(parsed.accountId || usernameTrimmed),
            username: usernameTrimmed,
            password: parsed.password,
            displayName: parsed.displayName || parsed.name || usernameTrimmed,
            role,
            group_id: numericGroupId,
            groupId: numericGroupId,
            assignedGroup,
          };
        }
      }

      const legacyAccountId = window.localStorage.getItem(
        STORAGE_KEYS.AUTH_ACCOUNT_ID
      );
      const legacyPassword = window.localStorage.getItem(
        STORAGE_KEYS.AUTH_PASSWORD
      );
      if (legacyAccountId && legacyAccountId.trim().length > 0) {
        const cachedAccounts = this.getAccounts();
        const matched = cachedAccounts.find(
          (a) =>
            a.id === legacyAccountId ||
            a.username.toLowerCase() === legacyAccountId.toLowerCase()
        );
        if (matched) {
          return {
            accountId: matched.id,
            username: matched.username,
            password: legacyPassword ?? matched.password,
            displayName: matched.displayName,
            role: matched.role,
            group_id: matched.group_id,
            groupId: matched.group_id,
            assignedGroup: matched.assignedGroup,
          };
        }
      }
      return null;
    } catch {
      return null;
    }
  }

  setAuthSession(account: UserAccount | null): void {
    try {
      if (account) {
        const normalized = mapRowToAccount({
          id: account.id,
          username: account.username,
          password: account.password,
          displayName: account.displayName,
          role: account.role,
          group_id:
            account.group_id ?? account.groupId ?? account.assignedGroup,
          assignedGroup: account.assignedGroup,
        });
        const session: AuthSession = {
          accountId: normalized.id,
          username: normalized.username,
          password: normalized.password,
          displayName: normalized.displayName,
          role: normalized.role,
          group_id: normalized.group_id,
          groupId: normalized.group_id,
          assignedGroup: normalized.assignedGroup,
        };
        window.localStorage.setItem(
          STORAGE_KEYS.AUTH_ACCOUNT_ID,
          normalized.id
        );
        window.localStorage.setItem(
          STORAGE_KEYS.AUTH_PASSWORD,
          normalized.password
        );
        window.localStorage.setItem(
          STORAGE_KEYS.AUTH_SESSION,
          JSON.stringify(session)
        );
      } else {
        window.localStorage.removeItem(STORAGE_KEYS.AUTH_ACCOUNT_ID);
        window.localStorage.removeItem(STORAGE_KEYS.AUTH_PASSWORD);
        window.localStorage.removeItem(STORAGE_KEYS.AUTH_SESSION);
      }
    } catch (error) {
      console.error('Không thể cập nhật phiên đăng nhập:', error);
    }
  }

  getLoggedInAccount(): UserAccount | null {
    const session = this.getAuthSession();
    if (!session) return null;

    const accounts = this.getAccounts();
    const matched = accounts.find(
      (a) =>
        a.username.toLowerCase() === session.username.toLowerCase() ||
        a.id === session.accountId
    );
    if (matched) {
      return mapRowToAccount({
        id: matched.id,
        username: matched.username,
        password: matched.password,
        displayName: matched.displayName,
        role: matched.role || session.role,
        group_id:
          matched.group_id ??
          matched.groupId ??
          matched.assignedGroup ??
          session.group_id ??
          session.assignedGroup,
      });
    }

    return mapRowToAccount({
      id: session.accountId,
      username: session.username,
      password: session.password,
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
      try {
        const { data, error } = await supabase
          .from('app_accounts')
          .select('*')
          .ilike('username', session.username)
          .maybeSingle();

        if (error) {
          return { isValid: true, passwordChanged: false, account: null };
        }

        if (!data) {
          return { isValid: false, passwordChanged: true, account: null };
        }

        const remoteAccount = mapRowToAccount(data as AccountRow);

        // Cập nhật tên hiển thị & dữ liệu mới nhất vào local cache
        const currentAccounts = this.getAccounts();
        const updatedAccounts = currentAccounts.map((acc) =>
          acc.username.toLowerCase() === remoteAccount.username.toLowerCase() ||
          acc.id === remoteAccount.id
            ? remoteAccount
            : acc
        );
        writeStorageValue(STORAGE_KEYS.ACCOUNTS, updatedAccounts);

        if (remoteAccount.password !== session.password) {
          return {
            isValid: false,
            passwordChanged: true,
            account: remoteAccount,
          };
        }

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
    if (!localAccount || localAccount.password !== session.password) {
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
      void supabase
        .from('app_settings')
        .upsert([mapUiSettingsToRow(clean)], { onConflict: 'id' })
        .then(({ error }) => {
          if (error) {
            console.warn('[Supabase] Lỗi lưu cấu hình giao diện:', error.message);
          }
        });
    }

    return clean;
  }

  async savePtSystemSettings(settings: {
    cohortName: string;
    gameshowUrl: string;
  }): Promise<UiSettings> {
    const current = this.getUiSettings();
    const next: UiSettings = {
      ...current,
      cohortName: settings.cohortName.trim() || DEFAULT_UI_SETTINGS.cohortName,
      gameshowUrl: settings.gameshowUrl.trim(),
    };
    writeStorageValue(STORAGE_KEYS.UI_SETTINGS, next);

    if (supabase) {
      const activeSession = this.getAuthSession();
      if (!activeSession) {
        throw new Error('Cần đăng nhập Quản trị viên để lưu cài đặt.');
      }
      const { error } = await supabase.rpc('save_pt_settings', {
        p_username: activeSession.username,
        p_password: activeSession.password,
        p_cohort_name: next.cohortName,
        p_gameshow_url: next.gameshowUrl,
      });

      if (error) {
        // Fallback nếu DB chưa chạy migration tạo RPC save_pt_settings
        const { error: directErr } = await supabase
          .from('app_settings')
          .update({
            cohort_name: next.cohortName,
            gameshow_url: next.gameshowUrl,
          })
          .eq('id', 'default');
        if (directErr) {
          throw new Error(directErr.message);
        }
      }
    }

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
      void supabase
        .from('group_notes')
        .upsert(
          [
            {
              week_number: weekNumber,
              group_code: group,
              content: note,
            },
          ],
          { onConflict: 'week_number,group_code' }
        )
        .then(({ error }) => {
          if (error) {
            console.warn('[Supabase] Lỗi lưu ghi chú trình bày nhóm:', error.message);
          }
        });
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
      const { data: weekRow, error: weekError } = await supabase
        .from('pt_weeks')
        .insert([mapPtWeekToRow(createdWeek)])
        .select('*')
        .single();
      if (weekError) {
        throw new Error(weekError.message);
      }
      if (weekRow) {
        finalWeek = mapRowToPtWeek(weekRow as PtWeekRow);
      }
    }

    const nextWeeks = normalizePtWeekOrder([...currentWeeks, finalWeek]);
    writeStorageValue(STORAGE_KEYS.PT_WEEKS, nextWeeks);

    // Khởi tạo sẵn pt_weekly_records cho toàn bộ thành viên is_active = true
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
      status: 'Chưa đạt',
      note: '',
      isNominated: false,
      nominationStatus: 'none',
      updatedAt: nowIso,
    }));

    let persistedRecords = newRecords;
    if (supabase && newRecords.length > 0) {
      const { data: insertedRows, error: recError } = await supabase
        .from('pt_weekly_records')
        .upsert(
          newRecords.map((r) => mapPtRecordToRow(r)),
          { onConflict: 'week_id,member_id' }
        )
        .select('*');
      if (recError) {
        throw new Error(recError.message);
      }
      if (Array.isArray(insertedRows)) {
        persistedRecords = (insertedRows as PtWeeklyRecordRow[]).map(
          mapRowToPtRecord
        );
      }
    }

    const existingRecords = this.getPtRecords().filter(
      (r) => r.weekId !== finalWeek.id
    );
    const nextRecords = [...existingRecords, ...persistedRecords];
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
      const { error } = await supabase
        .from('pt_weeks')
        .update({
          week_number: normalized.weekNumber,
          title: normalized.title,
          start_date: normalized.startDate,
          end_date: normalized.endDate,
        })
        .eq('id', normalized.id);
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
      const { error } = await supabase
        .from('pt_weeks')
        .delete()
        .eq('id', weekId);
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
      status: 'Chưa đạt',
      note: '',
      isNominated: false,
      nominationStatus: 'none',
      updatedAt: nowIso,
    }));

    let inserted = newRecords;
    if (supabase) {
      const { data, error } = await supabase
        .from('pt_weekly_records')
        .upsert(
          newRecords.map((r) => mapPtRecordToRow(r)),
          { onConflict: 'week_id,member_id' }
        )
        .select('*');
      if (error) {
        throw new Error(error.message);
      }
      if (Array.isArray(data)) {
        inserted = (data as PtWeeklyRecordRow[]).map(mapRowToPtRecord);
      }
    }

    const nextRecords = [...currentRecords, ...inserted];
    writeStorageValue(STORAGE_KEYS.PT_RECORDS, nextRecords);
    return {
      ptRecords: nextRecords,
      addedCount: inserted.length,
    };
  }

  async upsertPtWeeklyRecord(
    record: PtWeeklyRecord,
    actorRole: AuthLevel
  ): Promise<PtWeeklyRecord[]> {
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
    this.recentLocalPtTs.set(
      `${normalized.weekId}::${normalized.memberId}`,
      Date.now()
    );

    if (supabase) {
      const { data, error } = await supabase
        .from('pt_weekly_records')
        .upsert([mapPtRecordToRow(normalized, actorRole)], {
          onConflict: 'week_id,member_id',
        })
        .select('*')
        .maybeSingle();

      if (error) {
        console.warn('[Supabase] Lỗi lưu bản ghi Thể Chất:', error.message);
        throw new Error(error.message);
      }

      if (data) {
        const persisted = mapRowToPtRecord(data as PtWeeklyRecordRow);
        const synced = optimistic.map((r) =>
          r.weekId === persisted.weekId && r.memberId === persisted.memberId
            ? persisted
            : r
        );
        writeStorageValue(STORAGE_KEYS.PT_RECORDS, synced);
        return synced;
      }
    }

    return optimistic;
  }

  async deletePtWeeklyRecord(
    weekId: string,
    memberId: string
  ): Promise<PtWeeklyRecord[]> {
    if (supabase) {
      const { error } = await supabase
        .from('pt_weekly_records')
        .delete()
        .eq('week_id', weekId)
        .eq('member_id', memberId);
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
      const { data, error } = await supabase
        .from('learning_honors')
        .upsert(
          [
            {
              id: record.id,
              week_number: record.weekNumber,
              member_id: record.memberId,
              is_nominated: record.isNominated,
              nomination_status: record.nominationStatus,
              reason: record.reason,
              updated_by_role: actorRole,
              updated_at: record.updatedAt,
            },
          ],
          { onConflict: 'week_number,member_id' }
        )
        .select('*')
        .maybeSingle();

      if (error) {
        console.warn('[Supabase] Lỗi lưu vinh danh học tập:', error.message);
        throw new Error(error.message);
      }

      if (data) {
        const persisted = mapRowToLearningHonor(data as LearningHonorRow);
        const synced = optimistic.map((r) =>
          r.weekNumber === persisted.weekNumber &&
          r.memberId === persisted.memberId
            ? persisted
            : r
        );
        writeStorageValue(STORAGE_KEYS.LEARNING_HONORS, synced);
        return synced;
      }
    }

    return optimistic;
  }
}

export const dataService: ILearningDataService =
  new HybridLearningDataService();
