export type GroupId = string;

export type MemberRole =
  | 'Trưởng ban học tập'
  | 'Ban học tập'
  | 'Trưởng nhóm'
  | 'Phó nhóm'
  | 'Thành viên';

export type MemberStatus = 'active' | 'inactive';

export type AttendanceStatus =
  | 'Đúng giờ'
  | 'Muộn'
  | 'Vắng CP'
  | 'Vắng'
  | 'Chưa chấm';

export type HomeworkStatus =
  | 'Đúng hạn'
  | 'Muộn'
  | 'Muộn CP'
  | 'Chưa nộp'
  | 'Không nộp'
  | 'Chưa chấm';

export type CameraStatus = 'Có' | 'Không' | 'Chưa chấm';

export type AppModule = 'learning' | 'physical';

export type PtSubTabId = 'tracker' | 'members' | 'settings';

export type AccountRole =
  | 'admin'
  | 'banhoctap'
  | 'banthechat'
  | 'group'
  | 'group_officer';

export type AuthLevel =
  | 'guest'
  | 'group'
  | 'group_officer'
  | 'banhoctap'
  | 'banthechat'
  | 'admin';

export interface UserAccount {
  id: string;
  username: string;
  password: string;
  displayName: string;
  role: AccountRole;
  group_id: number | null;
  groupId?: number | string | null;
  assignedGroup: GroupId | null;
}

export function isValidGroupId(raw: unknown): raw is GroupId {
  return (
    typeof raw === 'string' && /^G[1-9]\d*$/.test(raw.trim().toUpperCase())
  );
}

export function getGroupNumber(groupId: GroupId): number {
  const match = /^G(\d+)$/i.exec(String(groupId ?? '').trim());
  return match ? Number(match[1]) : 9999;
}

export function normalizeGroupId(
  raw: unknown,
  fallbackUsername?: string | null
): GroupId | null {
  const candidates: string[] = [];
  if (raw !== undefined && raw !== null && String(raw).trim().length > 0) {
    candidates.push(String(raw).trim());
  }
  if (fallbackUsername && fallbackUsername.trim().length > 0) {
    candidates.push(fallbackUsername.trim());
  }

  for (const val of candidates) {
    const upper = val.toUpperCase();
    if (/^G[1-9]\d*$/.test(upper)) return upper;
    if (/^[1-9]\d*$/.test(upper)) return `G${Number(upper)}`;

    const match = val.match(/(?:^|g|nhom|nhóm|group)\s*([1-9]\d*)$/i);
    if (match) {
      return `G${Number(match[1])}`;
    }
  }

  return null;
}

export function sortGroupIds(ids: Iterable<GroupId>): GroupId[] {
  const unique = new Set<GroupId>();
  for (const id of ids) {
    const norm = normalizeGroupId(id);
    if (norm) unique.add(norm);
  }
  return Array.from(unique).sort(
    (a, b) => getGroupNumber(a) - getGroupNumber(b)
  );
}

export function getGroupIds(
  groupNames?: Record<string, string>,
  extraGroups?: Iterable<GroupId>
): GroupId[] {
  const collected: GroupId[] = [];
  if (groupNames && typeof groupNames === 'object') {
    for (const key of Object.keys(groupNames)) {
      const norm = normalizeGroupId(key);
      if (norm) collected.push(norm);
    }
  }
  if (extraGroups) {
    for (const g of extraGroups) {
      const norm = normalizeGroupId(g);
      if (norm) collected.push(norm);
    }
  }
  const sorted = sortGroupIds(collected);
  return sorted.length > 0 ? sorted : [...DEFAULT_GROUPS];
}

export function getNextGroupId(
  groupNames?: Record<string, string>,
  extraGroups?: Iterable<GroupId>
): GroupId {
  const existing = getGroupIds(groupNames, extraGroups);
  const maxNum = existing.reduce((max, id) => {
    const n = getGroupNumber(id);
    return n < 9999 ? Math.max(max, n) : max;
  }, 0);
  return `G${maxNum + 1}`;
}

export function getGroupSheetName(groupId: GroupId): string {
  const num = getGroupNumber(groupId);
  return num < 9999 ? `Nhom_${num}` : `Nhom_${groupId}`;
}

