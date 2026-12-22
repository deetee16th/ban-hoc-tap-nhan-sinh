import React from 'react';

interface PhoenixLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_MAP: Record<
  NonNullable<PhoenixLogoProps['size']>,
  { outer: string; innerRadius: string }
> = {
  sm: {
    outer: 'w-9 h-9 rounded-xl p-[1.5px]',
    innerRadius: 'rounded-[10px]',
  },
  md: {
    outer: 'w-10 h-10 rounded-xl p-[2px]',
    innerRadius: 'rounded-[10px]',
  },
  lg: {
    outer: 'w-12 h-12 rounded-2xl p-[2px]',
    innerRadius: 'rounded-[14px]',
  },
  xl: {
    outer: 'w-14 h-14 rounded-2xl p-[2.5px]',
    innerRadius: 'rounded-[14px]',
  },
};

export const PhoenixLogo: React.FC<PhoenixLogoProps> = React.memo(
  ({ size = 'md', className = '' }) => {
    const dim = SIZE_MAP[size];

    return (
      <span
        className={`relative inline-flex items-center justify-center shrink-0 select-none bg-gradient-to-br from-amber-300 via-amber-500 to-teal-500 shadow-sm ${dim.outer} ${className}`}
      >
        <img
          src="/phoenix-logo.png"
          alt="Logo Phượng Hoàng Lớp Nhân Sinh"
          className={`w-full h-full object-cover block ${dim.innerRadius}`}
        />
      </span>
    );
  }
);
