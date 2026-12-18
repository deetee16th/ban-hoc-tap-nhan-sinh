import { GroupId, PtEvaluationStatus } from '../../types';

export const PT_GROUP_LEFT_BORDER: Record<GroupId, string> = {
  G1: 'border-l-[3px] border-l-teal-500',
  G2: 'border-l-[3px] border-l-sky-500',
  G3: 'border-l-[3px] border-l-amber-500',
  G4: 'border-l-[3px] border-l-indigo-500',
};

export const PT_GROUP_ACCENT_BG: Record<GroupId, string> = {
  G1: 'bg-teal-500',
  G2: 'bg-sky-500',
  G3: 'bg-amber-500',
  G4: 'bg-indigo-500',
};

export const PT_GROUP_PILL: Record<GroupId, string> = {
  G1: 'bg-teal-50 text-teal-800 border-teal-200',
  G2: 'bg-sky-50 text-sky-800 border-sky-200',
  G3: 'bg-amber-50 text-amber-800 border-amber-200',
  G4: 'bg-indigo-50 text-indigo-800 border-indigo-200',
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
