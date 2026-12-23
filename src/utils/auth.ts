import {
  AuthLevel,
  GroupId,
  normalizeAccountRole,
  normalizeGroupId,
  TabId,
  UserAccount,
} from '../types';

export function getAuthLevel(account: UserAccount | null): AuthLevel {
  if (!account) return 'guest';
  return normalizeAccountRole(account.role, account.username);
}

export function getAllowedTabs(
  level: AuthLevel,
  isLoggedIn = level !== 'guest'
): TabId[] {
  // Khách và Ban Thể Chất chỉ xem Báo Cáo Tuần (Read-Only) bên Tab Ban Học Tập
  if ((!isLoggedIn && level === 'guest') || level === 'banthechat') {
    return ['dashboard'];
  }
  if (level === 'admin' || level === 'banhoctap') {
    return ['dashboard', 'summary', 'checkin', 'insights', 'admin'];
  }
  // Tài khoản nhóm (nhom1-nhom4) mở Báo Cáo Tuần, Tổng Hợp (khóa danh sách cá nhân theo nhóm phụ trách), Sổ Theo Dõi Ngày và Quản Lý Lớp
  return ['dashboard', 'summary', 'checkin', 'admin'];
}

export function canManageAccounts(level: AuthLevel): boolean {
  return level === 'admin';
}

export function canAccessAllGroups(level: AuthLevel): boolean {
  return level === 'admin' || level === 'banhoctap';
}

export function canUsePresentationMode(level: AuthLevel): boolean {
  return level === 'admin' || level === 'banhoctap';
}

export function canViewIndividualDetails(level: AuthLevel): boolean {
  return level === 'admin' || level === 'banhoctap';
}

export function canApproveLearningHonor(level: AuthLevel): boolean {
  return level === 'admin' || level === 'banhoctap';
}

export function canDeleteLearningWeek(level: AuthLevel): boolean {
  return level === 'admin' || level === 'banhoctap';
}

export function canNominateLearningMember(
  level: AuthLevel,
  lockedGroup: GroupId | null,
  memberGroup: GroupId
): boolean {
  if (level === 'admin' || level === 'banhoctap') return true;
  if (level === 'group' || level === 'group_officer') {
    return lockedGroup === memberGroup;
  }
  return false;
}

export function getLockedGroup(account: UserAccount | null): GroupId | null {
  if (!account) return null;
  const role = normalizeAccountRole(account.role, account.username);
  if (role === 'admin' || role === 'banhoctap' || role === 'banthechat') {
    return null;
  }
  return normalizeGroupId(
    account.group_id ?? account.groupId ?? account.assignedGroup,
    account.username
  );
}

export function getAccountBadgeText(account: UserAccount | null): string {
  if (!account) return 'Học viên (Chế độ xem)';
  return account.displayName;
}

export function getRoleStandardLabel(account: UserAccount | null): string {
  if (!account) return 'Xem công khai';
  const level = getAuthLevel(account);
  switch (level) {
    case 'admin':
      return 'Quản trị viên';
    case 'banhoctap':
      return 'Ban Học Tập';
    case 'banthechat':
      return 'Ban Thể Chất';
    case 'group':
    case 'group_officer': {
      const grp = getLockedGroup(account);
      if (grp === 'G1') return 'Nhóm 1';
      if (grp === 'G2') return 'Nhóm 2';
      if (grp === 'G3') return 'Nhóm 3';
      if (grp === 'G4') return 'Nhóm 4';
      return 'Nhóm';
    }
    default:
      return 'Xem công khai';
  }
}

// ============================================================================
// Phân quyền Tab Ban Thể Chất
// ============================================================================

export function canManagePt(level: AuthLevel): boolean {
  return level === 'admin' || level === 'banthechat';
}

export function canDeletePtWeek(level: AuthLevel): boolean {
  return level === 'admin' || level === 'banthechat';
}

export function canManagePtSettings(level: AuthLevel): boolean {
  return level === 'admin' || level === 'banthechat';
}

export function canAccessPtManageTab(level: AuthLevel): boolean {
  return (
    level === 'admin' ||
    level === 'banthechat' ||
    level === 'group' ||
    level === 'group_officer'
  );
}

export function canSeeGameshowButton(level: AuthLevel): boolean {
  return level === 'admin' || level === 'banthechat';
}

export function canUsePtPresentation(level: AuthLevel): boolean {
  return level === 'admin' || level === 'banthechat';
}

export function canEditPtRow(
  level: AuthLevel,
  lockedGroup: GroupId | null,
  memberGroup: GroupId
): boolean {
  if (level === 'admin' || level === 'banthechat') return true;
  if (level === 'group' || level === 'group_officer') {
    return lockedGroup === memberGroup;
  }
  return false;
}
