import React, { useMemo, useRef, useState } from 'react';
import { Camera, Sparkles, Upload, X } from 'lucide-react';
import {
  DailyLog,
  getGroupDisplayName,
  GROUPS,
  GroupId,
  Member,
  WeekConfig,
} from '../../types';
import {
  formatDateVN,
  formatShortDateVN,
  getWeekdayVN,
  isLogGraded,
  isMemberActiveInWeek,
  isMemberEligibleOnDate,
} from '../../utils/analytics';
import {
  compressAvatarImageFile,
  getShortDisplayName,
} from '../../utils/funAvatars';
import { MemberFunAvatar } from '../common/MemberFunAvatar';

export type FamiliarFaceCategory = 'late' | 'homework' | 'no_cam' | 'absent';

interface CategoryStyleMeta {
  id: FamiliarFaceCategory;
  label: string;
  dotColor: string;
  pillBg: string;
  pillText: string;
  ringClass: string;
  encouragement: string;
}

const CATEGORY_META: Record<FamiliarFaceCategory, CategoryStyleMeta> = {
  late: {
    id: 'late',
    label: 'Trễ giờ',
    dotColor: '#F97316',
    pillBg: 'bg-[#FFEDD5] dark:bg-[#3A2312]',
    pillText: 'text-[#C2410C] dark:text-[#FDBA74]',
    ringClass: 'ring-2 ring-[#F97316]',
    encouragement:
      'Hẹn nhau bình minh sớm hơn 5 phút để đón trọn năng lượng tinh khôi cùng cả lớp nhé!',
  },
  homework: {
    id: 'homework',
    label: 'Bài muộn',
    dotColor: '#9333EA',
    pillBg: 'bg-[#F3E8FF] dark:bg-[#2E1A42]',
    pillText: 'text-[#7E22CE] dark:text-[#D8B4FE]',
    ringClass: 'ring-2 ring-[#9333EA]',
    encouragement:
      'Mỗi dòng đúc kết là một lần soi chiếu nội tâm — cùng giữ nhịp hoàn thành bài sớm nhé!',
  },
  no_cam: {
    id: 'no_cam',
    label: 'Không cam',
    dotColor: '#E11D48',
    pillBg: 'bg-[#FFE4E6] dark:bg-[#3B1722]',
    pillText: 'text-[#BE123C] dark:text-[#FDA4AF]',
    ringClass: 'ring-2 ring-[#F43F5E]',
    encouragement:
      'Bật camera để gửi trao nụ cười và sự hiện diện ấm áp tiếp sức cho cả phòng Zoom nhé!',
  },
  absent: {
    id: 'absent',
    label: 'Vắng buổi',
    dotColor: '#0284C7',
    pillBg: 'bg-[#E0F2FE] dark:bg-[#132C3F]',
    pillText: 'text-[#0369A1] dark:text-[#7DD3FC]',
    ringClass: 'ring-2 ring-[#0EA5E9]',
    encouragement:
      'Gửi năng lượng bình an — cả nhóm luôn chờ đón bạn trở lại trong buổi học kế tiếp!',
  },
};

const CATEGORY_ORDER: FamiliarFaceCategory[] = [
  'late',
  'homework',
  'no_cam',
  'absent',
];

interface TimelinePillEntry {
  key: string;
  date: string;
  member: Member;
  category: FamiliarFaceCategory;
  detailTags: string[];
  log: DailyLog;
}

