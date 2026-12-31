import React, { useEffect, useState } from 'react';
import {
  AuthLevel,
  GroupId,
  Member,
  PtRecordPatch,
  PtSubTabId,
  PtWeek,
  PtWeeklyRecord,
  UiSettings,
  UserAccount,
} from '../../types';
import {
  canAccessPtManageTab,
  canDeletePtWeek,
  canManagePt,
  canManagePtSettings,
} from '../../utils/auth';
import { pickDefaultPtWeekId } from '../../utils/analytics';
import { GameshowModal } from './GameshowModal';
import { MemberJourneyModal } from './MemberJourneyModal';
import { PtMembersView } from './PtMembersView';
import { PtTrackerView } from './PtTrackerView';
import { PtWeekFormModal } from './PtWeekFormModal';

interface PhysicalTrainingModuleProps {
  subTab: PtSubTabId;
  selectedWeekId: string;
  onSelectWeekId: (weekId: string) => void;
  authLevel: AuthLevel;
  lockedGroup: GroupId | null;
  members: Member[];
  ptWeeks: PtWeek[];
  ptRecords: PtWeeklyRecord[];
  accounts?: UserAccount[];
  uiSettings: UiSettings;
  isGameshowOpen: boolean;
  onOpenGameshowModal: () => void;
  onCloseGameshowModal: () => void;
  onClickGameshow: () => void;
  onOpenPresentation: () => void;
  onOpenLogin: () => void;
  onSelectSubTab: (tab: PtSubTabId) => void;
  onSaveMember: (member: Member) => void;
  onDeleteMember: (memberId: string) => void;
  onCreatePtWeek: (input: {
    weekNumber: number;
    title: string;
    startDate: string;
    endDate: string;
  }) => Promise<PtWeek>;
  onUpdatePtWeek: (week: PtWeek) => Promise<void>;
  onDeletePtWeek: (weekId: string) => Promise<void>;
  onSyncMembersToWeek: (weekId: string) => Promise<number>;
  onSavePtRecord: (record: PtWeeklyRecord) => Promise<void>;
  onPatchPtRecord: (patch: PtRecordPatch) => Promise<void>;
  onDeletePtRecord: (weekId: string, memberId: string) => Promise<void>;
  onSavePtSystemSettings: (input: {
    cohortName: string;
    gameshowUrl: string;
  }) => Promise<void>;
  onSaveUiSettings: (settings: UiSettings) => void;
  onTogglePhysicalPrevHonors: () => void;
  onJumpToAccountAdmin?: () => void;
  onNotify: (text: string, tone?: 'success' | 'info') => void;
}

