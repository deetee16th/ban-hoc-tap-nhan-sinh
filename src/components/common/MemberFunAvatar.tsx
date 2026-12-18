import React, { useEffect, useState } from 'react';
import {
  FunAvatarPresetId,
  isImageAvatarUrl,
  resolveMemberPreset,
} from '../../utils/funAvatars';

interface MemberFunAvatarProps {
  memberId: string;
  fullName: string;
  avatarUrl?: string;
  /** Override preset explicitly (dùng cho bảng chọn biểu cảm) */
  forcePreset?: FunAvatarPresetId;
  sizeClass?: string;
  ringClass?: string;
}

function renderFaceExpression(id: FunAvatarPresetId, accent: string) {
  switch (id) {
    case 'grin':
      return (
        <>
          {/* Happy squinting eyes */}
          <path
            d="M20 29 Q23.5 25 27 29"
            stroke="#1C1917"
            strokeWidth="2.4"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M37 29 Q40.5 25 44 29"
            stroke="#1C1917"
            strokeWidth="2.4"
            strokeLinecap="round"
            fill="none"
          />
          {/* Rosy cheeks */}
          <ellipse cx="19" cy="34.5" rx="3.4" ry="2" fill="#FDA4AF" opacity="0.85" />
          <ellipse cx="45" cy="34.5" rx="3.4" ry="2" fill="#FDA4AF" opacity="0.85" />
          {/* Huge joyful laugh mouth */}
          <path
            d="M22 35 Q32 48 42 35 Z"
            fill="#9F1239"
            stroke="#1C1917"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M24 35.8 L40 35.8 L39 38.5 L25 38.5 Z" fill="#FFFFFF" />
          <ellipse cx="32" cy="41.5" rx="4.5" ry="2.2" fill="#FB7185" />
        </>
      );

    case 'shock':
      return (
        <>
          {/* Raised eyebrows */}
          <path d="M19 22 Q23.5 19 28 22" stroke="#1C1917" strokeWidth="2" strokeLinecap="round" fill="none" />
          <path d="M36 22 Q40.5 19 45 22" stroke="#1C1917" strokeWidth="2" strokeLinecap="round" fill="none" />
          {/* Giant wide surprised eyes */}
          <circle cx="23.5" cy="29" r="4.5" fill="#FFFFFF" stroke="#1C1917" strokeWidth="1.8" />
          <circle cx="40.5" cy="29" r="4.5" fill="#FFFFFF" stroke="#1C1917" strokeWidth="1.8" />
          <circle cx="24" cy="29" r="1.8" fill="#1C1917" />
          <circle cx="40" cy="29" r="1.8" fill="#1C1917" />
          {/* Open "O" shocked mouth */}
          <ellipse cx="32" cy="40.5" rx="4.5" ry="5.5" fill="#9F1239" stroke="#1C1917" strokeWidth="1.8" />
          <ellipse cx="32" cy="43" rx="2.6" ry="1.8" fill="#FB7185" />
        </>
      );

    case 'pout':
      return (
        <>
          {/* Cute round eyes */}
          <circle cx="23.5" cy="28.5" r="2.8" fill="#1C1917" />
          <circle cx="22.5" cy="27.5" r="1" fill="#FFFFFF" />
          <circle cx="40.5" cy="28.5" r="2.8" fill="#1C1917" />
          <circle cx="39.5" cy="27.5" r="1" fill="#FFFFFF" />
          {/* Big puffed rosy cheeks */}
          <circle cx="18.5" cy="36" r="5" fill="#F9A8D4" opacity="0.85" />
          <circle cx="45.5" cy="36" r="5" fill="#F9A8D4" opacity="0.85" />
          {/* Cute puckered mouth */}
          <path
            d="M29 37 Q32 35 35 37 Q32 39.5 29 37 Z"
            fill="#F43F5E"
            stroke="#1C1917"
            strokeWidth="1.4"
          />
          {/* Little hair flower */}
          <circle cx="45.5" cy="18" r="3.4" fill={accent} />
          <circle cx="45.5" cy="18" r="1.3" fill="#FEF08A" />
        </>
      );

    case 'wink':
      return (
        <>
          {/* Left eye open, right eye winking */}
          <circle cx="23.5" cy="29" r="3" fill="#1C1917" />
          <circle cx="22.5" cy="28" r="1" fill="#FFFFFF" />
          <path
            d="M36.5 29.5 Q40.5 25.5 44.5 29.5"
            stroke="#1C1917"
            strokeWidth="2.4"
            strokeLinecap="round"
            fill="none"
          />
          <ellipse cx="19" cy="35" rx="3" ry="1.8" fill="#FDA4AF" opacity="0.8" />
          <ellipse cx="45" cy="35" rx="3" ry="1.8" fill="#FDA4AF" opacity="0.8" />
          {/* Cheeky smile */}
          <path
            d="M24 37.5 Q32 44.5 41 36.5"
            stroke="#1C1917"
            strokeWidth="2.3"
            strokeLinecap="round"
            fill="none"
          />
        </>
      );

    case 'glasses':
      return (
        <>
          {/* Round glasses */}
          <circle cx="23.5" cy="29.5" r="6" fill="#FFFFFF" fillOpacity="0.45" stroke="#1C1917" strokeWidth="2" />
          <circle cx="40.5" cy="29.5" r="6" fill="#FFFFFF" fillOpacity="0.45" stroke="#1C1917" strokeWidth="2" />
          <line x1="29.5" y1="29.5" x2="34.5" y2="29.5" stroke="#1C1917" strokeWidth="2" />
          <circle cx="23.5" cy="29.5" r="2.2" fill="#1C1917" />
          <circle cx="40.5" cy="29.5" r="2.2" fill="#1C1917" />
          <ellipse cx="18.5" cy="36" rx="2.8" ry="1.6" fill="#FDA4AF" opacity="0.7" />
          <ellipse cx="45.5" cy="36" rx="2.8" ry="1.6" fill="#FDA4AF" opacity="0.7" />
          {/* Warm grin */}
          <path
            d="M25.5 38.5 Q32 43.5 38.5 38.5"
            stroke="#1C1917"
            strokeWidth="2.2"
            strokeLinecap="round"
            fill="none"
          />
        </>
      );

    case 'tongue':
      return (
        <>
          {/* Playful eyes */}
          <path d="M20 27 L27 29.5 L20 32" stroke="#1C1917" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <circle cx="40.5" cy="29" r="3.2" fill="#1C1917" />
          <circle cx="39.5" cy="28" r="1.1" fill="#FFFFFF" />
          {/* Smile + cheeky tongue out */}
          <path d="M24 36.5 Q32 42 40 36.5" stroke="#1C1917" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <path
            d="M29.5 39.2 Q32 47.5 36.5 39.2 Z"
            fill="#FB7185"
            stroke="#1C1917"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <line x1="33" y1="39.5" x2="33" y2="43.5" stroke="#E11D48" strokeWidth="1.2" />
        </>
      );

    case 'sleepy':
      return (
        <>
          {/* Droopy half-closed sleepy eyes */}
          <path d="M19.5 29 Q23.5 32.5 27.5 29" stroke="#1C1917" strokeWidth="2.3" strokeLinecap="round" fill="none" />
          <path d="M36.5 29 Q40.5 32.5 44.5 29" stroke="#1C1917" strokeWidth="2.3" strokeLinecap="round" fill="none" />
          {/* Cute yawn */}
          <ellipse cx="32" cy="39.5" rx="3.8" ry="4.6" fill="#9F1239" stroke="#1C1917" strokeWidth="1.8" />
          {/* Floating Zzz */}
          <text x="45" y="21" fontSize="9" fontWeight="800" fill={accent}>
            z
          </text>
          <text x="50" y="15" fontSize="7.5" fontWeight="800" fill={accent}>
            z
          </text>
        </>
      );

    case 'star':
      return (
        <>
          {/* Starry sparkle eyes */}
          <path
            d="M23.5 24.5 L25 28 L28.5 29 L25 30.2 L23.5 33.5 L22 30.2 L18.5 29 L22 28 Z"
            fill={accent}
          />
          <path
            d="M40.5 24.5 L42 28 L45.5 29 L42 30.2 L40.5 33.5 L39 30.2 L35.5 29 L39 28 Z"
            fill={accent}
          />
          <ellipse cx="19" cy="35.5" rx="3" ry="1.8" fill="#FDA4AF" opacity="0.8" />
          <ellipse cx="45" cy="35.5" rx="3" ry="1.8" fill="#FDA4AF" opacity="0.8" />
          <path
            d="M24 37 Q32 45 40 37"
            stroke="#1C1917"
            strokeWidth="2.3"
            strokeLinecap="round"
            fill="none"
          />
        </>
      );

    case 'blush':
      return (
        <>
          <circle cx="23.5" cy="29" r="2.7" fill="#1C1917" />
          <circle cx="22.7" cy="28" r="0.9" fill="#FFFFFF" />
          <circle cx="40.5" cy="29" r="2.7" fill="#1C1917" />
          <circle cx="39.7" cy="28" r="0.9" fill="#FFFFFF" />
          <ellipse cx="18.5" cy="34.5" rx="4" ry="2.3" fill="#FB7185" opacity="0.65" />
          <ellipse cx="45.5" cy="34.5" rx="4" ry="2.3" fill="#FB7185" opacity="0.65" />
          <path
            d="M25.5 36.5 Q32 42 38.5 36.5"
            stroke="#1C1917"
            strokeWidth="2.2"
            strokeLinecap="round"
            fill="none"
          />
        </>
      );

    case 'cool':
      return (
        <>
          {/* Stylish sunglasses */}
          <rect x="16.5" y="25" width="13.5" height="8.5" rx="3" fill="#0F172A" />
          <rect x="34" y="25" width="13.5" height="8.5" rx="3" fill="#0F172A" />
          <line x1="30" y1="28" x2="34" y2="28" stroke="#0F172A" strokeWidth="2.2" />
          <line x1="19" y1="27.5" x2="23" y2="27.5" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" opacity="0.6" />
          <line x1="36.5" y1="27.5" x2="40.5" y2="27.5" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" opacity="0.6" />
          {/* Confident smirk */}
          <path
            d="M25 38.5 Q33 43 41 37"
            stroke="#1C1917"
            strokeWidth="2.3"
            strokeLinecap="round"
            fill="none"
          />
        </>
      );

    case 'cheer':
      return (
        <>
          {/* Energetic morning headband */}
          <rect x="15" y="18.5" width="34" height="4.8" rx="2.4" fill={accent} />
          <circle cx="32" cy="20.9" r="1.7" fill="#FEF08A" />
          {/* Bright happy eyes */}
          <path d="M20 30 Q23.5 26 27 30" stroke="#1C1917" strokeWidth="2.3" strokeLinecap="round" fill="none" />
          <path d="M37 30 Q40.5 26 44 30" stroke="#1C1917" strokeWidth="2.3" strokeLinecap="round" fill="none" />
          {/* Energetic grin */}
          <path
            d="M24 36.5 Q32 45.5 40 36.5 Z"
            fill="#FFFFFF"
            stroke="#1C1917"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </>
      );

    case 'zen':
    default:
      return (
        <>
          {/* Peaceful closed smiling eyes */}
          <path d="M19.5 29.5 Q23.5 32.5 27.5 29.5" stroke="#1C1917" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <path d="M36.5 29.5 Q40.5 32.5 44.5 29.5" stroke="#1C1917" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <ellipse cx="19" cy="34.5" rx="3.2" ry="1.8" fill="#FDA4AF" opacity="0.7" />
          <ellipse cx="45" cy="34.5" rx="3.2" ry="1.8" fill="#FDA4AF" opacity="0.7" />
          <path
            d="M26 37.5 Q32 42 38 37.5"
            stroke="#1C1917"
            strokeWidth="2.1"
            strokeLinecap="round"
            fill="none"
          />
        </>
      );
  }
}

