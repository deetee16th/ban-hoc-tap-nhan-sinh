import React, { useMemo } from 'react';
import {
  Award,
  Bike,
  ClipboardCopy,
  Crown,
  Medal,
  Minimize2,
  Presentation,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  getGroupDisplayName,
  getGroupIds,
  GroupId,
  Member,
  PtWeek,
  PtWeeklyRecord,
} from '../../types';
import { formatShortDateVN } from '../../utils/analytics';
import {
  buildPtZaloReportText,
  computePtWeekDashboard,
  formatKm,
  getPtWeekDayColumns,
} from '../../utils/ptAnalytics';
import { copyTextToClipboard } from '../../utils/zaloReport';
import { PhoenixLogo } from '../common/PhoenixLogo';
import { DisplayControls } from '../layout/DisplayControls';
import {
  getPtGroupLeftBorder,
  getPtGroupPill,
  getPtStatusPillClass,
} from './PtStyleHelpers';

interface PtPresentationModeProps {
  ptWeeks: PtWeek[];
  selectedWeekId: string;
  onSelectWeek: (weekId: string) => void;
  members: Member[];
  ptRecords: PtWeeklyRecord[];
  cohortName: string;
  groupNames: Record<GroupId, string>;
  onSelectMember: (member: Member) => void;
  onExit: () => void;
  onNotify: (text: string, tone?: 'success' | 'info') => void;
}