export function getGroupGridColsClass(count: number): string {
  if (count <= 1) return 'grid-cols-1 max-w-md';
  if (count === 2) return 'grid-cols-1 sm:grid-cols-2';
  if (count === 3) return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';
  if (count === 4) return 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4';
  return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4';
}

export function normalizeNumericGroupId(
  raw: unknown,
  fallbackUsername?: string | null
): number | null {
  const groupCode = normalizeGroupId(raw, fallbackUsername);
  if (!groupCode) return null;
  const num = getGroupNumber(groupCode);
  return num >= 1 && num < 9999 ? num : null;
}

export function normalizeAccountRole(
  rawRole: unknown,
  fallbackUsername?: string | null
): AccountRole {
  const r = String(rawRole ?? '')
    .trim()
    .toLowerCase();
  if (r === 'admin') return 'admin';
  if (r === 'banhoctap' || r === 'bht') return 'banhoctap';
  if (
    r === 'banthechat' ||
    r === 'btc' ||
    r === 'physical_committee' ||
    r === 'physical_officer'
  ) {
    return 'banthechat';
  }
  if (r === 'group' || r === 'group_officer') return 'group';

  const u = String(fallbackUsername ?? '')
    .trim()
    .toLowerCase();
  if (u === 'admin') return 'admin';
  if (u === 'banhoctap') return 'banhoctap';
  if (u === 'banthechat') return 'banthechat';
  return 'group';
}

export interface UiSettings {
  appName: string;
  appSubtitle: string;
  groupNames: Record<GroupId, string>;
  showGroupSummary: boolean;
  showPercentage: boolean;
  allowGroupOfficerViewOtherGroups: boolean;
  showLearningPrevHonors: boolean;
  showPhysicalPrevHonors: boolean;
  cohortName: string;
  gameshowUrl: string;
}

export const DEFAULT_UI_SETTINGS: UiSettings = {
  appName: 'Lớp Nhân Sinh',
  appSubtitle: 'Quản lý học tập & rèn luyện',
  groupNames: {
    G1: 'Nhóm 1',
    G2: 'Nhóm 2',
    G3: 'Nhóm 3',
  },
  showGroupSummary: true,
  showPercentage: false,
  allowGroupOfficerViewOtherGroups: true,
  showLearningPrevHonors: true,
  showPhysicalPrevHonors: true,
  cohortName: 'Nhân Sinh',
  gameshowUrl: '',
};

export type CheckInSessionMode = 'morning' | 'evening';

export type DailyLogWriteScope = 'morning' | 'evening' | 'full';

export type FinalGoal = '' | '5km' | '10km' | '15km' | '21km';

export const FINAL_GOAL_OPTIONS: FinalGoal[] = [
  '',
  '5km',
  '10km',
  '15km',
  '21km',
];

export interface Member {
  id: string;
  stt: number;
  fullName: string;
  group: GroupId;
  role: MemberRole;
  status: MemberStatus;
  joinedDate: string; // YYYY-MM-DD
  inactiveDate?: string; // YYYY-MM-DD (khi status === 'inactive')
  finalGoal?: FinalGoal;
  isActive?: boolean;
  avatarUrl?: string; // Ảnh đại diện vui nhộn (data URL / URL / 'preset:<key>')
}

export interface DailyLog {
  id: string;
  date: string; // YYYY-MM-DD
  weekNumber: number;
  memberId: string;
  attendance: AttendanceStatus;
  homework: HomeworkStatus;
  camera: CameraStatus;
  morningNote: string; // Ghi chú buổi sáng (lý do/số phút muộn, vắng, tắt cam)
  homeworkFeedback: string; // Nhận xét & đánh giá bài theo cảm xúc -> đổ sang Điểm Sáng
  generalNote: string; // Ghi chú thông thường khách quan
}

export interface WeekConfig {
  weekNumber: number;
  label: string;
  topic: string;
  startDate: string;
  endDate: string;
  studyDates: string[];
}

export type GroupPresentationNoteMap = Record<string, string>; // key: `${weekNumber}::${groupId}`

