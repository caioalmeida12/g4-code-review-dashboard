import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  useMRDiffs,
  useMRComments,
  useAddMRComment,
  useMRViewedFiles,
  useToggleMRFileViewed,
} from '../../hooks/entities/useMRs';
import { useReturnToCorrectionForConflict } from '../../hooks/entities/useCRActions';
import {
  areAllDiffFilesViewed,
  getNextDiffFileToSelect,
  getReviewableDiffPaths,
} from '../../utils/mrUtils';
import { InlineCommentForm } from './InlineCommentForm';
import type { CommentFormData } from './InlineCommentForm';
import {
  FileCode,
  MessageSquarePlus,
  Clock,
  Check,
  User,
  Folder,
  FolderOpen,
  ChevronRight,
  ChevronDown,
  Search,
  FilePlus,
  FileEdit,
  FileX,
  FileText,
  CheckCircle2,
  Circle,
  ExternalLink,
  GitPullRequest,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';
import type { MRFileDiff } from '../../types/mr';

interface MRDiffViewerProps {
  mrIid: number;
  projectPath?: string;
  webUrl?: string;
  hasConflict?: boolean;
  taskId?: string;
  targetBranch?: string;
  mrTitle?: string;
  /** Chamado quando o estado "todos os arquivos vistos" muda (inclui carga inicial e desmarcar). */
  onDiffFullyViewedChange?: (fullyViewed: boolean) => void;
  /** Chamado só quando o usuário acaba de marcar o último arquivo (ex.: ir ao próximo MR). */
  onAllFilesViewed?: () => void;
}

export interface ParsedDiffLine {
  lineIndex: number;
  content: string;
  type: 'header' | 'addition' | 'deletion' | 'normal';
  oldLine: number | null;
  newLine: number | null;
}

export interface DiffStats {
  additions: number;
  deletions: number;
}

export type FileStatusType = 'new' | 'modified' | 'deleted' | 'renamed';

export function calculateFileDiffStats(diffText: string): DiffStats {
  if (!diffText) return { additions: 0, deletions: 0 };
  let additions = 0;
  let deletions = 0;
  const rawLines = diffText.split('\n');
  for (const line of rawLines) {
    if (line.startsWith('+') && !line.startsWith('+++')) {
      additions++;
    } else if (line.startsWith('-') && !line.startsWith('---')) {
      deletions++;
    }
  }
  return { additions, deletions };
}

export function getFileStatus(diff: MRFileDiff): { status: FileStatusType; label: string; badgeColor: string } {
  if (diff.new_file) {
    return { status: 'new', label: 'Novo', badgeColor: 'bg-emerald-950/80 text-emerald-400 border-emerald-800/50' };
  }
  if (diff.deleted_file) {
    return { status: 'deleted', label: 'Deletado', badgeColor: 'bg-rose-950/80 text-rose-400 border-rose-800/50' };
  }
  if (diff.renamed_file) {
    return { status: 'renamed', label: 'Renomeado', badgeColor: 'bg-purple-950/80 text-purple-400 border-purple-800/50' };
  }
  return { status: 'modified', label: 'Modificado', badgeColor: 'bg-amber-950/80 text-amber-400 border-amber-800/50' };
}

export function parseDiff(diffText: string): ParsedDiffLine[] {
  if (!diffText) return [];

  const rawLines = diffText.split('\n');
  const result: ParsedDiffLine[] = [];

  let currentOldLine = 0;
  let currentNewLine = 0;

  for (let i = 0; i < rawLines.length; i++) {
    const lineContent = rawLines[i];
    const lineIndex = i + 1;

    if (lineContent.startsWith('@@')) {
      const matchNew = lineContent.match(/@@\s*-\d+(?:,\d+)?\s+\+(\d+)(?:,\d+)?\s*@@/);
      if (matchNew) {
        currentNewLine = parseInt(matchNew[1], 10);
      }
      const matchOld = lineContent.match(/@@\s*-(\d+)(?:,\d+)?/);
      if (matchOld) {
        currentOldLine = parseInt(matchOld[1], 10);
      }

      result.push({
        lineIndex,
        content: lineContent,
        type: 'header',
        oldLine: null,
        newLine: null,
      });
    } else if (lineContent.startsWith('+')) {
      result.push({
        lineIndex,
        content: lineContent,
        type: 'addition',
        oldLine: null,
        newLine: currentNewLine,
      });
      currentNewLine++;
    } else if (lineContent.startsWith('-')) {
      result.push({
        lineIndex,
        content: lineContent,
        type: 'deletion',
        oldLine: currentOldLine,
        newLine: null,
      });
      currentOldLine++;
    } else {
      result.push({
        lineIndex,
        content: lineContent,
        type: 'normal',
        oldLine: currentOldLine,
        newLine: currentNewLine,
      });
      currentOldLine++;
      currentNewLine++;
    }
  }

  return result;
}

export interface FileTreeNode {
  id: string;
  name: string;
  fullPath: string;
  isFolder: boolean;
  children: FileTreeNode[];
  diff?: MRFileDiff;
  stats: DiffStats;
  statusInfo?: { status: FileStatusType; label: string; badgeColor: string };
}

export function buildFileTree(diffs: MRFileDiff[]): FileTreeNode[] {
  const root: FileTreeNode[] = [];

  for (const diff of diffs) {
    const stats = calculateFileDiffStats(diff.diff);
    const statusInfo = getFileStatus(diff);
    const parts = diff.new_path.split('/');
    let currentLevel = root;
    let currentPath = '';

    parts.forEach((part, index) => {
      currentPath = currentPath ? `${currentPath}/${part}` : part;
      const isFolder = index < parts.length - 1;

      let existingNode = currentLevel.find((node) => node.name === part);

      if (!existingNode) {
        existingNode = {
          id: currentPath,
          name: part,
          fullPath: currentPath,
          isFolder,
          children: [],
          stats: { additions: 0, deletions: 0 },
        };
        if (!isFolder) {
          existingNode.diff = diff;
          existingNode.statusInfo = statusInfo;
          existingNode.stats = stats;
        }
        currentLevel.push(existingNode);
      }

      if (isFolder) {
        existingNode.stats.additions += stats.additions;
        existingNode.stats.deletions += stats.deletions;
      }

      currentLevel = existingNode.children;
    });
  }

  const sortNodes = (nodes: FileTreeNode[]) => {
    nodes.sort((a, b) => {
      if (a.isFolder && !b.isFolder) return -1;
      if (!a.isFolder && b.isFolder) return 1;
      return a.name.localeCompare(b.name);
    });
    nodes.forEach((node) => {
      if (node.children.length > 0) sortNodes(node.children);
    });
  };

  sortNodes(root);
  return root;
}

// Tree Node Item Component
const TreeNodeItem: React.FC<{
  node: FileTreeNode;
  depth: number;
  selectedFile: string;
  onSelectFile: (path: string) => void;
  collapsedFolders: Set<string>;
  onToggleFolder: (path: string) => void;
  filterQuery: string;
  viewedFilesSet: Set<string>;
  onToggleViewed: (filePath: string, viewed: boolean) => void;
}> = ({
  node,
  depth,
  selectedFile,
  onSelectFile,
  collapsedFolders,
  onToggleFolder,
  filterQuery,
  viewedFilesSet,
  onToggleViewed,
}) => {
  if (node.isFolder) {
    const isCollapsed = collapsedFolders.has(node.fullPath);
    if (filterQuery) {
      const hasMatchingChild = (n: FileTreeNode): boolean => {
        if (!n.isFolder) return n.fullPath.toLowerCase().includes(filterQuery.toLowerCase());
        return n.children.some(hasMatchingChild);
      };
      if (!hasMatchingChild(node)) return null;
    }

    return (
      <div className="select-none">
        <div
          onClick={() => onToggleFolder(node.fullPath)}
          className="flex items-center gap-1.5 py-1 px-2 hover:bg-muted/60 rounded cursor-pointer text-foreground text-xs font-mono transition-colors group"
          style={{ paddingLeft: `${depth * 12 + 8}px` }}
        >
          {isCollapsed ? (
            <ChevronRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
          )}
          {isCollapsed ? (
            <Folder className="w-3.5 h-3.5 text-amber-400/80 shrink-0" />
          ) : (
            <FolderOpen className="w-3.5 h-3.5 text-amber-400/80 shrink-0" />
          )}
          <span className="truncate font-medium group-hover:text-foreground">{node.name}</span>
          <span className="ml-auto flex items-center gap-1 text-[10px] font-mono shrink-0">
            {node.stats.additions > 0 && (
              <span className="text-emerald-400">+{node.stats.additions}</span>
            )}
            {node.stats.deletions > 0 && (
              <span className="text-rose-400">-{node.stats.deletions}</span>
            )}
          </span>
        </div>
        {!isCollapsed && (
          <div>
            {node.children.map((child) => (
              <TreeNodeItem
                key={child.id}
                node={child}
                depth={depth + 1}
                selectedFile={selectedFile}
                onSelectFile={onSelectFile}
                collapsedFolders={collapsedFolders}
                onToggleFolder={onToggleFolder}
                filterQuery={filterQuery}
                viewedFilesSet={viewedFilesSet}
                onToggleViewed={onToggleViewed}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  // File Node
  if (filterQuery && !node.fullPath.toLowerCase().includes(filterQuery.toLowerCase())) {
    return null;
  }

  const isSelected = selectedFile === node.fullPath;
  const isViewed = viewedFilesSet.has(node.fullPath);
  const statusInfo = node.statusInfo;

  let StatusIcon = FileCode;
  if (statusInfo?.status === 'new') StatusIcon = FilePlus;
  else if (statusInfo?.status === 'deleted') StatusIcon = FileX;
  else if (statusInfo?.status === 'modified') StatusIcon = FileEdit;

  return (
    <div
      onClick={() => onSelectFile(node.fullPath)}
      title={node.fullPath}
      className={`flex items-center gap-1.5 py-1.5 px-2 rounded cursor-pointer text-xs font-mono transition-colors group ${
        isSelected
          ? 'bg-primary/15 text-primary border-l-2 border-primary font-semibold'
          : isViewed
          ? 'text-muted-foreground hover:bg-muted/40 hover:text-foreground opacity-75'
          : 'text-foreground hover:bg-muted/60 hover:text-foreground'
      }`}
      style={{ paddingLeft: `${depth * 12 + 8}px` }}
    >
      {/* Checkbox / Toggle Viewed button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleViewed(node.fullPath, !isViewed);
        }}
        className={`p-0.5 rounded transition-colors shrink-0 ${
          isViewed ? 'text-emerald-400 hover:text-emerald-300' : 'text-muted-foreground hover:text-muted-foreground'
        }`}
        title={isViewed ? 'Marcar como não visto' : 'Marcar como visto'}
        data-testid={`toggle-viewed-btn-${node.fullPath}`}
      >
        {isViewed ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Circle className="w-3.5 h-3.5" />}
      </button>

      <StatusIcon className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-primary' : 'text-muted-foreground'}`} />

      {/* Visual File Name */}
      <span className={`truncate flex-1 ${isViewed ? 'line-through decoration-muted-foreground' : ''}`}>
        {node.name}
      </span>

      {/* File Status Badge */}
      {statusInfo && !isViewed && (
        <span
          className={`text-[9px] px-1 py-0.2 rounded font-sans font-medium uppercase shrink-0 ${statusInfo.badgeColor}`}
        >
          {statusInfo.label}
        </span>
      )}

      {isViewed && (
        <span className="text-[9px] px-1 py-0.2 rounded font-sans font-medium uppercase shrink-0 bg-emerald-950/40 text-emerald-400 border-emerald-800/40">
          Visto
        </span>
      )}

      {/* Stats */}
      <span className="flex items-center gap-1 text-[10px] font-mono shrink-0">
        {node.stats.additions > 0 && (
          <span className="text-emerald-400">+{node.stats.additions}</span>
        )}
        {node.stats.deletions > 0 && (
          <span className="text-rose-400">-{node.stats.deletions}</span>
        )}
      </span>
    </div>
  );
};

export const MRDiffViewer: React.FC<MRDiffViewerProps> = ({
  mrIid,
  projectPath,
  webUrl,
  hasConflict,
  taskId,
  targetBranch,
  mrTitle,
  onDiffFullyViewedChange,
  onAllFilesViewed,
}) => {
  const { diffs, isLoading, isError } = useMRDiffs(mrIid, projectPath);
  const { comments: gitlabComments } = useMRComments(mrIid, projectPath);
  const { viewedFiles } = useMRViewedFiles(mrIid, projectPath);
  const toggleViewedMutation = useToggleMRFileViewed();
  const addCommentMutation = useAddMRComment();
  const returnToCorrectionMutation = useReturnToCorrectionForConflict();

  const gitlabBaseUrl = (import.meta.env.VITE_GITLAB_BASE_URL || 'https://gitlab.com').replace(/\/$/, '');
  const targetMrUrl =
    webUrl ||
    (projectPath
      ? `${gitlabBaseUrl}/${projectPath}/-/merge_requests/${mrIid}`
      : `${gitlabBaseUrl}/-/merge_requests/${mrIid}`);

  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [filterQuery, setFilterQuery] = useState('');
  const [collapsedFolders, setCollapsedFolders] = useState<Set<string>>(new Set());

  const [activeCommentLine, setActiveCommentLine] = useState<{
    filePath: string;
    oldPath: string;
    lineIndex: number;
    newLine: number | null;
    oldLine: number | null;
  } | null>(null);

  const [submittedComments, setSubmittedComments] = useState<
    { filePath: string; lineIndex: number; newLine: number | null; oldLine: number | null; note: string }[]
  >([]);

  const prevMrIidRef = useRef<number>(mrIid);
  const prevFullyViewedRef = useRef<boolean | null>(null);

  // Reseta seleção de arquivo e comentários ativos quando o MR visualizado muda
  useEffect(() => {
    if (prevMrIidRef.current !== mrIid) {
      setSelectedFile(null);
      setActiveCommentLine(null);
      setSubmittedComments([]);
      setFilterQuery('');
      setCollapsedFolders(new Set());
      prevMrIidRef.current = mrIid;
      prevFullyViewedRef.current = null;
    }
  }, [mrIid]);

  const diffFilePaths = useMemo(() => diffs.map((d) => d.new_path), [diffs]);
  const reviewableFilePaths = useMemo(
    () => getReviewableDiffPaths(diffFilePaths),
    [diffFilePaths],
  );

  // Se nada foi selecionado, abre o primeiro revisável (pula testes)
  useEffect(() => {
    if (diffs.length > 0 && !selectedFile) {
      setSelectedFile(reviewableFilePaths[0] || diffs[0].new_path);
    }
  }, [diffs, selectedFile, reviewableFilePaths]);

  const viewedFilesSet = useMemo(() => new Set(viewedFiles), [viewedFiles]);
  const viewedReviewableCount = useMemo(
    () => reviewableFilePaths.filter((path) => viewedFilesSet.has(path)).length,
    [reviewableFilePaths, viewedFilesSet],
  );

  // Sincroniza checkbox "Diff revisado" com progresso de arquivos vistos
  useEffect(() => {
    if (diffs.length === 0) return;
    const fullyViewed = areAllDiffFilesViewed(diffFilePaths, viewedFilesSet);
    if (prevFullyViewedRef.current === fullyViewed) return;
    prevFullyViewedRef.current = fullyViewed;
    onDiffFullyViewedChange?.(fullyViewed);
  }, [diffs.length, diffFilePaths, viewedFilesSet, onDiffFullyViewedChange]);

  // Tree nodes memoized
  const fileTree = useMemo(() => buildFileTree(diffs), [diffs]);

  // Total MR Diff stats memoized
  const totalStats = useMemo(() => {
    let additions = 0;
    let deletions = 0;
    diffs.forEach((d) => {
      const s = calculateFileDiffStats(d.diff);
      additions += s.additions;
      deletions += s.deletions;
    });
    return {
      additions,
      deletions,
      totalFiles: diffs.length,
      reviewableFiles: reviewableFilePaths.length,
    };
  }, [diffs, reviewableFilePaths.length]);

  const handleToggleFolder = (folderPath: string) => {
    setCollapsedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderPath)) {
        next.delete(folderPath);
      } else {
        next.add(folderPath);
      }
      return next;
    });
  };

  const handleToggleViewed = (filePath: string, viewed: boolean) => {
    toggleViewedMutation.mutate({
      mrIid,
      filePath,
      viewed,
      projectPath,
    });

    const nextViewed = new Set(viewedFilesSet);
    if (viewed) nextViewed.add(filePath);
    else nextViewed.delete(filePath);

    const allViewed = areAllDiffFilesViewed(diffFilePaths, nextViewed);
    if (prevFullyViewedRef.current !== allViewed) {
      prevFullyViewedRef.current = allViewed;
      onDiffFullyViewedChange?.(allViewed);
    }

    if (!viewed) return;

    if (allViewed && onAllFilesViewed) {
      onAllFilesViewed();
      return;
    }

    if (filePath === selectedFile || !selectedFile) {
      const nextPath = getNextDiffFileToSelect(diffFilePaths, filePath, nextViewed);
      if (nextPath) {
        setSelectedFile(nextPath);
      }
    }
  };

  if (isLoading) {
    return (
      <div className="p-8 text-center text-muted-foreground flex items-center justify-center gap-2 bg-card border rounded-lg">
        <Clock className="w-4 h-4 animate-spin text-primary" />
        <span>Carregando alterações (diff) do GitLab...</span>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-8 text-center text-rose-400 bg-card border rounded-lg">
        Erro ao carregar Diffs do MR.
      </div>
    );
  }

  if (diffs.length === 0) {
    return (
      <div className="p-8 text-center text-muted-foreground bg-card border rounded-lg">
        Nenhum arquivo modificado encontrado neste MR.
      </div>
    );
  }

  const activeDiff = diffs.find((d) => d.new_path === selectedFile) || diffs[0];
  const parsedLines = parseDiff(activeDiff.diff);
  const activeFileStats = calculateFileDiffStats(activeDiff.diff);
  const activeFileStatus = getFileStatus(activeDiff);
  const isCurrentFileViewed = viewedFilesSet.has(activeDiff.new_path);

  const handleAddCommentSubmit = async (data: CommentFormData) => {
    if (!activeCommentLine) return;

    const { newLine, oldLine, lineIndex } = activeCommentLine;
    const filePath = activeDiff.new_path;
    const oldPath = activeDiff.old_path || activeDiff.new_path;

    // Adição otimista local
    setSubmittedComments((prev) => [
      ...prev,
      { filePath, lineIndex, newLine, oldLine, note: data.note },
    ]);
    setActiveCommentLine(null);

    try {
      await addCommentMutation.mutateAsync({
        mrIid,
        filePath,
        oldPath,
        newLine,
        oldLine,
        note: data.note,
        projectPath,
      });
    } catch (err) {
      console.error('Erro ao enviar comentário para o GitLab:', err);
    }
  };

  return (
    <div
      className="h-full flex flex-col bg-card border rounded-lg overflow-hidden"
      data-testid="mr-diff-viewer"
    >
      {hasConflict && (
        <div
          className="p-3 bg-rose-950/80 border-b border-rose-800 flex items-center justify-between gap-3 text-rose-200 text-xs shrink-0"
          data-testid="diff-conflict-banner"
        >
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>
              Atenção: Este Merge Request possui conflitos de merge com a branch de destino
              {targetBranch ? ` (${targetBranch})` : ''}!
            </span>
          </div>
          {taskId && (
            <button
              type="button"
              onClick={() =>
                returnToCorrectionMutation.mutate({
                  taskId,
                  mrIid,
                  mrTitle,
                  targetBranch,
                })
              }
              disabled={returnToCorrectionMutation.isPending}
              className="inline-flex items-center gap-1.5 px-3 py-1 bg-rose-700 hover:bg-rose-600 text-white rounded text-xs font-semibold shadow transition-colors shrink-0 disabled:opacity-50"
              data-testid="diff-return-conflict-btn"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{returnToCorrectionMutation.isPending ? 'Enviando...' : 'Retornar para Correção (Conflito)'}</span>
            </button>
          )}
        </div>
      )}
      <div className="flex-1 flex flex-row overflow-hidden">
        {/* Vertical File Tree Sidebar */}
        <div className="w-72 border-r flex flex-col bg-muted/70 shrink-0 select-none">
        {/* Sidebar Header */}
        <div className="p-3 border-b bg-background/90 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-primary" />
              Arquivos ({totalStats.totalFiles})
            </span>
            <div className="flex items-center gap-2">
              <a
                href={targetMrUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-sans font-medium text-primary hover:text-primary-foreground bg-primary/10 hover:bg-primary/20 border-primary/30 px-2 py-0.5 rounded transition-colors shadow-sm"
                title="Abrir Merge Request no GitLab em uma nova aba"
                data-testid="sidebar-gitlab-mr-btn"
              >
                <span>GitLab</span>
                <ExternalLink className="w-3 h-3 text-primary" />
              </a>
              <div className="flex items-center gap-1.5 text-xs font-mono">
                <span className="text-emerald-400 font-semibold">+{totalStats.additions}</span>
                <span className="text-rose-400 font-semibold">-{totalStats.deletions}</span>
              </div>
            </div>
          </div>

          {/* Contador só dos arquivos revisáveis — testes ficam fora da sequência */}
          <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground pt-0.5">
            <span className="flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              Vistos: {viewedReviewableCount}/{totalStats.reviewableFiles}
            </span>
            {viewedReviewableCount > 0 && totalStats.reviewableFiles > 0 && (
              <span className="text-[10px] text-emerald-400 font-semibold">
                {Math.round((viewedReviewableCount / totalStats.reviewableFiles) * 100)}% concluído
              </span>
            )}
          </div>

          {/* File Search Filter */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              placeholder="Filtrar arquivos..."
              className="w-full bg-card border text-foreground placeholder:text-muted-foreground text-xs rounded-md pl-8 pr-2 py-1 font-mono focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
        </div>

        {/* Vertical Tree Listing */}
        <div className="flex-1 overflow-y-auto p-2 font-mono text-xs">
          {fileTree.map((node) => (
            <TreeNodeItem
              key={node.id}
              node={node}
              depth={0}
              selectedFile={activeDiff.new_path}
              onSelectFile={(path) => setSelectedFile(path)}
              collapsedFolders={collapsedFolders}
              onToggleFolder={handleToggleFolder}
              filterQuery={filterQuery}
              viewedFilesSet={viewedFilesSet}
              onToggleViewed={handleToggleViewed}
            />
          ))}
        </div>
      </div>

      {/* Main Diff Code Box */}
      <div className="flex-1 flex flex-col min-w-0 bg-background/90 overflow-hidden">
        {/* Selected File Banner Header */}
        <div className="p-3 border-b bg-card/80 flex items-center justify-between shrink-0 gap-x-2">
          <div className="flex items-center gap-2 overflow-hidden">
            <FileCode className="w-4 h-4 text-primary shrink-0" />
            <span className="text-xs font-mono font-semibold text-foreground truncate" title={activeDiff.new_path}>
              {activeDiff.new_path}
            </span>
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded font-sans font-medium uppercase shrink-0 ${activeFileStatus.badgeColor}`}
            >
              {activeFileStatus.label}
            </span>
          </div>

          <div className="flex items-center gap-2.5 text-xs font-mono shrink-0">
            {/* Open MR on GitLab button */}
            <a
              href={targetMrUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-sans font-semibold bg-primary/10 text-primary border-primary/30 hover:bg-primary/20 transition-[background-color,color,border-color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.97] shrink-0 shadow-sm"
              title="Abrir Merge Request no GitLab em uma nova aba"
              data-testid="open-mr-gitlab-btn"
            >
              <GitPullRequest className="w-3.5 h-3.5 text-primary" />
              <span>Abrir MR no GitLab</span>
              <ExternalLink className="w-3 h-3 text-primary" />
            </a>

            {/* Mark as viewed toggle button */}
            <button
              type="button"
              onClick={() => handleToggleViewed(activeDiff.new_path, !isCurrentFileViewed)}
              className={`px-2.5 py-1 rounded text-xs font-sans font-semibold flex items-center gap-1.5 transition-[background-color,color,border-color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.97] ${
                isCurrentFileViewed
                  ? 'bg-emerald-950/80 text-emerald-300 border-emerald-700/60 hover:bg-emerald-900/60'
                  : 'bg-muted text-foreground hover:bg-accent border'
              }`}
              data-testid="toggle-current-file-viewed-btn"
            >
              <CheckCircle2 className={`w-3.5 h-3.5 ${isCurrentFileViewed ? 'text-emerald-400' : 'text-muted-foreground'}`} />
              <span>{isCurrentFileViewed ? 'Visto' : 'Marcar como visto'}</span>
            </button>

            <div className="flex items-center gap-1.5">
              <span className="text-emerald-400 font-semibold">+{activeFileStats.additions}</span>
              <span className="text-rose-400 font-semibold">-{activeFileStats.deletions}</span>
            </div>
          </div>
        </div>

        {/* Code Diff Container */}
        <div className="flex-1 overflow-auto p-4 font-mono text-xs bg-background/90 text-foreground">
          <div className="border rounded-md overflow-hidden">
            {parsedLines.map((lineInfo) => {
              const { lineIndex, content, type, oldLine, newLine } = lineInfo;
              const isAddition = type === 'addition';
              const isDeletion = type === 'deletion';
              const isHeader = type === 'header';

              let lineBg = 'hover:bg-muted/50';
              let textColor = 'text-foreground';

              if (isAddition) {
                lineBg = 'bg-emerald-500/15 hover:bg-emerald-500/20';
                textColor = 'text-emerald-700 dark:text-emerald-300';
              } else if (isDeletion) {
                lineBg = 'bg-rose-500/15 hover:bg-rose-500/20';
                textColor = 'text-rose-700 dark:text-rose-300';
              } else if (isHeader) {
                lineBg = 'bg-muted';
                textColor = 'text-muted-foreground font-semibold';
              }

              const gitlabCommentsForLine = gitlabComments.filter((c) => {
                if (c.filePath !== activeDiff.new_path && c.oldPath !== activeDiff.old_path) return false;
                if (newLine !== null && c.newLine === newLine) return true;
                if (oldLine !== null && c.oldLine === oldLine) return true;
                return false;
              });

              const localCommentsForLine = submittedComments.filter(
                (c) => c.filePath === activeDiff.new_path && c.lineIndex === lineIndex
              );

              const allCommentsForLine = [
                ...gitlabCommentsForLine.map((c) => ({
                  id: c.id,
                  author: c.author,
                  note: c.note,
                  isPersisted: true,
                })),
                ...localCommentsForLine
                  .filter((lc) => !gitlabCommentsForLine.some((gc) => gc.note === lc.note))
                  .map((lc) => ({
                    id: `${lc.filePath}-${lc.lineIndex}-${lc.note}`,
                    author: 'Você (Enviando...)',
                    note: lc.note,
                    isPersisted: false,
                  })),
              ];

              const displayLineNum = newLine ?? oldLine ?? lineIndex;

              return (
                <React.Fragment key={lineIndex}>
                  <div className={`flex items-start group px-2 py-0.5 ${lineBg}`}>
                    {/* Line Numbers (Old / New) */}
                    <div className="w-16 select-none text-muted-foreground text-right pr-3 shrink-0 flex justify-end gap-2 text-[11px] font-mono">
                      <span className="w-6 text-muted-foreground">{oldLine ?? ''}</span>
                      <span className="w-6 text-muted-foreground">{newLine ?? ''}</span>
                    </div>

                    {/* Comment Trigger Button */}
                    {!isHeader && (
                      <button
                        onClick={() =>
                          setActiveCommentLine({
                            filePath: activeDiff.new_path,
                            oldPath: activeDiff.old_path || activeDiff.new_path,
                            lineIndex,
                            newLine,
                            oldLine,
                          })
                        }
                        className="opacity-0 group-hover:opacity-100 transition-opacity p-0.5 mr-2 text-muted-foreground hover:text-primary shrink-0"
                        title={`Comentar na linha ${displayLineNum}`}
                        data-testid={`add-comment-btn-${lineIndex}`}
                      >
                        <MessageSquarePlus className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {/* Content */}
                    <span className={`whitespace-pre-wrap break-all ${textColor}`}>
                      {content}
                    </span>
                  </div>

                  {/* Submitted / Persisted Comments on Line */}
                  {allCommentsForLine.map((c) => (
                    <div
                      key={c.id}
                      className="ml-24 my-1.5 p-2.5 bg-primary/10 border-l-2 border-l-primary rounded-md text-xs text-foreground"
                      data-testid={`submitted-comment-${lineIndex}`}
                    >
                      <div className="flex items-center justify-between font-semibold text-[11px] text-primary mb-1">
                        <span className="flex items-center gap-1">
                          <Check className="w-3 h-3 text-emerald-400" />
                          Comentário GitLab
                        </span>
                        <span className="flex items-center gap-1 text-[10px] text-muted-foreground font-sans">
                          <User className="w-3 h-3 text-muted-foreground" />
                          {c.author}
                        </span>
                      </div>
                      <p className="text-foreground whitespace-pre-wrap">{c.note}</p>
                    </div>
                  ))}

                  {/* Active Form for Line */}
                  {activeCommentLine?.filePath === activeDiff.new_path &&
                    activeCommentLine?.lineIndex === lineIndex && (
                      <div className="ml-24">
                        <InlineCommentForm
                          line={displayLineNum}
                          filePath={activeDiff.new_path}
                          onSubmitComment={handleAddCommentSubmit}
                          onCancel={() => setActiveCommentLine(null)}
                        />
                      </div>
                    )}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  </div>
  );
};
