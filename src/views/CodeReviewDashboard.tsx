import React, { useState } from 'react';
import { useTaskUrlParams } from '../hooks/useTaskUrlParams';
import { useTasks } from '../hooks/entities/useTasks';
import { Header } from '../components/layout/Header';
import { TaskTable } from '../components/tasks/TaskTable';
import { TaskDetailPanel } from '../components/tasks/TaskDetailPanel';
import { ApproveAndTagModal } from '../components/actions/ApproveAndTagModal';
import { BatchActionsBar } from '../components/actions/BatchActionsBar';
import { FlushModal } from '../components/actions/FlushModal';
import { useQueryClient } from '@tanstack/react-query';
import type { AppPage } from '../hooks/useAppPage';

interface CodeReviewDashboardProps {
  page?: AppPage;
  onChangePage?: (page: AppPage) => void;
}

export const CodeReviewDashboard: React.FC<CodeReviewDashboardProps> = ({
  page = 'review',
  onChangePage,
}) => {
  const { status, search, taskId, mrId, showBackend } = useTaskUrlParams();
  const { tasks, isFetching, refetch } = useTasks({
    status,
    search,
    showBackend,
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
    withoutAdvancing?: boolean
  ) => {
    setModalTask({ mode: 'approve', taskId, taskCustomId: customId, mrIid, withoutAdvancing });
  };

  const handleOpenCorrectionModal = (taskId: string, customId?: string, mrIid?: number) => {
    setModalTask({ mode: 'reject', taskId, taskCustomId: customId, mrIid });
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
          } flex flex-col h-[calc(100vh-6rem)] overflow-y-auto transition-all relative`}
        >
          {selectedTask ? (
            <TaskDetailPanel
              onOpenApproveModal={handleOpenApproveModal}
              onOpenCorrectionModal={handleOpenCorrectionModal}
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
          onClose={() => setModalTask(null)}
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