interface FamiliarFacesTimelineProps {
  week: WeekConfig | undefined;
  members: Member[];
  logs: DailyLog[];
  groupNames: Record<GroupId, string>;
  /** Giới hạn cố định 1 nhóm (vd: trong GroupDetailModal hoặc cán sự nhóm bị ẩn nhóm khác) */
  fixedGroupFilter?: GroupId | null;
  /** Hiển thị ghi chú chi tiết sáng/chung cho tài khoản đã đăng nhập */
  showPrivateNotes?: boolean;
  /** Cho phép Admin/BHT (hoặc cán sự đúng nhóm) đổi nhanh ảnh đại diện vui khi bấm vào thẻ học viên */
  canEditAvatars?: boolean;
  lockedGroup?: GroupId | null;
  onUpdateMemberAvatar?: (member: Member, nextAvatarUrl: string) => void;
  presentationMode?: boolean;
  /** Bỏ khung viền ngoài khi nhúng trực tiếp trong Modal để giao diện thoáng, không bị lồng 2 khung */
  frameless?: boolean;
  onNotify?: (text: string, tone?: 'success' | 'info') => void;
}

function getFullWeekdayUpperVN(isoDate: string): string {
  const short = getWeekdayVN(isoDate);
  if (short === 'CN') return 'CHỦ NHẬT';
  return short.replace(/^T(\d)$/, 'THỨ $1');
}

function formatWeekRangeLabel(week: WeekConfig | undefined): string {
  if (!week) return '';
  const startShort = formatShortDateVN(week.startDate);
  const endFull = formatDateVN(week.endDate);
  return `Điểm danh tuần ${startShort} – ${endFull}`;
}