export const PtPresentationMode: React.FC<PtPresentationModeProps> = ({
  ptWeeks,
  selectedWeekId,
  onSelectWeek,
  members,
  ptRecords,
  cohortName,
  groupNames,
  onSelectMember,
  onExit,
  onNotify,
}) => {
  const orderedWeeks = useMemo(
    () => [...ptWeeks].sort((a, b) => a.weekNumber - b.weekNumber),
    [ptWeeks]
  );

  const weekIndex = orderedWeeks.findIndex((w) => w.id === selectedWeekId);
  const currentWeek =
    (weekIndex >= 0
      ? orderedWeeks[weekIndex]
      : orderedWeeks[orderedWeeks.length - 1]) ?? undefined;
  const prevWeek = weekIndex > 0 ? orderedWeeks[weekIndex - 1] : undefined;

  const activeGroupIds = useMemo(
    () =>
      getGroupIds(
        groupNames,
        members.map((m) => m.group)
      ),
    [groupNames, members]
  );

  const summary = useMemo(
    () =>
      computePtWeekDashboard(
        currentWeek,
        prevWeek,
        members,
        ptRecords,
        activeGroupIds
      ),
    [currentWeek, prevWeek, members, ptRecords, activeGroupIds]
  );

  const dayColumns = useMemo(
    () => (currentWeek ? getPtWeekDayColumns(currentWeek.startDate) : []),
    [currentWeek]
  );

  const handleCopyZalo = async () => {
    if (!currentWeek) return;
    const text = buildPtZaloReportText(
      cohortName,
      currentWeek,
      summary,
      groupNames
    );
    const ok = await copyTextToClipboard(text);
    if (ok) {
      onNotify('Đã sao chép tóm tắt tuần gửi Zalo!');
    } else {
      onNotify('Trình duyệt không hỗ trợ sao chép tự động.', 'info');
    }
  };

  return (
    <div className="min-h-screen w-full bg-canvas text-slate-900 px-3 md:px-6 py-4 space-y-5 animate-fade-in">
      {/* Top Presentation Header */}
      <header className="rounded-2xl bg-gradient-to-r from-[#13656B] via-[#177B82] to-[#1C6CA4] text-white border border-[#126268] shadow-soft px-4 sm:px-6 py-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <PhoenixLogo size="lg" />
          <div className="space-y-1 min-w-0">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/15 text-[#FEF0D4] text-xs font-bold uppercase tracking-wider">
              <Presentation className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Trình Chiếu Báo Cáo Zoom • {cohortName || 'Nhân Sinh'}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight truncate text-white">
              Tổng Kết Rèn Luyện Thể Chất{' '}
              {currentWeek ? `— ${currentWeek.title}` : ''}
            </h1>
            {currentWeek && (
              <p className="text-xs sm:text-sm text-white/90 tabular-nums">
                Chu kỳ: {formatShortDateVN(currentWeek.startDate)} đến{' '}
                {formatShortDateVN(currentWeek.endDate)} • Tỷ lệ đạt toàn lớp:{' '}
                <strong>
                  {summary.classTotal.achievedCount}/
                  {summary.classTotal.memberCount} (
                  {summary.classTotal.achievedRate}%)
                </strong>{' '}
                • Tổng Chạy:{' '}
                <strong>{formatKm(summary.classTotal.runKm)} km</strong>
                {summary.classTotal.bikeKm > 0 && (
                  <>
                    {' '}
                    • Tổng Đạp xe:{' '}
                    <strong>{formatKm(summary.classTotal.bikeKm)} km</strong>
                  </>
                )}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <select
            aria-label="Chọn tuần trình chiếu"
            value={currentWeek?.id ?? ''}
            onChange={(e) => onSelectWeek(e.target.value)}
            className="h-10 px-3 rounded-xl bg-white/15 text-white border border-white/25 text-xs sm:text-sm font-bold focus:outline-none [&>option]:bg-surface [&>option]:text-slate-900"
          >
            {orderedWeeks.map((w) => (
              <option key={w.id} value={w.id}>
                {w.title} ({formatShortDateVN(w.startDate)} -{' '}
                {formatShortDateVN(w.endDate)})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void handleCopyZalo()}
            className="h-10 inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-white text-[#177B82] hover:bg-[#E8F8F8] font-bold text-xs sm:text-sm transition-colors"
          >
            <ClipboardCopy className="w-4 h-4" strokeWidth={1.75} />
            <span>Copy tóm tắt gửi Zalo</span>
          </button>

          <DisplayControls variant="inverted" />

          <button
            type="button"
            onClick={onExit}
            className="h-10 inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-[#FEF0D4] hover:bg-[#FDDFA5] text-[#1C1917] font-bold text-xs sm:text-sm transition-colors"
          >
            <Minimize2 className="w-4 h-4" strokeWidth={1.75} />
            <span>Thoát (Esc)</span>
          </button>
        </div>
      </header>

      {/* Khung Tổng Kết Điểm Nhấn Tuần */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {/* 1. Top 3 KM Chạy Cao Nhất Tuần */}
        <div className="rounded-2xl bg-surface border border-slate-200 p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-teal-700">
            <Medal className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            <span>Top 3 KM Chạy Cao Nhất Tuần</span>
          </div>
          {summary.top3Runners.length === 0 ? (
            <p className="text-xs text-slate-500">
              Chưa có số liệu chạy bộ trong tuần.
            </p>
          ) : (
            <div className="space-y-2">
              {summary.top3Runners.map((row, idx) => (
                <div
                  key={row.record.id}
                  className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectMember(row.member)}
                      className="text-left font-bold text-sm text-slate-900 hover:text-teal-700 hover:underline truncate"
                    >
                      #{idx + 1} {row.member.fullName}
                    </button>
                    <span className="shrink-0 font-extrabold text-sm text-teal-700 tabular-nums">
                      {formatKm(row.runKm)} km
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-500">
                    <span>{getGroupDisplayName(row.member.group, groupNames)}</span>
                    {row.bikeKm > 0 && (
                      <span className="inline-flex items-center gap-1 text-sky-700 font-semibold tabular-nums">
                        <Bike className="w-3 h-3" strokeWidth={1.75} />
                        +{formatKm(row.bikeKm)} km đạp xe
                      </span>
                    )}
                  </div>
                  {row.record.note.trim() && (
                    <p className="text-[11px] text-slate-600 whitespace-normal break-words">
                      {row.record.note}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 2. Nhóm có Tỷ lệ Đạt cao nhất */}
        <div className="rounded-2xl bg-surface border border-slate-200 p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-sky-700">
            <Users className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            <span>Nhóm Tỷ Lệ Đạt Cao Nhất</span>
          </div>
          {summary.bestGroups.length === 0 ? (
            <p className="text-xs text-slate-500">Chưa có dữ liệu nhóm.</p>
          ) : (
            <div className="space-y-2">
              {summary.bestGroups.map((g) => (
                <div
                  key={g.group}
                  className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${getPtGroupPill(g.group)}`}
                    >
                      {getGroupDisplayName(g.group, groupNames)}
                    </span>
                    <span className="text-lg font-extrabold text-teal-700 tabular-nums">
                      {g.achievedRate}%
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 tabular-nums">
                    Đạt {g.achievedCount}/{g.memberCount} thành viên • Chạy{' '}
                    <strong>{formatKm(g.runKm)} km</strong>
                    {g.bikeKm > 0 && ` • Đạp xe ${formatKm(g.bikeKm)} km`}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 3. Thành viên Bứt phá */}
        <div className="rounded-2xl bg-surface border border-slate-200 p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-700">
            <TrendingUp className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            <span>Thành Viên Bứt Phá ({summary.breakthroughMembers.length})</span>
          </div>
          {!prevWeek ? (
            <p className="text-xs text-slate-500">
              Cần có dữ liệu tuần liền trước để so sánh mức bứt phá.
            </p>
          ) : summary.breakthroughMembers.length === 0 ? (
            <p className="text-xs text-slate-500">
              Chưa có thành viên vượt số KM chạy tuần trước.
            </p>
          ) : (
            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
              {summary.breakthroughMembers.map((item) => (
                <div
                  key={item.member.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => onSelectMember(item.member)}
                    className="font-bold text-slate-900 hover:text-teal-700 hover:underline truncate text-left"
                  >
                    {item.member.fullName}
                  </button>
                  <span className="shrink-0 font-bold text-emerald-700 tabular-nums">
                    +{formatKm(item.deltaKm)} km ({formatKm(item.prevRunKm)}→
                    {formatKm(item.currRunKm)})
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 4. Danh sách Vinh danh tuần */}
        <div className="rounded-2xl bg-surface border border-slate-200 p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-700">
            <Crown className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            <span>Danh Sách Vinh Danh ({summary.approvedHonorees.length})</span>
          </div>
          {summary.approvedHonorees.length === 0 ? (
            <p className="text-xs text-slate-500">
              Chưa có học viên được duyệt vinh danh trong tuần này.
            </p>
          ) : (
            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
              {summary.approvedHonorees.map((row) => (
                <div
                  key={row.record.id}
                  className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => onSelectMember(row.member)}
                      className="font-extrabold text-amber-900 hover:underline truncate text-left"
                    >
                      {row.member.fullName}
                    </button>
                    <span className="shrink-0 font-bold text-amber-800 tabular-nums">
                      {formatKm(row.runKm)} km
                    </span>
                  </div>
                  <div className="text-[11px] text-amber-800">
                    {getGroupDisplayName(row.member.group, groupNames)}
                    {row.record.note.trim() ? ` • ${row.record.note.trim()}` : ''}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Full-width Read-Only Table */}
      <section className="rounded-2xl bg-surface border border-slate-200 overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[996px] table-fixed border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <th className="py-2.5 px-1 w-[34px] xl:w-[40px] text-center">
                  STT
                </th>
                <th className="py-2.5 px-2 w-[134px] xl:w-[175px] 2xl:w-[215px] text-left">
                  Họ và Tên
                </th>
                <th className="py-2.5 px-1 w-[48px] xl:w-[60px] text-center">
                  Mục tiêu
                </th>
                {dayColumns.map((col) => (
                  <th
                    key={col.key}
                    className="py-2 px-0.5 xl:px-1 w-[53px] xl:w-[66px] 2xl:w-[76px] text-center leading-tight"
                  >
                    <div>{col.weekday}</div>
                    <div className="text-[10px] font-medium text-slate-500 tabular-nums">
                      {col.shortDate}
                    </div>
                  </th>
                ))}
                <th className="py-2.5 px-1.5 xl:px-2 w-[68px] xl:w-[84px] text-right">
                  Tổng Tuần
                </th>
                <th className="py-2.5 px-1 xl:px-1.5 w-[90px] xl:w-[106px] text-center">
                  KQ Đánh Giá
                </th>
                <th className="py-2.5 px-1 xl:px-1.5 w-[96px] xl:w-[114px] text-center">
                  Vinh danh
                </th>
                <th className="py-2.5 px-2 w-[155px] xl:w-[195px] 2xl:w-[250px] text-left">
                  Ghi chú
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {activeGroupIds.map((groupId) => {
                const groupRows = summary.rows.filter(
                  (r) => r.member.group === groupId
                );
                const gs = summary.groupSummaries.find(
                  (g) => g.group === groupId
                );
                if (groupRows.length === 0) return null;

                return (
                  <React.Fragment key={groupId}>
                    {groupRows.map((row) => (
                      <tr
                        key={row.record.id}
                        className={`${getPtGroupLeftBorder(groupId)} bg-surface hover:bg-slate-50`}
                      >
                        <td className="py-2 px-1.5 text-center font-bold text-slate-500 tabular-nums">
                          {row.member.stt}
                        </td>
                        <td className="py-2 px-2">
                          <button
                            type="button"
                            onClick={() => onSelectMember(row.member)}
                            className="text-left font-bold text-slate-900 hover:text-teal-700 hover:underline whitespace-normal break-words leading-snug"
                          >
                            {row.member.fullName}
                          </button>
                        </td>
                        <td className="py-2 px-1 text-center font-semibold text-slate-600 tabular-nums">
                          {row.member.finalGoal || '—'}
                        </td>
                        {dayColumns.map((col) => {
                          const entry = row.record.dailyLogs[col.key];
                          const isBike = entry?.sport === 'bike';
                          const hasKm = (entry?.km ?? 0) > 0;
                          return (
                            <td
                              key={col.key}
                              className="py-1.5 px-1 text-center tabular-nums"
                            >
                              <span
                                className={`inline-flex items-center justify-center gap-0.5 w-full py-1 rounded-md text-xs font-semibold ${
                                  isBike && hasKm
                                    ? 'bg-sky-50 text-sky-900 border border-sky-300'
                                    : hasKm
                                      ? 'text-slate-900'
                                      : 'text-slate-400'
                                }`}
                              >
                                {isBike && hasKm && (
                                  <Bike className="w-3 h-3 shrink-0" strokeWidth={1.75} />
                                )}
                                <span>{hasKm ? formatKm(entry.km) : '—'}</span>
                              </span>
                            </td>
                          );
                        })}
                        <td className="py-2 px-2 text-right tabular-nums">
                          <div className="font-extrabold text-teal-700">
                            {formatKm(row.runKm)} km
                          </div>
                          {row.bikeKm > 0 && (
                            <div className="inline-flex items-center gap-0.5 text-[10px] font-bold text-sky-700">
                              <Bike className="w-3 h-3" strokeWidth={1.75} />
                              <span>+{formatKm(row.bikeKm)} km</span>
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-1.5 text-center">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${getPtStatusPillClass(
                              row.record.status
                            )}`}
                          >
                            {row.record.status}
                          </span>
                        </td>
                        <td className="py-2 px-1.5 text-center">
                          {row.record.nominationStatus === 'approved' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border bg-amber-100 text-amber-900 border-amber-300">
                              <Award className="w-3 h-3 shrink-0" strokeWidth={1.75} />
                              <span>Duyệt vinh danh</span>
                            </span>
                          ) : row.record.nominationStatus === 'pending' ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border bg-slate-100 text-slate-600 border-slate-200">
                              Chờ BTC duyệt
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-2 px-2 text-xs text-slate-700 whitespace-normal break-words">
                          {row.record.note}
                        </td>
                      </tr>
                    ))}

                    {gs && (
                      <tr className="bg-slate-50 font-bold text-slate-800">
                        <td colSpan={3} className="py-2 px-3 text-left">
                          Tổng {getGroupDisplayName(groupId, groupNames)} (
                          {gs.memberCount} HV)
                        </td>
                        <td
                          colSpan={7}
                          className="py-2 px-2 text-right tabular-nums text-xs text-slate-500"
                        >
                          Đạt {gs.achievedCount}/{gs.memberCount} (
                          {gs.achievedRate}%)
                        </td>
                        <td className="py-2 px-2 text-right tabular-nums">
                          <div className="text-teal-700">
                            {formatKm(gs.runKm)} km
                          </div>
                          {gs.bikeKm > 0 && (
                            <div className="text-[10px] text-sky-700">
                              +{formatKm(gs.bikeKm)} km đạp
                            </div>
                          )}
                        </td>
                        <td
                          colSpan={3}
                          className="py-2 px-2 text-left text-xs text-slate-600"
                        >
                          Tổng nhóm: {formatKm(gs.totalKm)} km
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}

              {summary.rows.length > 0 && (
                <tr className="bg-teal-50 font-extrabold text-teal-900 border-t-2 border-teal-200">
                  <td colSpan={3} className="py-2.5 px-3 text-left">
                    TỔNG TOÀN LỚP ({summary.classTotal.memberCount} HV)
                  </td>
                  <td colSpan={7} className="py-2.5 px-2 text-right tabular-nums">
                    Đạt {summary.classTotal.achievedCount}/
                    {summary.classTotal.memberCount} (
                    {summary.classTotal.achievedRate}%)
                  </td>
                  <td className="py-2.5 px-2 text-right tabular-nums">
                    <div>{formatKm(summary.classTotal.runKm)} km</div>
                    {summary.classTotal.bikeKm > 0 && (
                      <div className="text-[11px] text-sky-700">
                        +{formatKm(summary.classTotal.bikeKm)} km đạp
                      </div>
                    )}
                  </td>
                  <td colSpan={3} className="py-2.5 px-2 text-left text-xs">
                    Tổng quãng đường lớp: {formatKm(summary.classTotal.totalKm)} km
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