export const MemberFunAvatar: React.FC<MemberFunAvatarProps> = React.memo(
  ({
    memberId,
    fullName,
    avatarUrl,
    forcePreset,
    sizeClass = 'w-9 h-9',
    ringClass = 'ring-2 ring-slate-200',
  }) => {
    const [imgFailed, setImgFailed] = useState(false);

    useEffect(() => {
      setImgFailed(false);
    }, [avatarUrl]);

    const showPhoto = !forcePreset && isImageAvatarUrl(avatarUrl) && !imgFailed;

    if (showPhoto) {
      return (
        <img
          src={avatarUrl}
          alt={fullName}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className={`${sizeClass} rounded-full object-cover shrink-0 bg-slate-100 ${ringClass}`}
        />
      );
    }

    const preset = resolveMemberPreset(
      memberId,
      forcePreset ? `preset:${forcePreset}` : avatarUrl
    );

    return (
      <span
        aria-label={fullName}
        className={`${sizeClass} rounded-full overflow-hidden shrink-0 inline-flex items-center justify-center select-none ${ringClass}`}
        style={{ backgroundColor: preset.bg }}
      >
        <svg
          viewBox="0 0 64 64"
          className="w-full h-full"
          aria-hidden="true"
        >
          {/* Background */}
          <rect width="64" height="64" fill={preset.bg} />
          {/* Soft shoulders */}
          <path
            d="M12 64 C14 50 50 50 52 64 Z"
            fill={preset.accent}
            opacity="0.88"
          />
          {/* Ears */}
          <circle cx="15" cy="32" r="4.2" fill={preset.skin} />
          <circle cx="49" cy="32" r="4.2" fill={preset.skin} />
          {/* Back hair */}
          <circle cx="32" cy="29" r="19.5" fill={preset.hair} />
          {/* Face */}
          <circle cx="32" cy="33" r="17" fill={preset.skin} />
          {/* Hair bangs */}
          <path
            d="M15 28 C16 14 48 14 49 28 C44 21 37 22 32 19 C26 22 20 21 15 28 Z"
            fill={preset.hair}
          />
          {/* Expressive face */}
          {renderFaceExpression(preset.id, preset.accent)}
        </svg>
      </span>
    );
  }
);