export type TabId = 'dashboard' | 'summary' | 'checkin' | 'insights' | 'admin';

export const DEFAULT_GROUPS: GroupId[] = ['G1', 'G2', 'G3'];
export const GROUPS: GroupId[] = DEFAULT_GROUPS;

export interface GroupVisualMeta {
  id: GroupId;
  name: string;
  shortName: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  accentBar: string;
  borderLeft: string;
  borderTop: string;
  softPanel: string;
}

const GROUP_VISUAL_PALETTE: Array<Omit<GroupVisualMeta, 'id' | 'name' | 'shortName'>> = [
  {
    badgeBg: 'bg-emerald-50',
    badgeText: 'text-emerald-800',
    badgeBorder: 'border-emerald-200',
    accentBar: 'bg-emerald-500',
    borderLeft: 'border-l-emerald-500',
    borderTop: 'border-t-[3px] border-t-emerald-500',
    softPanel: 'bg-emerald-50/60 border-emerald-200/80',
  },
  {
    badgeBg: 'bg-sky-50',
    badgeText: 'text-sky-800',
    badgeBorder: 'border-sky-200',
    accentBar: 'bg-sky-500',
    borderLeft: 'border-l-sky-500',
    borderTop: 'border-t-[3px] border-t-sky-500',
    softPanel: 'bg-sky-50/60 border-sky-200/80',
  },
  {
    badgeBg: 'bg-amber-50',
    badgeText: 'text-amber-800',
    badgeBorder: 'border-amber-200',
    accentBar: 'bg-amber-500',
    borderLeft: 'border-l-amber-500',
    borderTop: 'border-t-[3px] border-t-amber-500',
    softPanel: 'bg-amber-50/60 border-amber-200/80',
  },
  {
    badgeBg: 'bg-indigo-50',
    badgeText: 'text-indigo-800',
    badgeBorder: 'border-indigo-200',
    accentBar: 'bg-indigo-500',
    borderLeft: 'border-l-indigo-500',
    borderTop: 'border-t-[3px] border-t-indigo-500',
    softPanel: 'bg-indigo-50/60 border-indigo-200/80',
  },
  {
    badgeBg: 'bg-teal-50',
    badgeText: 'text-teal-800',
    badgeBorder: 'border-teal-200',
    accentBar: 'bg-teal-500',
    borderLeft: 'border-l-teal-500',
    borderTop: 'border-t-[3px] border-t-teal-500',
    softPanel: 'bg-teal-50/60 border-teal-200/80',
  },
  {
    badgeBg: 'bg-rose-50',
    badgeText: 'text-rose-800',
    badgeBorder: 'border-rose-200',
    accentBar: 'bg-rose-500',
    borderLeft: 'border-l-rose-500',
    borderTop: 'border-t-[3px] border-t-rose-500',
    softPanel: 'bg-rose-50/60 border-rose-200/80',
  },
  {
    badgeBg: 'bg-orange-50',
    badgeText: 'text-orange-800',
    badgeBorder: 'border-orange-200',
    accentBar: 'bg-orange-500',
    borderLeft: 'border-l-orange-500',
    borderTop: 'border-t-[3px] border-t-orange-500',
    softPanel: 'bg-orange-50/60 border-orange-200/80',
  },
];

export function getGroupVisualMeta(groupId: GroupId): GroupVisualMeta {
  const num = getGroupNumber(groupId);
  const idx =
    num >= 1 && num < 9999 ? (num - 1) % GROUP_VISUAL_PALETTE.length : 0;
  const palette = GROUP_VISUAL_PALETTE[idx];
  return {
    id: groupId,
    name: num < 9999 ? `Nhóm ${num}` : groupId,
    shortName: groupId,
    ...palette,
  };
}

export const GROUP_META: Record<GroupId, GroupVisualMeta> = {
  G1: getGroupVisualMeta('G1'),
  G2: getGroupVisualMeta('G2'),
  G3: getGroupVisualMeta('G3'),
  G4: getGroupVisualMeta('G4'),
};