export const FamiliarFacesTimeline: React.FC<FamiliarFacesTimelineProps> = ({
  week,
  members,
  logs,
  groupNames,
  fixedGroupFilter = null,
  showPrivateNotes = false,
  canEditAvatars = false,
  lockedGroup = null,
  onUpdateMemberAvatar,
  presentationMode = false,
  frameless = false,
  onNotify,
}) => {
  const [groupFilter, setGroupFilter] = useState<'ALL' | GroupId>(
    fixedGroupFilter ?? 'ALL'
  );
  const [activeCategory, setActiveCategory] = useState<
    'ALL' | FamiliarFaceCategory
  >('ALL');
  const [selectedEntryKey, setSelectedEntryKey] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);

  const effectiveGroup: 'ALL' | GroupId = fixedGroupFilter ?? groupFilter;

  // Hợp nhất ngày học cấu hình của tuần + mọi ngày thực tế đã chấm thuộc weekNumber để không bị sót gương mặt nào
  const studyDates = useMemo(() => {
    if (!week) return [];
    const dateSet = new Set<string>(week.studyDates ?? []);
    for (const log of logs) {
      if (log.weekNumber === week.weekNumber && isLogGraded(log)) {
        dateSet.add(log.date);
      }
    }
    return Array.from(dateSet).sort();
  }, [week, logs]);

  const scopedMembers = useMemo(() => {
    return members
      .filter((m) => {
        if (effectiveGroup !== 'ALL' && m.group !== effectiveGroup) {
          return false;
        }
        return isMemberActiveInWeek(m, studyDates);
      })
      .sort((a, b) => a.stt - b.stt);
  }, [members, effectiveGroup, studyDates]);

  const logByKey = useMemo(() => {
    const map = new Map<string, DailyLog>();
    const dateSet = new Set(studyDates);
    for (const log of logs) {
      if (dateSet.has(log.date)) {
        map.set(`${log.date}::${log.memberId}`, log);
      }
    }
    return map;
  }, [logs, studyDates]);

  const { dayBuckets, categoryCounts, totalEntries, entryByKey } = useMemo(() => {
    const counts: Record<FamiliarFaceCategory, number> = {
      late: 0,
      homework: 0,
      no_cam: 0,
      absent: 0,
    };
    const allEntryMap = new Map<string, TimelinePillEntry>();

    const buckets = studyDates.map((date) => {
      const entries: TimelinePillEntry[] = [];
      let gradedCount = 0;

      for (const member of scopedMembers) {
        if (!isMemberEligibleOnDate(member, date)) continue;
        const log = logByKey.get(`${date}::${member.id}`);
        if (!log || !isLogGraded(log)) continue;
        gradedCount += 1;

        const isLate = log.attendance === 'Muộn';
        const isAbsent =
          log.attendance === 'Vắng' || log.attendance === 'Vắng CP';
        const isNoCam = !isAbsent && log.camera === 'Không';
        const isHwIssue =
          log.homework === 'Muộn' ||
          log.homework === 'Muộn CP' ||
          log.homework === 'Chưa nộp' ||
          log.homework === 'Không nộp';

        if (!isLate && !isAbsent && !isNoCam && !isHwIssue) continue;

        const detailTags: string[] = [];
        if (isLate) detailTags.push('Vào lớp muộn');
        if (isAbsent) detailTags.push(log.attendance);
        if (isNoCam) detailTags.push('Không mở camera');
        if (isHwIssue) detailTags.push(`Bài tập: ${log.homework}`);

        // Tạo pill tương ứng từng nhóm dấu mốc (tối ưu gọn: ưu tiên đúng phân loại màu như mẫu)
        const categoriesForMember: FamiliarFaceCategory[] = [];
        if (isLate) categoriesForMember.push('late');
        if (isHwIssue) categoriesForMember.push('homework');
        if (isNoCam) categoriesForMember.push('no_cam');
        if (isAbsent) categoriesForMember.push('absent');

        for (const cat of categoriesForMember) {
          counts[cat] += 1;
          const entry: TimelinePillEntry = {
            key: `${date}::${member.id}::${cat}`,
            date,
            member,
            category: cat,
            detailTags,
            log,
          };
          entries.push(entry);
          allEntryMap.set(entry.key, entry);
        }
      }

      // Sắp xếp màu đồng đều từ trên xuống: Trễ giờ -> Bài muộn -> Không cam -> Vắng
      entries.sort((a, b) => {
        const orderDiff =
          CATEGORY_ORDER.indexOf(a.category) -
          CATEGORY_ORDER.indexOf(b.category);
        if (orderDiff !== 0) return orderDiff;
        return a.member.stt - b.member.stt;
      });

      return {
        date,
        gradedCount,
        entries,
      };
    });

    const total =
      counts.late + counts.homework + counts.no_cam + counts.absent;

    return {
      dayBuckets: buckets,
      categoryCounts: counts,
      totalEntries: total,
      entryByKey: allEntryMap,
    };
  }, [studyDates, scopedMembers, logByKey]);

  const selectedEntry = selectedEntryKey
    ? (entryByKey.get(selectedEntryKey) ?? null)
    : null;

  const visibleLegendCategories = useMemo(() => {
    // Luôn hiển thị 3 mốc chủ đạo như mẫu (Trễ giờ, Bài muộn, Không cam), hiện thêm Vắng buổi khi có dữ liệu
    return CATEGORY_ORDER.filter(
      (cat) => cat !== 'absent' || categoryCounts.absent > 0
    );
  }, [categoryCounts.absent]);

  const handleQuickAvatarUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedEntry || !onUpdateMemberAvatar) return;
    setUploadingAvatar(true);
    try {
      const compressed = await compressAvatarImageFile(file);
      onUpdateMemberAvatar(selectedEntry.member, compressed);
      onNotify?.(
        `Đã cập nhật ảnh đại diện vui cho ${selectedEntry.member.fullName}!`
      );
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Không thể tải ảnh đại diện.',
        'info'
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  if (!week || studyDates.length === 0) {
    return null;
  }

  const effectiveRangeLabel =
    studyDates.length > 0
      ? `Điểm danh tuần ${formatShortDateVN(studyDates[0])} – ${formatDateVN(
          studyDates[studyDates.length - 1]
        )}`
      : formatWeekRangeLabel(week);

  return (
    <section
      className={
        frameless
          ? 'space-y-5'
          : 'bg-surface rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-5 shadow-soft'
      }
    >
      {/* Top Header + Interactive Color Legend */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2
              className={`font-extrabold text-slate-900 tracking-tight ${
                presentationMode
                  ? 'text-2xl sm:text-3xl'
                  : 'text-lg sm:text-2xl'
              }`}
            >
              Gương mặt thân quen
            </h2>
            {totalEntries === 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Cả tuần trọn vẹn kỷ luật!</span>
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5 tabular-nums">
            {effectiveRangeLabel}
            {fixedGroupFilter
              ? ` • ${getGroupDisplayName(fixedGroupFilter, groupNames)}`
              : ''}
          </p>
        </div>

        {/* Color Legend Pills (Clickable to filter) */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {visibleLegendCategories.map((cat) => {
            const meta = CATEGORY_META[cat];
            const isSelected = activeCategory === cat;
            const count = categoryCounts[cat];
            return (
              <button
                key={cat}
                type="button"
                onClick={() =>
                  setActiveCategory((prev) => (prev === cat ? 'ALL' : cat))
                }
                title={`Lọc theo: ${meta.label}`}
                className={`tap-compact inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border transition-colors ${
                  isSelected
                    ? `${meta.pillBg} ${meta.pillText} border-current`
                    : 'bg-surface hover:bg-slate-50 text-slate-700 border-slate-200/80'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: meta.dotColor }}
                />
                <span>{meta.label}</span>
                {count > 0 && (
                  <span className="text-[11px] opacity-80 tabular-nums">
                    ({count})
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Optional Group Filter Pills (chỉ hiện khi xem cả lớp & không ở chế độ trình chiếu) */}
      {!fixedGroupFilter && !presentationMode && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setGroupFilter('ALL');
                setSelectedEntryKey(null);
              }}
              className={`tap-compact px-3 py-1 rounded-full text-xs font-bold border transition-colors ${
                effectiveGroup === 'ALL'
                  ? 'bg-[#237A56] border-[#237A56] text-white'
                  : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
              }`}
            >
              Cả lớp
            </button>
            {GROUPS.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => {
                  setGroupFilter(g);
                  setSelectedEntryKey(null);
                }}
                className={`tap-compact px-3 py-1 rounded-full text-xs font-bold border transition-colors ${
                  effectiveGroup === g
                    ? 'bg-[#237A56] border-[#237A56] text-white'
                    : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                }`}
              >
                {getGroupDisplayName(g, groupNames)}
              </button>
            ))}
          </div>
          <span className="text-[11px] text-slate-400 hidden sm:inline">
            Bấm vào gương mặt để xem chi tiết &amp; lời nhắn năng lượng
          </span>
        </div>
      )}

      {/* Horizontal Arrow Timeline */}
      <div className="overflow-x-auto pb-2 -mx-1 px-1">
        <div
          className="relative"
          style={{
            minWidth: `${Math.max(studyDates.length * 138, 620)}px`,
          }}
        >
          {/* Day Headers Row */}
          <div
            className="grid items-end mb-3"
            style={{
              gridTemplateColumns: `repeat(${studyDates.length}, minmax(128px, 1fr))`,
            }}
          >
            {dayBuckets.map((bucket) => (
              <div key={bucket.date} className="text-center px-1">
                <div className="text-[11px] font-bold tracking-wider uppercase text-slate-500">
                  {getFullWeekdayUpperVN(bucket.date)}
                </div>
                <div
                  className={`font-extrabold text-slate-900 tabular-nums mt-0.5 ${
                    presentationMode ? 'text-lg' : 'text-sm sm:text-base'
                  }`}
                >
                  {formatShortDateVN(bucket.date)}
                </div>
              </div>
            ))}
          </div>

          {/* Continuous Horizontal Timeline Arrow Bar with Circle Nodes & Ticks */}
          <div className="relative h-6 flex items-center">
            {/* Main horizontal line */}
            <div className="absolute left-3 right-3 top-1/2 -translate-y-1/2 h-[2.5px] bg-[#1E293B] dark:bg-[#94A3B8] rounded-full" />

            {/* Right arrowhead */}
            <svg
              aria-hidden="true"
              viewBox="0 0 12 12"
              className="w-3.5 h-3.5 absolute right-1.5 top-1/2 -translate-y-1/2 text-[#1E293B] dark:text-[#94A3B8] fill-current"
            >
              <path d="M1 1 L11 6 L1 11 L3.5 6 Z" />
            </svg>

            {/* Minor tick marks & Circle Day Nodes */}
            <div
              className="relative z-10 w-full grid items-center"
              style={{
                gridTemplateColumns: `repeat(${studyDates.length}, minmax(128px, 1fr))`,
              }}
            >
              {dayBuckets.map((bucket, idx) => (
                <div
                  key={bucket.date}
                  className="relative flex items-center justify-center"
                >
                  {/* Minor decorative ticks on left/right between nodes (giống trục thước ảnh mẫu) */}
                  {idx > 0 && (
                    <>
                      <span
                        aria-hidden="true"
                        className="absolute -left-1/4 top-1/2 -translate-y-1/2 w-[1.5px] h-2 bg-[#1E293B]/55 dark:bg-[#94A3B8]/55"
                      />
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-1/2 -translate-y-1/2 w-[2px] h-2.5 bg-[#1E293B]/70 dark:bg-[#94A3B8]/70"
                      />
                      <span
                        aria-hidden="true"
                        className="absolute left-1/4 top-1/2 -translate-y-1/2 w-[1.5px] h-2 bg-[#1E293B]/55 dark:bg-[#94A3B8]/55"
                      />
                    </>
                  )}
                  <span
                    aria-hidden="true"
                    className="w-4 h-4 rounded-full bg-surface border-[3px] border-[#1E293B] dark:border-[#CBD5E1] shadow-sm"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Hanging Member Pills Columns */}
          <div
            className="grid items-start pt-3"
            style={{
              gridTemplateColumns: `repeat(${studyDates.length}, minmax(128px, 1fr))`,
            }}
          >
            {dayBuckets.map((bucket) => {
              const filteredEntries =
                activeCategory === 'ALL'
                  ? bucket.entries
                  : bucket.entries.filter((e) => e.category === activeCategory);

              return (
                <div
                  key={bucket.date}
                  className="relative flex flex-col items-center px-1.5 min-h-[76px]"
                >
                  {filteredEntries.length > 0 ? (
                    <div className="relative flex flex-col items-center gap-2.5 w-full">
                      {/* Vertical connector stem dropping straight from the axis node */}
                      <span
                        aria-hidden="true"
                        className="absolute -top-3 bottom-5 left-1/2 -translate-x-1/2 w-[2px] bg-slate-200"
                      />

                      {filteredEntries.map((entry) => {
                        const style = CATEGORY_META[entry.category];
                        const isSelected = selectedEntry?.key === entry.key;

                        return (
                          <button
                            key={entry.key}
                            type="button"
                            onClick={() =>
                              setSelectedEntryKey((prev) =>
                                prev === entry.key ? null : entry.key
                              )
                            }
                            title={`${entry.member.fullName} (${getGroupDisplayName(
                              entry.member.group,
                              groupNames
                            )}) — ${entry.detailTags.join(', ')}`}
                            className={`tap-compact relative z-10 inline-flex items-center gap-2 pl-1 pr-3.5 py-1 rounded-full border border-transparent ${
                              style.pillBg
                            } ${style.pillText} max-w-[164px] transition-transform duration-150 hover:-translate-y-0.5 cursor-pointer ${
                              isSelected
                                ? 'ring-2 ring-slate-900 shadow-sm'
                                : 'shadow-[0_1px_3px_rgba(0,0,0,0.06)]'
                            }`}
                          >
                            <MemberFunAvatar
                              memberId={entry.member.id}
                              fullName={entry.member.fullName}
                              avatarUrl={entry.member.avatarUrl}
                              sizeClass={
                                presentationMode ? 'w-11 h-11' : 'w-9 h-9'
                              }
                              ringClass={style.ringClass}
                            />
                            <span
                              className={`font-bold truncate leading-tight ${
                                presentationMode
                                  ? 'text-sm'
                                  : 'text-xs sm:text-[13px]'
                              }`}
                            >
                              {getShortDisplayName(entry.member.fullName)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : bucket.gradedCount > 0 ? (
                    <div className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-[11px] font-bold">
                      <Sparkles className="w-3 h-3 shrink-0" strokeWidth={1.75} />
                      <span>Trọn vẹn</span>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Interactive Friendly Detail Banner when clicking a face pill */}
      {selectedEntry && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/50 dark:bg-amber-50/30 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <MemberFunAvatar
              memberId={selectedEntry.member.id}
              fullName={selectedEntry.member.fullName}
              avatarUrl={selectedEntry.member.avatarUrl}
              sizeClass="w-12 h-12"
              ringClass={CATEGORY_META[selectedEntry.category].ringClass}
            />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-extrabold text-slate-900">
                  {selectedEntry.member.fullName}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-surface border border-slate-200 text-slate-700">
                  {getGroupDisplayName(selectedEntry.member.group, groupNames)}
                </span>
                <span className="text-xs font-semibold text-slate-500 tabular-nums">
                  {getWeekdayVN(selectedEntry.date)}{' '}
                  {formatDateVN(selectedEntry.date)}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {selectedEntry.detailTags.map((tag) => (
                  <span
                    key={tag}
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                      CATEGORY_META[selectedEntry.category].pillBg
                    } ${CATEGORY_META[selectedEntry.category].pillText}`}
                  >
                    {tag}
                  </span>
                ))}
              </div>

              {showPrivateNotes &&
                (selectedEntry.log.morningNote.trim() ||
                  selectedEntry.log.generalNote.trim()) && (
                  <div className="text-xs text-slate-700 space-y-0.5 pt-0.5">
                    {selectedEntry.log.morningNote.trim() && (
                      <p>
                        <strong>Ghi chú sáng:</strong>{' '}
                        {selectedEntry.log.morningNote.trim()}
                      </p>
                    )}
                    {selectedEntry.log.generalNote.trim() && (
                      <p>
                        <strong>Ghi chú chung:</strong>{' '}
                        {selectedEntry.log.generalNote.trim()}
                      </p>
                    )}
                  </div>
                )}

              <p className="text-xs font-medium text-emerald-800 italic">
                “{CATEGORY_META[selectedEntry.category].encouragement}”
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            {canEditAvatars &&
              onUpdateMemberAvatar &&
              (!lockedGroup || lockedGroup === selectedEntry.member.group) && (
              <>
                <input
                  ref={avatarFileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleQuickAvatarUpload(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingAvatar}
                  onClick={() => avatarFileInputRef.current?.click()}
                  className="tap-compact h-8 px-3 rounded-xl bg-surface hover:bg-emerald-50 border border-slate-300 hover:border-emerald-400 text-slate-700 hover:text-emerald-800 font-bold text-xs inline-flex items-center gap-1.5 transition-colors"
                >
                  {uploadingAvatar ? (
                    <Upload className="w-3.5 h-3.5 animate-pulse" />
                  ) : (
                    <Camera className="w-3.5 h-3.5" strokeWidth={1.75} />
                  )}
                  <span>
                    {uploadingAvatar ? 'Đang lưu...' : 'Đổi ảnh vui'}
                  </span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setSelectedEntryKey(null)}
              aria-label="Đóng chi tiết gương mặt"
              className="tap-compact h-8 px-2.5 rounded-xl bg-surface hover:bg-slate-100 border border-slate-200 text-slate-600 font-bold text-xs inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              <span>Đóng</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
