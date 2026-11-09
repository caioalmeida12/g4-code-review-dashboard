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
import { useQueryClient } from '@tanstack/react-query';
import type { AppPage } from '../hooks/useAppPage';
import type { ReturnReasonId } from '../utils/mergePolicy';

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

  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [isFlushOpen, setIsFlushOpen] = useState<boolean>(false);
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
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      <Header
        taskCount={tasks.length}
        isFetching={isFetching}
        onRefresh={handleRefresh}
        onOpenFlushModal={() => setIsFlushOpen(true)}
        page={page}
        onChangePage={onChangePage}
      />

      <main className="flex-1 p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 overflow-hidden">
        {/* Left Column: Task Table */}
        {!(isViewingDiff && isExpanded) && (
          <div className={`${isViewingDiff ? 'lg:col-span-4' : 'lg:col-span-5'} flex flex-col h-[calc(100vh-6rem)] transition-all`}>
            <TaskTable />
          </div>
        )}

        {/* Right Column: Task Detail Panel & MR Diff */}
        <div
          className={`${
            isViewingDiff && isExpanded
              ? 'lg:col-span-12'
              : isViewingDiff
              ? 'lg:col-span-8'
              : 'lg:col-span-7'
          } flex flex-col h-[calc(100vh-6rem)] overflow-hidden transition-all relative`}
        >
          {selectedTask ? (
            <TaskDetailPanel
              onOpenApproveModal={handleOpenApproveModal}
              onOpenCorrectionModal={handleOpenCorrectionModal}
              onOpenDevolverModal={handleOpenDevolverModal}
              isExpanded={isExpanded}
              onToggleExpand={() => setIsExpanded(!isExpanded)}
            />
          ) : (
            <div className="h-full bg-slate-900 border border-slate-800 rounded-xl flex items-center justify-center text-slate-500 p-8 text-center">
              <div>
                <p className="font-semibold text-slate-400 mb-1">Nenhuma tarefa selecionada</p>
                <p className="text-xs">
                  Selecione uma tarefa na tabela à esquerda para visualizar detalhes, MRs e diffs de código.
                </p>
              </div>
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

      {/* Floating Batch Actions Bar */}
      <BatchActionsBar
        selectedTaskIds={selectedTaskIds}
        onClearSelection={() => setSelectedTaskIds([])}
        onSuccess={() => handleRefresh()}
      />
    </div>
  );
};
