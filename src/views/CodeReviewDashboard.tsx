import React, { useState } from 'react';
import { useTaskUrlParams } from '../hooks/useTaskUrlParams';
import { useTasks } from '../hooks/entities/useTasks';
import { Header } from '../components/layout/Header';
import { TaskTable } from '../components/tasks/TaskTable';
import { TaskDetailPanel } from '../components/tasks/TaskDetailPanel';
import { ApproveAndTagModal } from '../components/actions/ApproveAndTagModal';
import { DevolverModal } from '../components/actions/DevolverModal';
import { BatchActionsBar } from '../components/actions/BatchActionsBar';
import { FlushModal } from '../components/actions/FlushModal';
import { BranchMapModal } from '../components/actions/BranchMapModal';
import { useBranchMap } from '../hooks/entities/useBranchMap';
import { useQueryClient } from '@tanstack/react-query';
import type { AppPage } from '../hooks/useAppPage';
import type { ReturnReasonId } from '../utils/mergePolicy';
import { GitPullRequest } from 'lucide-react';

interface CodeReviewDashboardProps {
  page?: AppPage;
  onChangePage?: (page: AppPage) => void;
}

export const CodeReviewDashboard: React.FC<CodeReviewDashboardProps> = ({
  page = 'review',
  onChangePage,
}) => {
  const { status, search, taskId, mrId } = useTaskUrlParams();
  const { tasks, isFetching, refetch } = useTasks({
    status,
    search,
  });
  const queryClient = useQueryClient();
  useBranchMap();

  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [isFlushOpen, setIsFlushOpen] = useState<boolean>(false);
  const [isBranchMapOpen, setIsBranchMapOpen] = useState(false);
  const [modalTask, setModalTask] = useState<{
    mode: 'approve' | 'reject';
    taskId: string;
    taskCustomId?: string;
    mrIid?: number;
    withoutAdvancing?: boolean;
    slimConfirm?: boolean;
  } | null>(null);
  const [devolverModal, setDevolverModal] = useState<{
    taskId: string;
    taskCustomId?: string;
    taskName?: string;
    reasonId?: ReturnReasonId;
  } | null>(null);

  const selectedTask = tasks.find((t) => t.id === taskId || t.custom_id === taskId) || null;

  const handleRefresh = () => {
    refetch();
    queryClient.invalidateQueries();
  };

  const handleOpenApproveModal = (
    taskId: string,
    customId?: string,
    mrIid?: number,
    withoutAdvancing?: boolean,
    slimConfirm?: boolean,
  ) => {
    setModalTask({
      mode: 'approve',
      taskId,
      taskCustomId: customId,
      mrIid,
      withoutAdvancing,
      slimConfirm,
    });
  };

  const handleOpenCorrectionModal = (taskId: string, customId?: string, mrIid?: number) => {
    setModalTask({ mode: 'reject', taskId, taskCustomId: customId, mrIid });
  };

  const handleOpenDevolverModal = (
    taskId: string,
    customId?: string,
    reasonId?: ReturnReasonId,
  ) => {
    const task = tasks.find((t) => t.id === taskId || t.custom_id === taskId);
    setDevolverModal({
      taskId,
      taskCustomId: customId,
      taskName: task?.name,
      reasonId,
    });
  };

  const isViewingDiff = Boolean(mrId);

  return (
    <div className="h-dvh bg-background text-foreground flex flex-col font-sans overflow-hidden">
      <Header
        taskCount={tasks.length}
        isFetching={isFetching}
        onRefresh={handleRefresh}
        onOpenFlushModal={() => setIsFlushOpen(true)}
        onOpenBranchMap={() => setIsBranchMapOpen(true)}
        page={page}
        onChangePage={onChangePage}
      />

      <main className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden bg-background">
        {!(isViewingDiff && isExpanded) && (
          <div className="w-full lg:w-[380px] xl:w-[410px] shrink-0 border-b lg:border-b-0 lg:border-r bg-sidebar flex flex-col min-h-0 max-lg:max-h-[46%]">
            <TaskTable />
          </div>
        )}

        <div className="flex-1 min-w-0 bg-background flex flex-col min-h-0 overflow-hidden">
          {selectedTask ? (
            <TaskDetailPanel
              onOpenApproveModal={handleOpenApproveModal}
              onOpenCorrectionModal={handleOpenCorrectionModal}
              onOpenDevolverModal={handleOpenDevolverModal}
              isExpanded={isExpanded}
              onToggleExpand={() => setIsExpanded(!isExpanded)}
            />
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center gap-2 px-8 text-center">
              <GitPullRequest className="size-8 text-muted-foreground/45" strokeWidth={1.5} />
              <p className="text-sm font-medium text-foreground">Nenhuma tarefa selecionada</p>
              <p className="text-xs text-muted-foreground max-w-[240px] leading-relaxed">
                Escolha uma tarefa na fila para revisar os merge requests.
              </p>
            </div>
          )}
        </div>
      </main>

      {/* Approve & Tag / Correction Modal */}
      {modalTask && (
        <ApproveAndTagModal
          isOpen={!!modalTask}
          mode={modalTask.mode}
          taskId={modalTask.taskId}
          taskCustomId={modalTask.taskCustomId}
          mrIid={modalTask.mrIid}
          initialWithoutAdvancing={modalTask.withoutAdvancing}
          slimConfirm={modalTask.slimConfirm}
          onClose={() => setModalTask(null)}
          onSuccess={() => handleRefresh()}
          onRequestDevolver={(reasonId) => {
            const { taskId: tid, taskCustomId } = modalTask;
            setModalTask(null);
            handleOpenDevolverModal(tid, taskCustomId, reasonId);
          }}
        />
      )}

      {devolverModal && (
        <DevolverModal
          isOpen={!!devolverModal}
          taskId={devolverModal.taskId}
          taskCustomId={devolverModal.taskCustomId}
          taskName={devolverModal.taskName}
          initialReasonId={devolverModal.reasonId}
          onClose={() => setDevolverModal(null)}
          onSuccess={() => handleRefresh()}
        />
      )}

      {/* Flush Processing Modal */}
      <FlushModal
        isOpen={isFlushOpen}
        onClose={() => setIsFlushOpen(false)}
        onSuccess={() => handleRefresh()}
      />

      <BranchMapModal isOpen={isBranchMapOpen} onClose={() => setIsBranchMapOpen(false)} />

      {/* Floating Batch Actions Bar */}
      <BatchActionsBar
        selectedTaskIds={selectedTaskIds}
        onClearSelection={() => setSelectedTaskIds([])}
        onSuccess={() => handleRefresh()}
      />
    </div>
  );
};
