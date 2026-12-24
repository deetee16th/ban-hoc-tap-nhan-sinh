import React, { useMemo } from 'react';
import {
  ArrowRight,
  Award,
  ClipboardCopy,
  Crown,
} from 'lucide-react';
import {
  AuthLevel,
  getGroupDisplayName,
  getGroupVisualMeta,
  GroupId,
  LearningHonorRecord,
  Member,
  WeekConfig,
} from '../../types';
import { canApproveLearningHonor } from '../../utils/auth';
import { copyTextToClipboard } from '../../utils/zaloReport';
import { MemberFunAvatar } from '../common/MemberFunAvatar';

interface LearningHonorBoardProps {
  week: WeekConfig | undefined;
  weekNumber: number;
  members: Member[];
  learningHonors: LearningHonorRecord[];
  groupNames: Record<GroupId, string>;
  cohortName: string;
  authLevel: AuthLevel;
  lockedGroup: GroupId | null;
  visibleGroupFilter: GroupId | null;
  presentationMode?: boolean;
  onOpenHonorManagement?: () => void;
  onNotify: (text: string, tone?: 'success' | 'info') => void;
}

export const LearningHonorBoard: React.FC<LearningHonorBoardProps> = ({
  week,
  weekNumber,
  members,
  learningHonors,
  groupNames,
  cohortName,
  authLevel,
  lockedGroup,
  visibleGroupFilter,
  presentationMode = false,
  onOpenHonorManagement,
  onNotify,
}) => {
  const canApprove = canApproveLearningHonor(authLevel);
  const isGroupOfficer =
    authLevel === 'group' || authLevel === 'group_officer';
  const canAccessHonorManager =
    !presentationMode &&
    Boolean(onOpenHonorManagement) &&
    (canApprove || isGroupOfficer);

  const memberById = useMemo(
    () => new Map<string, Member>(members.map((m) => [m.id, m])),
    [members]
  );

  const weekHonors = useMemo(() => {
    return learningHonors
      .filter((h) => h.weekNumber === weekNumber && h.nominationStatus !== 'none')
      .map((honor) => ({
        honor,
        member: memberById.get(honor.memberId),
      }))
      .filter(
        (item): item is { honor: LearningHonorRecord; member: Member } =>
          item.member !== undefined &&
          (!visibleGroupFilter || item.member.group === visibleGroupFilter)
      )
      .sort((a, b) => a.member.stt - b.member.stt);
  }, [learningHonors, weekNumber, memberById, visibleGroupFilter]);

  const approvedList = useMemo(
    () => weekHonors.filter((x) => x.honor.nominationStatus === 'approved'),
    [weekHonors]
  );

  const pendingCountForViewer = useMemo(() => {
    return weekHonors.filter((x) => {
      if (x.honor.nominationStatus !== 'pending') return false;
      if (canApprove) return true;
      if (isGroupOfficer && lockedGroup) return x.member.group === lockedGroup;
      return false;
    }).length;
  }, [weekHonors, canApprove, isGroupOfficer, lockedGroup]);

  // Ở chế độ công khai hoặc trình chiếu Zoom: nếu chưa có kết quả được duyệt vinh danh thì ẩn hoàn toàn
  if (approvedList.length === 0 && !canAccessHonorManager) {
    return null;
  }

  const handleCopyHonorZalo = async () => {
    if (approvedList.length === 0) return;
    const safeCohort = cohortName.trim() || 'Nhân Sinh';
    const weekTitle = week?.label ?? `Tuần ${weekNumber}`;
    const lines = [
      `VINH DANH HỌC TẬP — ${safeCohort.toUpperCase()} (${weekTitle.toUpperCase()})`,
      week?.topic ? `Chủ đề: ${week.topic}` : '',
      '',
      ...approvedList.map((item, idx) => {
        const gLabel = getGroupDisplayName(item.member.group, groupNames);
        const reasonPart = item.honor.reason.trim()
          ? ` - ${item.honor.reason.trim()}`
          : '';
        return `${idx + 1}. ${item.member.fullName} (${gLabel})${reasonPart}`;
      }),
    ].filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''));

    const ok = await copyTextToClipboard(lines.join('\n'));
    if (ok) {
      onNotify('Đã sao chép danh sách Vinh danh Học tập gửi Zalo!');
    } else {
      onNotify('Trình duyệt không hỗ trợ sao chép tự động.', 'info');
    }
  };

  return (
    <section className="bg-surface rounded-2xl border border-slate-200 shadow-soft p-4 sm:p-5 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
            <Crown className="w-4 h-4" strokeWidth={1.75} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2
                className={`font-extrabold text-slate-900 tracking-tight ${
                  presentationMode
                    ? 'text-2xl sm:text-3xl'
                    : 'text-base sm:text-lg'
                }`}
              >
                Vinh Danh Học Tập {week?.label ?? `Tuần ${weekNumber}`}
              </h2>
              {approvedList.length > 0 && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300 tabular-nums">
                  {approvedList.length} học viên tiêu biểu
                </span>
              )}
              {canAccessHonorManager && pendingCountForViewer > 0 && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 tabular-nums">
                  {pendingCountForViewer} đề xuất chờ duyệt
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Các học viên giữ trọn kỷ luật, nỗ lực chuyển hóa và lan tỏa năng lượng tích cực trong tuần
            </p>
          </div>
        </div>

        {/* Read-only actions + Quick shortcut to Quản Lý Lớp */}
        {!presentationMode && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canApprove && approvedList.length > 0 && (
              <button
                type="button"
                onClick={() => void handleCopyHonorZalo()}
                className="h-9 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 font-bold text-xs inline-flex items-center gap-1.5 transition-colors"
              >
                <ClipboardCopy className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Copy gửi Zalo</span>
              </button>
            )}

            {canAccessHonorManager && onOpenHonorManagement && (
              <button
                type="button"
                onClick={onOpenHonorManagement}
                className="h-9 px-3.5 rounded-xl bg-[#237A56] hover:bg-[#1B6144] text-white font-bold text-xs inline-flex items-center gap-1.5 transition-colors"
              >
                <span>
                  {canApprove
                    ? 'Quản lý Đề xuất & Duyệt vinh danh'
                    : 'Đề xuất vinh danh nhóm'}
                </span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            )}
          </div>
        )}
      </div>

      {approvedList.length === 0 ? (
        <div className="rounded-xl bg-slate-50 border border-dashed border-slate-200 px-4 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-slate-600">
          <span>
            Chưa có học viên được công bố vinh danh trong{' '}
            <strong>{week?.label ?? `Tuần ${weekNumber}`}</strong>.
            {pendingCountForViewer > 0
              ? ` Hiện có ${pendingCountForViewer} đề xuất đang chờ Ban Học Tập xét duyệt tại tab Quản Lý Lớp.`
              : ' Vào tab Quản Lý Lớp để đề xuất và duyệt vinh danh học viên tiêu biểu.'}
          </span>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {approvedList.map(({ honor, member }) => {
            const meta = getGroupVisualMeta(member.group);
            return (
              <div
                key={honor.id}
                className="rounded-xl border border-amber-300 bg-amber-50/45 p-3.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <MemberFunAvatar
                      memberId={member.id}
                      fullName={member.fullName}
                      avatarUrl={member.avatarUrl}
                      sizeClass={presentationMode ? 'w-11 h-11' : 'w-10 h-10'}
                      ringClass="ring-2 ring-amber-400"
                    />
                    <div className="min-w-0">
                      <div
                        className={`font-extrabold text-slate-900 truncate ${
                          presentationMode ? 'text-base sm:text-lg' : 'text-sm'
                        }`}
                      >
                        {member.fullName}
                      </div>
                      <span
                        className={`inline-flex items-center mt-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${meta.badgeBg} ${meta.badgeText} ${meta.badgeBorder}`}
                      >
                        {getGroupDisplayName(member.group, groupNames)}
                      </span>
                    </div>
                  </div>

                  <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border bg-amber-100 text-amber-900 border-amber-300">
                    <Award className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>Vinh danh</span>
                  </span>
                </div>

                {honor.reason.trim() && (
                  <p
                    className={`text-slate-700 leading-relaxed whitespace-normal break-words ${
                      presentationMode ? 'text-sm' : 'text-xs'
                    }`}
                  >
                    {honor.reason}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