export const PhysicalTrainingModule: React.FC<PhysicalTrainingModuleProps> = ({
  subTab,
  selectedWeekId,
  onSelectWeekId,
  authLevel,
  lockedGroup,
  members,
  ptWeeks,
  ptRecords,
  accounts = [],
  uiSettings,
  isGameshowOpen,
  onCloseGameshowModal,
  onClickGameshow,
  onOpenPresentation,
  onOpenLogin,
  onSelectSubTab,
  onSaveMember,
  onDeleteMember,
  onCreatePtWeek,
  onUpdatePtWeek,
  onDeletePtWeek,
  onSyncMembersToWeek,
  onSavePtRecord,
  onPatchPtRecord,
  onDeletePtRecord,
  onSavePtSystemSettings,
  onSaveUiSettings,
  onTogglePhysicalPrevHonors,
  onJumpToAccountAdmin,
  onNotify,
}) => {
  const isCommittee = canManagePt(authLevel);
  const canOpenManage = canAccessPtManageTab(authLevel);
  const canEditSettings = canManagePtSettings(authLevel);
  const cohortName = uiSettings.cohortName?.trim() || 'Nhân Sinh';

  const [journeyMember, setJourneyMember] = useState<Member | null>(null);
  const [weekModalState, setWeekModalState] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    editingWeek: PtWeek | null;
  }>({ open: false, mode: 'create', editingWeek: null });

  // Đảm bảo selectedWeekId luôn trỏ tới tuần hợp lệ
  useEffect(() => {
    if (ptWeeks.length === 0) {
      if (selectedWeekId !== '') onSelectWeekId('');
      return;
    }
    if (!ptWeeks.some((w) => w.id === selectedWeekId)) {
      onSelectWeekId(pickDefaultPtWeekId(ptWeeks));
    }
  }, [ptWeeks, selectedWeekId, onSelectWeekId]);

  return (
    <div className="animate-fade-in">
      {subTab === 'tracker' && (
        <PtTrackerView
          ptWeeks={ptWeeks}
          selectedWeekId={selectedWeekId}
          onSelectWeek={onSelectWeekId}
          members={members}
          ptRecords={ptRecords}
          authLevel={authLevel}
          lockedGroup={lockedGroup}
          cohortName={cohortName}
          groupNames={uiSettings.groupNames}
          showPhysicalPrevHonors={uiSettings.showPhysicalPrevHonors}
          onTogglePhysicalPrevHonors={onTogglePhysicalPrevHonors}
          onOpenHonorManagement={
            isCommittee ? () => onSelectSubTab('members') : undefined
          }
          onSelectMember={setJourneyMember}
          onOpenCreateWeek={() =>
            setWeekModalState({
              open: true,
              mode: 'create',
              editingWeek: null,
            })
          }
          onOpenEditWeek={(week) =>
            setWeekModalState({
              open: true,
              mode: 'edit',
              editingWeek: week,
            })
          }
          onSyncMembers={async (weekId) => {
            const count = await onSyncMembersToWeek(weekId);
            if (count > 0) {
              onNotify(`Đã đồng bộ ${count} thành viên mới vào tuần hiện tại.`);
            } else {
              onNotify(
                'Tất cả thành viên đang tập đã có mặt trong tuần này.',
                'info'
              );
            }
          }}
          onClickGameshow={onClickGameshow}
          onOpenPresentation={onOpenPresentation}
          onOpenLogin={onOpenLogin}
          onSaveRecord={onSavePtRecord}
          onPatchRecord={onPatchPtRecord}
          onNotify={onNotify}
        />
      )}

      {(subTab === 'members' || subTab === 'settings') && canOpenManage && (
        <PtMembersView
          authLevel={authLevel}
          lockedGroup={lockedGroup}
          members={members}
          ptWeeks={ptWeeks}
          selectedWeekId={selectedWeekId}
          onSelectWeek={onSelectWeekId}
          ptRecords={ptRecords}
          accounts={accounts}
          uiSettings={uiSettings}
          onSaveMember={onSaveMember}
          onDeleteMember={onDeleteMember}
          onSavePtRecord={onSavePtRecord}
          onPatchPtRecord={onPatchPtRecord}
          onDeleteRecordFromWeek={onDeletePtRecord}
          onOpenCreateWeek={() =>
            setWeekModalState({
              open: true,
              mode: 'create',
              editingWeek: null,
            })
          }
          onOpenEditWeek={(week) =>
            setWeekModalState({
              open: true,
              mode: 'edit',
              editingWeek: week,
            })
          }
          canDeleteWeek={canDeletePtWeek(authLevel)}
          onDeleteWeek={onDeletePtWeek}
          onSyncMembers={async (weekId) => {
            const count = await onSyncMembersToWeek(weekId);
            if (count > 0) {
              onNotify(`Đã đồng bộ ${count} thành viên mới vào tuần hiện tại.`);
            } else {
              onNotify(
                'Tất cả thành viên đang tập đã có mặt trong tuần này.',
                'info'
              );
            }
          }}
          onSavePtSystemSettings={onSavePtSystemSettings}
          onSaveUiSettings={onSaveUiSettings}
          onTogglePhysicalPrevHonors={onTogglePhysicalPrevHonors}
          onJumpToAccountAdmin={onJumpToAccountAdmin}
          onSelectMember={setJourneyMember}
          onNotify={onNotify}
        />
      )}

      {/* Modals */}
      <MemberJourneyModal
        member={journeyMember}
        ptWeeks={ptWeeks}
        ptRecords={ptRecords}
        groupNames={uiSettings.groupNames}
        onClose={() => setJourneyMember(null)}
      />

      <PtWeekFormModal
        isOpen={weekModalState.open}
        mode={weekModalState.mode}
        existingWeeks={ptWeeks}
        editingWeek={weekModalState.editingWeek}
        ptRecords={ptRecords}
        canDelete={canDeletePtWeek(authLevel)}
        onClose={() => setWeekModalState((prev) => ({ ...prev, open: false }))}
        onSaveCreate={async (input) => {
          const created = await onCreatePtWeek(input);
          onSelectWeekId(created.id);
          onNotify(`Đã tạo ${created.title} và khởi tạo danh sách thành viên.`);
        }}
        onSaveEdit={async (week) => {
          await onUpdatePtWeek(week);
          onNotify(`Đã cập nhật thông tin ${week.title}.`);
        }}
        onDeleteWeek={async (weekId) => {
          await onDeletePtWeek(weekId);
          onNotify('Đã xóa tuần thể chất.', 'info');
        }}
      />

      <GameshowModal
        isOpen={isGameshowOpen}
        isAdmin={canEditSettings}
        currentUrl={uiSettings.gameshowUrl}
        onClose={onCloseGameshowModal}
        onSaveUrl={async (url) => {
          await onSavePtSystemSettings({
            cohortName,
            gameshowUrl: url,
          });
          onNotify('Đã lưu link Đấu Trường Vinh Danh!');
        }}
      />
    </div>
  );
};
