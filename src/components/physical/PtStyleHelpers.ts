import { getGroupNumber, GroupId, PtEvaluationStatus } from '../../types';

const PT_LEFT_BORDERS = [
  'border-l-[3px] border-l-teal-500',
  'border-l-[3px] border-l-sky-500',
  'border-l-[3px] border-l-amber-500',
  'border-l-[3px] border-l-indigo-500',
  'border-l-[3px] border-l-emerald-500',
  'border-l-[3px] border-l-rose-500',
  'border-l-[3px] border-l-orange-500',
];

const PT_ACCENT_BGS = [
  'bg-teal-500',
  'bg-sky-500',
  'bg-amber-500',
  'bg-indigo-500',
  'bg-emerald-500',
  'bg-rose-500',
  'bg-orange-500',
];

const PT_PILLS = [
  'bg-teal-50 text-teal-800 border-teal-200',
  'bg-sky-50 text-sky-800 border-sky-200',
  'bg-amber-50 text-amber-800 border-amber-200',
  'bg-indigo-50 text-indigo-800 border-indigo-200',
  'bg-emerald-50 text-emerald-800 border-emerald-200',
  'bg-rose-50 text-rose-800 border-rose-200',
  'bg-orange-50 text-orange-800 border-orange-200',
];

function getPaletteIndex(groupId: GroupId): number {
  const num = getGroupNumber(groupId);
  return num >= 1 && num < 9999 ? (num - 1) % PT_LEFT_BORDERS.length : 0;
}

export function getPtGroupLeftBorder(groupId: GroupId): string {
  return PT_LEFT_BORDERS[getPaletteIndex(groupId)];
}

export function getPtGroupAccentBg(groupId: GroupId): string {
  return PT_ACCENT_BGS[getPaletteIndex(groupId)];
}

export function getPtGroupPill(groupId: GroupId): string {
  return PT_PILLS[getPaletteIndex(groupId)];
}

export const PT_GROUP_LEFT_BORDER: Record<GroupId, string> = {
  G1: PT_LEFT_BORDERS[0],
  G2: PT_LEFT_BORDERS[1],
  G3: PT_LEFT_BORDERS[2],
  G4: PT_LEFT_BORDERS[3],
};

export const PT_GROUP_ACCENT_BG: Record<GroupId, string> = {
  G1: PT_ACCENT_BGS[0],
  G2: PT_ACCENT_BGS[1],
  G3: PT_ACCENT_BGS[2],
  G4: PT_ACCENT_BGS[3],
};

export const PT_GROUP_PILL: Record<GroupId, string> = {
  G1: PT_PILLS[0],
  G2: PT_PILLS[1],
  G3: PT_PILLS[2],
  G4: PT_PILLS[3],
};

export function getPtStatusPillClass(status: PtEvaluationStatus): string {
  switch (status) {
    case 'Đạt':
      return 'bg-emerald-50 text-emerald-800 border-emerald-300';
    case 'Chưa đạt':
      return 'bg-rose-50 text-rose-800 border-rose-300';
    case 'Xin phép':
    case 'Bệnh':
    case 'Chấn thương':
      return 'bg-amber-50 text-amber-800 border-amber-300';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-300';
  }
}