export function getGroupDisplayName(
  groupId: GroupId,
  groupNames?: Record<GroupId, string>
): string {
  const custom = groupNames?.[groupId]?.trim();
  if (custom && custom.length > 0) return custom;
  const num = getGroupNumber(groupId);
  return num < 9999 ? `Nhóm ${num}` : groupId;
}

export function getGroupPresentationNoteKey(
  weekNumber: number,
  group: GroupId
): string {
  return `${weekNumber}::${group}`;
}

export const ROLE_OPTIONS: MemberRole[] = [
  'Trưởng ban học tập',
  'Ban học tập',
  'Trưởng nhóm',
  'Phó nhóm',
  'Thành viên',
];

export type AttendanceButtonOption = Exclude<AttendanceStatus, 'Chưa chấm'>;
export type HomeworkButtonOption = Exclude<HomeworkStatus, 'Chưa chấm'>;
export type CameraButtonOption = Exclude<CameraStatus, 'Chưa chấm'>;

export const ATTENDANCE_OPTIONS: AttendanceButtonOption[] = [
  'Đúng giờ',
  'Muộn',
  'Vắng CP',
  'Vắng',
];

export const HOMEWORK_OPTIONS: HomeworkButtonOption[] = [
  'Đúng hạn',
  'Muộn',
  'Muộn CP',
  'Chưa nộp',
  'Không nộp',
];

export const CAMERA_OPTIONS: CameraButtonOption[] = ['Có', 'Không'];

// ============================================================================
// Ban Thể Chất (Rèn luyện thể chất)
// ============================================================================

export type PtSportType = 'run' | 'bike';

export type PtDayKey = 'd1' | 'd2' | 'd3' | 'd4' | 'd5' | 'd6' | 'd7';

export interface PtDayEntry {
  km: number;
  sport: PtSportType;
}

export type PtDailyLogs = Record<PtDayKey, PtDayEntry>;

export type PtEvaluationStatus =
  | 'Chưa chấm'
  | 'Đạt'
  | 'Chưa đạt'
  | 'Xin phép'
  | 'Bệnh'
  | 'Chấn thương';

export const PT_STATUS_OPTIONS: PtEvaluationStatus[] = [
  'Chưa chấm',
  'Đạt',
  'Chưa đạt',
  'Xin phép',
  'Bệnh',
  'Chấn thương',
];

export type PtNominationStatus = 'none' | 'pending' | 'approved' | 'rejected';

export interface PtRecordPatch {
  weekId: string;
  memberId: string;
  recordId?: string;
  patchDays?: Partial<Record<PtDayKey, PtDayEntry>>;
  status?: PtEvaluationStatus;
  note?: string;
  nominationStatus?: PtNominationStatus;
}

export interface LearningHonorRecord {
  id: string;
  weekNumber: number;
  memberId: string;
  isNominated: boolean;
  nominationStatus: PtNominationStatus;
  reason: string;
  updatedAt: string;
}

export interface PtWeek {
  id: string;
  weekNumber: number;
  title: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  createdAt?: string;
}

export interface PtWeeklyRecord {
  id: string;
  weekId: string;
  memberId: string;
  dailyLogs: PtDailyLogs;
  totalKm: number;
  status: PtEvaluationStatus;
  note: string;
  isNominated: boolean;
  nominationStatus: PtNominationStatus;
  updatedAt: string;
}

// ============================================================================
// Sao lưu & Khôi phục toàn bộ dữ liệu lớp (Độc quyền Quản trị viên)
// ============================================================================

export interface ClassBackupSnapshot {
  format: 'nhan-sinh-class-backup';
  version: 1;
  exportedAt: string;
  cohortName: string;
  counts: {
    members: number;
    weeks: number;
    dailyLogs: number;
    groupNotes: number;
    learningHonors: number;
    ptWeeks: number;
    ptRecords: number;
  };
  data: {
    members: Member[];
    weeks: WeekConfig[];
    dailyLogs: DailyLog[];
    groupNotes: GroupPresentationNoteMap;
    learningHonors: LearningHonorRecord[];
    ptWeeks: PtWeek[];
    ptRecords: PtWeeklyRecord[];
    uiSettings: UiSettings;
  };
}

export function isSafeHttpUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
