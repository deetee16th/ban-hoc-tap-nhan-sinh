export type FunAvatarPresetId =
  | 'grin'
  | 'shock'
  | 'pout'
  | 'wink'
  | 'glasses'
  | 'tongue'
  | 'sleepy'
  | 'star'
  | 'blush'
  | 'cool'
  | 'cheer'
  | 'zen';

export interface FunAvatarPresetMeta {
  id: FunAvatarPresetId;
  label: string;
  bg: string;
  hair: string;
  skin: string;
  accent: string;
}

export const FUN_AVATAR_PRESETS: FunAvatarPresetMeta[] = [
  {
    id: 'grin',
    label: 'Cười tít mắt',
    bg: '#FEF3C7',
    hair: '#292524',
    skin: '#FCD5B5',
    accent: '#F59E0B',
  },
  {
    id: 'shock',
    label: 'Tròn mắt bất ngờ',
    bg: '#FEE2E2',
    hair: '#3F2E26',
    skin: '#FBCFA8',
    accent: '#EF4444',
  },
  {
    id: 'pout',
    label: 'Phồng má đáng yêu',
    bg: '#FCE7F3',
    hair: '#1F2937',
    skin: '#FDE0C8',
    accent: '#EC4899',
  },
  {
    id: 'wink',
    label: 'Nháy mắt tinh nghịch',
    bg: '#E0F2FE',
    hair: '#312E81',
    skin: '#FCD5B5',
    accent: '#0284C7',
  },
  {
    id: 'glasses',
    label: 'Đeo kính chăm chú',
    bg: '#EDE9FE',
    hair: '#451A03',
    skin: '#FDE0C8',
    accent: '#7C3AED',
  },
  {
    id: 'tongue',
    label: 'Lè lưỡi vui nhộn',
    bg: '#FFEDD5',
    hair: '#1E293B',
    skin: '#FBCFA8',
    accent: '#EA580C',
  },
  {
    id: 'sleepy',
    label: 'Ngái ngủ 5h sáng',
    bg: '#E0E7FF',
    hair: '#27272A',
    skin: '#FDE0C8',
    accent: '#4F46E5',
  },
  {
    id: 'star',
    label: 'Lấp lánh năng lượng',
    bg: '#DCFCE7',
    hair: '#3F2E26',
    skin: '#FCD5B5',
    accent: '#16A34A',
  },
  {
    id: 'blush',
    label: 'Nụ cười ấm áp',
    bg: '#FEF9C3',
    hair: '#5C3A21',
    skin: '#FDE0C8',
    accent: '#CA8A04',
  },
  {
    id: 'cool',
    label: 'Kính râm phong độ',
    bg: '#CCFBF1',
    hair: '#0F172A',
    skin: '#FBCFA8',
    accent: '#0D9488',
  },
  {
    id: 'cheer',
    label: 'Chiến binh bình minh',
    bg: '#FFE4E6',
    hair: '#292524',
    skin: '#FCD5B5',
    accent: '#E11D48',
  },
  {
    id: 'zen',
    label: 'An nhiên nội tâm',
    bg: '#ECFCCB',
    hair: '#365314',
    skin: '#FDE0C8',
    accent: '#65A30D',
  },
];

const PRESET_MAP = new Map<FunAvatarPresetId, FunAvatarPresetMeta>(
  FUN_AVATAR_PRESETS.map((p) => [p.id, p])
);

export function hashStringToIndex(seed: string, length: number): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return length > 0 ? hash % length : 0;
}

export function resolveMemberPreset(
  memberId: string,
  avatarUrl?: string
): FunAvatarPresetMeta {
  const trimmed = (avatarUrl ?? '').trim();
  if (trimmed.startsWith('preset:')) {
    const key = trimmed.slice('preset:'.length) as FunAvatarPresetId;
    const found = PRESET_MAP.get(key);
    if (found) return found;
  }
  const idx = hashStringToIndex(memberId || 'ns', FUN_AVATAR_PRESETS.length);
  return FUN_AVATAR_PRESETS[idx];
}

export function isImageAvatarUrl(avatarUrl?: string): boolean {
  const trimmed = (avatarUrl ?? '').trim();
  return (
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/')
  );
}

/**
 * Rút gọn tên hiển thị trên pill timeline giống "Minh Anh", "Hoàng Nam"
 * (lấy 2 từ cuối cho gọn đẹp mà vẫn dễ nhận diện).
 */
export function getShortDisplayName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 2) return parts.join(' ');
  return parts.slice(-2).join(' ');
}

/**
 * Nén và cắt vuông ảnh người dùng chọn xuống 144x144 JPEG (~6-12KB) ngay trên trình duyệt
 * để lưu trực tiếp vào members.avatar_url mà không cần bucket Storage riêng.
 */
export async function compressAvatarImageFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Vui lòng chọn tệp hình ảnh (JPG, PNG, WebP...).');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Tệp ảnh không hợp lệ.'));
    el.src = dataUrl;
  });

  const targetSize = 144;
  const canvas = document.createElement('canvas');
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.');
  }

  // Center-crop hình vuông giữ nguyên tỷ lệ khuôn mặt
  const minSide = Math.min(img.width, img.height);
  const sx = (img.width - minSide) / 2;
  const sy = (img.height - minSide) / 2;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, targetSize, targetSize);

  return canvas.toDataURL('image/jpeg', 0.82);
}
