import React from 'react';
import { Activity, BookOpen } from 'lucide-react';
import { AppModule } from '../../types';

interface ModuleSwitcherProps {
  activeModule: AppModule;
  onSelectModule: (module: AppModule) => void;
  compact?: boolean;
}

export const ModuleSwitcher: React.FC<ModuleSwitcherProps> = ({
  activeModule,
  onSelectModule,
  compact = false,
}) => {
  const btnSize = compact
    ? 'tap-compact h-9 px-3 text-xs'
    : 'h-10 min-w-[152px] px-4 text-sm';

  return (
    <div
      role="tablist"
      aria-label="Chuyển đổi phân hệ Học Tập và Thể Chất"
      className={`grid grid-cols-2 p-1 rounded-xl border border-slate-200 bg-slate-100 ${
        compact ? 'w-full' : 'w-auto'
      }`}
    >
      <button
        type="button"
        role="tab"
        aria-selected={activeModule === 'learning'}
        onClick={() => onSelectModule('learning')}
        className={`${btnSize} rounded-lg font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
          activeModule === 'learning'
            ? 'bg-[#1E5631] text-white shadow-sm'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <BookOpen className="w-4 h-4 shrink-0" strokeWidth={1.75} />
        <span>Ban Học Tập</span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={activeModule === 'physical'}
        onClick={() => onSelectModule('physical')}
        className={`${btnSize} rounded-lg font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
          activeModule === 'physical'
            ? 'bg-[#0F766E] text-white shadow-sm'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <Activity className="w-4 h-4 shrink-0" strokeWidth={1.75} />
        <span>Ban Thể Chất</span>
      </button>
    </div>
  );
};
