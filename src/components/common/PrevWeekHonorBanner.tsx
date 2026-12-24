import React from 'react';
import { Award, Crown, Eye, EyeOff, Sparkles } from 'lucide-react';
import { getGroupVisualMeta, Member } from '../../types';
import { MemberFunAvatar } from './MemberFunAvatar';

export interface PrevWeekHonorEntry {
  member: Member;
  groupLabel: string;
  subtitle?: string;
}

interface PrevWeekHonorBannerProps {
  division: 'learning' | 'physical';
  prevWeekLabel: string | null;
  entries: PrevWeekHonorEntry[];
  isVisibleToClass: boolean;
  canToggleVisibility: boolean;
  onToggleVisibility: () => void;
  onClickMember?: (member: Member) => void;
  onManageHonors?: () => void;
}

export const PrevWeekHonorBanner: React.FC<PrevWeekHonorBannerProps> = ({
  division,
  prevWeekLabel,
  entries,
  isVisibleToClass,
  canToggleVisibility,
  onToggleVisibility,
  onClickMember,
  onManageHonors,
}) => {
  const isPhysical = division === 'physical';
  const divisionTitle = isPhysical ? 'Thể Chất' : 'Học Tập';

  // 1. Khi Ban hoặc Admin đã TẮT hiển thị với cả lớp
  if (!isVisibleToClass) {
    if (!canToggleVisibility) return null;

    return (
      <section className="rounded-2xl border border-dashed border-amber-300 bg-amber-50/40 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
        <div className="flex items-center gap-2 text-amber-900 min-w-0">
          <EyeOff className="w-4 h-4 shrink-0 text-amber-700" strokeWidth={1.75} />
          <span>
            <strong>Vinh Danh {divisionTitle} Tuần Trước</strong>
            {prevWeekLabel ? ` (${prevWeekLabel} • ${entries.length} học viên)` : ''}{' '}
            hiện đang <strong>ẩn</strong> với cả lớp.
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleVisibility}
          className="tap-compact h-8 px-3 rounded-xl bg-surface hover:bg-amber-100 border border-amber-300 text-amber-900 font-bold text-xs inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
        >
          <Eye className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>Bật hiển thị cho cả lớp</span>
        </button>
      </section>
    );
  }

  // 2. Khi đang BẬT hiển thị nhưng tuần trước chưa có học viên được duyệt
  if (entries.length === 0) {
    if (!canToggleVisibility) return null;

    return (
      <section className="rounded-2xl border border-slate-200 bg-surface px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 text-xs shadow-soft">
        <div className="flex items-center gap-2 text-slate-600 min-w-0">
          <Crown className="w-4 h-4 shrink-0 text-amber-600" strokeWidth={1.75} />
          <span>
            {prevWeekLabel ? (
              <>
                <strong>Vinh Danh {divisionTitle} {prevWeekLabel}:</strong>{' '}
                Chưa có học viên nào được duyệt vinh danh ở tuần trước để hiển thị đầu trang.
              </>
            ) : (
              <>
                <strong>Vinh Danh {divisionTitle} Tuần Trước:</strong> Đang ở tuần đầu tiên nên chưa có dữ liệu tuần trước.
              </>
            )}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onManageHonors && (
            <button
              type="button"
              onClick={onManageHonors}
              className="tap-compact h-8 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 font-bold text-xs transition-colors"
            >
              Quản lý vinh danh
            </button>
          )}
          <button
            type="button"
            onClick={onToggleVisibility}
            title="Ẩn khung này với cả lớp"
            className="tap-compact h-8 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 font-bold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <EyeOff className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Ẩn khung</span>
          </button>
        </div>
      </section>
    );
  }

  // 3. Đang BẬT hiển thị & có danh sách gương mặt được vinh danh tuần trước
  return (
    <section
      className={`rounded-2xl border shadow-soft p-4 sm:p-5 space-y-3.5 ${
        isPhysical
          ? 'border-amber-200 bg-gradient-to-r from-amber-50/85 via-surface to-teal-50/75'
          : 'border-amber-200 bg-gradient-to-r from-amber-50/85 via-surface to-emerald-50/75'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-amber-100 border border-amber-300 text-amber-700 flex items-center justify-center shrink-0">
            <Crown className="w-5 h-5" strokeWidth={1.85} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-800">
                <Sparkles className="w-3.5 h-3.5 text-amber-600" strokeWidth={2} />
                <span>Vinh Danh Tuần Trước • Ban {divisionTitle}</span>
              </span>
              {prevWeekLabel && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300 tabular-nums">
                  {prevWeekLabel} ({entries.length} gương mặt)
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Chúc mừng và tri ân những đồng đội tỏa sáng, truyền cảm hứng tinh tấn cho cả lớp!
            </p>
          </div>
        </div>

        {/* Công tắc ẩn/hiện chỉ dành cho Admin và đúng Ban phụ trách */}
        {canToggleVisibility && (
          <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
            <button
              type="button"
              onClick={onToggleVisibility}
              title="Tạm ẩn danh sách vinh danh tuần trước khỏi cả lớp"
              className="tap-compact h-8 px-3 rounded-xl bg-surface hover:bg-amber-50 border border-amber-300 text-amber-900 font-bold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-emerald-600" strokeWidth={1.75} />
              <span>Đang hiển thị • Ẩn</span>
            </button>
          </div>
        )}
      </div>

      {/* Honoree Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
        {entries.map(({ member, groupLabel, subtitle }) => {
          const meta = getGroupVisualMeta(member.group);
          const clickable = Boolean(onClickMember);
          const cardContent = (
            <div className="flex items-start gap-2.5 w-full min-w-0">
              <MemberFunAvatar
                memberId={member.id}
                fullName={member.fullName}
                avatarUrl={member.avatarUrl}
                sizeClass="w-10 h-10"
                ringClass="ring-2 ring-amber-400"
              />
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-sm font-extrabold text-slate-900 truncate">
                    {member.fullName}
                  </span>
                  <Award
                    className="w-4 h-4 text-amber-600 shrink-0"
                    strokeWidth={1.85}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center px-2 py-0.2 rounded-full text-[10px] font-bold border ${meta.badgeBg} ${meta.badgeText} ${meta.badgeBorder}`}
                  >
                    {groupLabel}
                  </span>
                </div>
                {subtitle && subtitle.trim().length > 0 && (
                  <p className="text-[11px] text-slate-600 line-clamp-2 leading-snug pt-0.5">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>
          );

          if (clickable && onClickMember) {
            return (
              <button
                key={member.id}
                type="button"
                onClick={() => onClickMember(member)}
                title={`Xem hành trình của ${member.fullName}`}
                className="text-left rounded-xl border border-amber-200 bg-surface/95 hover:border-amber-400 p-3 transition-colors cursor-pointer"
              >
                {cardContent}
              </button>
            );
          }

          return (
            <div
              key={member.id}
              className="rounded-xl border border-amber-200 bg-surface/95 p-3"
            >
              {cardContent}
            </div>
          );
        })}
      </div>
    </section>
  );
};
