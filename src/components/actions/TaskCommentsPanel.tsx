import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Loader2,
  MessageSquare,
  RotateCcw,
  X,
  ZoomIn,
} from 'lucide-react';
import { useTaskComments } from '../../hooks/entities/useTasks';
import {
  PROOF_NOT_FOUND_RETURN_BUTTON_LABEL,
  PROOF_TOGGLE_NOT_FOUND_LABEL,
  PROOF_TOGGLE_SEEN_LABEL,
  type ProofToggleValue,
} from '../../utils/proofAttestation';

interface GalleryImage {
  id: string;
  thumbSrc: string;
  fullSrc: string;
  openHref: string;
  downloadHref: string;
  alt: string;
  caption: string | null;
}

interface TaskCommentsPanelProps {
  taskId: string;
  taskUrl?: string | null;
  /** Título da seção (default: Prova na task) */
  title?: string;
  className?: string;
  /** Toggle vi / não encontrei nativo à seção de comentários. */
  proofValue?: ProofToggleValue;
  onProofValueChange?: (value: ProofToggleValue) => void;
  proofToggleDisabled?: boolean;
  /** Tooltip quando o toggle de prova está desabilitado. */
  proofToggleDisabledTitle?: string | null;
  /** Se true, exibe opção “Não encontrei” (default true quando há onProofValueChange). */
  allowNotFound?: boolean;
  onReturnMissingProof?: () => void | Promise<void>;
  returnMissingProofPending?: boolean;
}

function formatCommentDate(raw: string | null): string | null {
  if (!raw) return null;
  const asNum = Number(raw);
  const date = Number.isFinite(asNum) && asNum > 1e11 ? new Date(asNum) : new Date(raw);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function toggleClass(active: boolean, kind: 'seen' | 'not_found'): string {
  if (!active) {
    return 'bg-slate-900 text-slate-400 border-slate-700 hover:text-slate-200 hover:border-slate-600';
  }
  if (kind === 'seen') {
    return 'bg-emerald-700 text-white border-emerald-500 shadow-sm shadow-emerald-600/20';
  }
  return 'bg-amber-700 text-white border-amber-500 shadow-sm shadow-amber-600/20';
}

function toGalleryImage(img: {
  id: string;
  name?: string | null;
  url: string;
  thumbnailUrl?: string | null;
  caption?: string | null;
}): GalleryImage {
  const alt = img.name || 'prova';
  const fullSrc = `/api/clickup/media?url=${encodeURIComponent(img.url)}&filename=${encodeURIComponent(img.name || 'prova.png')}`;
  return {
    id: img.id,
    thumbSrc: img.thumbnailUrl || img.url,
    fullSrc,
    openHref: img.url,
    downloadHref: fullSrc,
    alt,
    caption: img.caption?.trim() || null,
  };
}

/**
 * Comentários ClickUp + toggle nativo de prova (vi / não encontrei).
 * Após atestar, a lista de comentários/imagens colapsa para liberar espaço.
 */
export const TaskCommentsPanel: React.FC<TaskCommentsPanelProps> = ({
  taskId,
  taskUrl,
  title = 'Prova na task (comentários ClickUp)',
  className = '',
  proofValue,
  onProofValueChange,
  proofToggleDisabled = false,
  proofToggleDisabledTitle = null,
  allowNotFound = true,
  onReturnMissingProof,
  returnMissingProofPending = false,
}) => {
  const { comments, isLoading, isError } = useTaskComments(taskId, Boolean(taskId));
  const showToggle = typeof onProofValueChange === 'function';
  const value: ProofToggleValue = proofValue ?? 'unset';
  const decided = value === 'seen' || value === 'not_found';
  const [forceExpanded, setForceExpanded] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const gallery = useMemo(() => {
    const items: GalleryImage[] = [];
    for (const c of comments) {
      for (const img of c.images || []) {
        items.push(toGalleryImage(img));
      }
    }
    return items;
  }, [comments]);

  const lightbox =
    lightboxIndex !== null && gallery[lightboxIndex]
      ? gallery[lightboxIndex]
      : null;
  const hasMultiple = gallery.length > 1;

  useEffect(() => {
    // Nova decisão → recolhe; limpar atestado → reabre.
    setForceExpanded(false);
    setLightboxIndex(null);
  }, [value, taskId]);

  useEffect(() => {
    if (lightboxIndex === null) return undefined;
    if (lightboxIndex >= gallery.length) {
      setLightboxIndex(gallery.length > 0 ? gallery.length - 1 : null);
    }
    return undefined;
  }, [gallery.length, lightboxIndex]);

  useEffect(() => {
    if (lightboxIndex === null) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIndex(null);
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setLightboxIndex((i) =>
          i === null || gallery.length === 0
            ? i
            : (i - 1 + gallery.length) % gallery.length,
        );
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setLightboxIndex((i) =>
          i === null || gallery.length === 0 ? i : (i + 1) % gallery.length,
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIndex, gallery.length]);

  const commentsExpanded = !decided || forceExpanded;

  const openAt = (imgId: string) => {
    const idx = gallery.findIndex((g) => g.id === imgId);
    if (idx >= 0) setLightboxIndex(idx);
  };

  const goPrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    setLightboxIndex((i) =>
      i === null || gallery.length === 0
        ? i
        : (i - 1 + gallery.length) % gallery.length,
    );
  };

  const goNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    setLightboxIndex((i) =>
      i === null || gallery.length === 0 ? i : (i + 1) % gallery.length,
    );
  };

  const selectSeen = () => {
    if (proofToggleDisabled || !onProofValueChange) return;
    onProofValueChange(value === 'seen' ? 'unset' : 'seen');
  };

  const selectNotFound = () => {
    if (proofToggleDisabled || !onProofValueChange) return;
    onProofValueChange(value === 'not_found' ? 'unset' : 'not_found');
  };

  const summaryLabel =
    value === 'seen'
      ? 'Prova atestada — comentários ocultos'
      : value === 'not_found'
        ? 'Prova não encontrada — comentários ocultos'
        : null;

  return (
    <div
      className={`rounded border border-slate-700 bg-slate-900/70 p-2 space-y-2 ${className}`}
      data-testid="task-comments-panel"
      data-collapsed={decided && !forceExpanded ? 'true' : 'false'}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 inline-flex items-center gap-1">
          <MessageSquare className="w-3 h-3" />
          {title}
        </p>
        {taskUrl && (
          <a
            href={taskUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[10px] text-sky-400 hover:text-sky-300"
            data-testid="task-comments-open-clickup"
          >
            <ExternalLink className="w-3 h-3" /> Abrir no ClickUp
          </a>
        )}
      </div>

      {decided && !forceExpanded && (
        <button
          type="button"
          onClick={() => setForceExpanded(true)}
          className="w-full flex items-center justify-between gap-2 rounded border border-slate-700 bg-slate-950/60 px-2 py-1.5 text-left text-[11px] text-slate-300 hover:border-slate-500"
          data-testid="proof-comments-expand"
        >
          <span className="inline-flex items-center gap-1.5">
            <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
            {summaryLabel}
          </span>
          <span className="text-[10px] text-sky-400">Ver comentários</span>
        </button>
      )}

      {decided && forceExpanded && (
        <button
          type="button"
          onClick={() => setForceExpanded(false)}
          className="inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-slate-200"
          data-testid="proof-comments-collapse"
        >
          <ChevronDown className="w-3 h-3" />
          Ocultar comentários
        </button>
      )}

      {commentsExpanded && (
        <ul
          className="max-h-52 overflow-y-auto space-y-2 text-[11px] text-slate-300"
          data-testid="task-comments-list"
        >
          {isLoading && (
            <li className="flex items-center gap-1.5 text-slate-500">
              <Loader2 className="w-3 h-3 animate-spin" /> Carregando comentários…
            </li>
          )}
          {isError && !isLoading && (
            <li className="text-rose-400/90" data-testid="task-comments-error">
              Não foi possível carregar os comentários. Use Abrir no ClickUp.
            </li>
          )}
          {!isLoading && !isError && comments.length === 0 && (
            <li className="text-amber-400/90" data-testid="task-comments-empty">
              Nenhum comentário na task — se não houver prova aqui, use “Não encontrei”.
            </li>
          )}
          {comments.map((c) => {
            const when = formatCommentDate(c.date);
            const images = c.images || [];
            return (
              <li
                key={c.id}
                className="rounded border border-slate-800/80 bg-slate-950/50 p-1.5 space-y-1.5"
                data-testid={`task-comment-${c.id}`}
              >
                <div className="text-[10px] text-slate-500 flex flex-wrap gap-x-2">
                  {c.user && <span className="font-medium text-slate-400">{c.user}</span>}
                  {when && <span>{when}</span>}
                </div>
                {c.text ? (
                  <p className="whitespace-pre-wrap break-words text-slate-300">{c.text}</p>
                ) : null}
                {images.length > 0 && (
                  <div
                    className="flex flex-col gap-2"
                    data-testid={`task-comment-images-${c.id}`}
                  >
                    {images.map((img) => {
                      const item = toGalleryImage(img);
                      return (
                        <div
                          key={img.id}
                          className="rounded border border-slate-700 overflow-hidden bg-slate-900"
                        >
                          <button
                            type="button"
                            onClick={() => openAt(img.id)}
                            className="group relative block w-full bg-slate-950 cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                            data-testid={`task-comment-image-btn-${img.id}`}
                            aria-label={`Ampliar imagem ${item.alt}`}
                          >
                            <img
                              src={item.thumbSrc}
                              alt={item.alt}
                              loading="lazy"
                              className="w-full max-h-40 object-contain"
                              data-testid={`task-comment-image-${img.id}`}
                            />
                            <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-950/0 transition-colors group-hover:bg-slate-950/40">
                              <span className="inline-flex items-center gap-1 rounded bg-slate-900/90 px-2 py-1 text-[10px] text-slate-200 opacity-0 group-hover:opacity-100 border border-slate-700">
                                <ZoomIn className="w-3 h-3" /> Ampliar
                              </span>
                            </span>
                          </button>
                          {item.caption ? (
                            <p
                              className="px-2 py-1.5 text-[11px] text-slate-300 whitespace-pre-wrap break-words border-t border-slate-800/80 bg-slate-950/40"
                              data-testid={`task-comment-image-caption-${img.id}`}
                            >
                              {item.caption}
                            </p>
                          ) : null}
                          <div className="flex items-center gap-2 px-2 py-1.5 border-t border-slate-800 bg-slate-950/80">
                            <button
                              type="button"
                              onClick={() => openAt(img.id)}
                              className="inline-flex items-center gap-1 text-[10px] text-sky-400 hover:text-sky-300"
                              data-testid={`task-comment-image-expand-${img.id}`}
                            >
                              <ZoomIn className="w-3 h-3" /> Tela cheia
                            </button>
                            <a
                              href={img.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-slate-200"
                              data-testid={`task-comment-image-open-${img.id}`}
                            >
                              <ExternalLink className="w-3 h-3" /> Nova aba
                            </a>
                            <a
                              href={item.downloadHref}
                              className="inline-flex items-center gap-1 text-[10px] text-emerald-400 hover:text-emerald-300"
                              data-testid={`task-comment-image-download-${img.id}`}
                            >
                              <Download className="w-3 h-3" /> Baixar
                            </a>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {showToggle && (
        <div
          className="pt-2 border-t border-slate-800 space-y-2"
          data-testid="proof-toggle"
        >
          {!decided && (
            <p className="text-[10px] text-slate-500">Com base nos comentários acima:</p>
          )}
          <div
            className="inline-flex rounded-md overflow-hidden border border-slate-700"
            role="group"
            aria-label="Atestado de prova de comportamento"
            title={
              proofToggleDisabled
                ? proofToggleDisabledTitle || undefined
                : undefined
            }
          >
            <button
              type="button"
              disabled={proofToggleDisabled}
              title={
                proofToggleDisabled
                  ? proofToggleDisabledTitle || undefined
                  : undefined
              }
              onClick={selectSeen}
              className={`px-3 py-1.5 text-xs font-semibold border-r border-slate-700 transition-colors disabled:opacity-40 ${toggleClass(value === 'seen', 'seen')}`}
              data-testid="proof-toggle-seen"
              aria-pressed={value === 'seen'}
            >
              {PROOF_TOGGLE_SEEN_LABEL}
            </button>
            {allowNotFound && (
              <button
                type="button"
                disabled={proofToggleDisabled}
                title={
                  proofToggleDisabled
                    ? proofToggleDisabledTitle || undefined
                    : undefined
                }
                onClick={selectNotFound}
                className={`px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-40 ${toggleClass(value === 'not_found', 'not_found')}`}
                data-testid="proof-toggle-not-found"
                aria-pressed={value === 'not_found'}
              >
                {PROOF_TOGGLE_NOT_FOUND_LABEL}
              </button>
            )}
          </div>

          {allowNotFound && value === 'not_found' && onReturnMissingProof && (
            <span
              className="inline-flex"
              title={
                returnMissingProofPending
                  ? 'Aguardando devolução…'
                  : proofToggleDisabled
                    ? proofToggleDisabledTitle || undefined
                    : undefined
              }
            >
              <button
                type="button"
                onClick={() => void onReturnMissingProof()}
                disabled={returnMissingProofPending || proofToggleDisabled}
                title={
                  returnMissingProofPending
                    ? 'Aguardando devolução…'
                    : proofToggleDisabled
                      ? proofToggleDisabledTitle || undefined
                      : undefined
                }
                className="inline-flex items-center gap-1.5 text-xs text-white bg-amber-600 hover:bg-amber-500 font-semibold px-3 py-1.5 rounded transition-colors disabled:opacity-50"
                data-testid="proof-not-found-return-btn"
              >
                {returnMissingProofPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RotateCcw className="w-3.5 h-3.5" />
                )}
                {PROOF_NOT_FOUND_RETURN_BUTTON_LABEL}
              </button>
            </span>
          )}
        </div>
      )}

      {lightbox && lightboxIndex !== null &&
        createPortal(
          <div
            className="fixed inset-0 z-[200] flex items-center justify-center bg-black/90 p-4"
            data-testid="proof-image-lightbox"
            role="dialog"
            aria-modal="true"
            aria-label="Imagem da prova em tela cheia"
            onClick={() => setLightboxIndex(null)}
          >
            <button
              type="button"
              onClick={() => setLightboxIndex(null)}
              className="absolute top-4 right-4 z-10 inline-flex items-center gap-1.5 rounded border border-slate-600 bg-slate-900/90 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
              data-testid="proof-image-lightbox-close"
            >
              <X className="w-4 h-4" />
              Fechar
            </button>

            {hasMultiple && (
              <>
                <button
                  type="button"
                  onClick={goPrev}
                  className="absolute left-3 top-1/2 z-10 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-600 bg-slate-900/90 text-slate-100 hover:bg-slate-800"
                  data-testid="proof-image-lightbox-prev"
                  aria-label="Imagem anterior"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  className="absolute right-3 top-1/2 z-10 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-600 bg-slate-900/90 text-slate-100 hover:bg-slate-800"
                  data-testid="proof-image-lightbox-next"
                  aria-label="Próxima imagem"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}

            <div
              className="absolute bottom-4 left-1/2 z-10 -translate-x-1/2 flex flex-col items-center gap-2 max-w-[min(42rem,calc(100vw-2rem))]"
              onClick={(e) => e.stopPropagation()}
            >
              {lightbox.caption ? (
                <p
                  className="rounded border border-slate-700 bg-slate-950/90 px-3 py-2 text-sm text-slate-100 whitespace-pre-wrap break-words text-center shadow-lg"
                  data-testid="proof-image-lightbox-caption"
                >
                  {lightbox.caption}
                </p>
              ) : null}
              <div className="flex items-center gap-3">
                {hasMultiple && (
                  <span
                    className="rounded border border-slate-600 bg-slate-900/90 px-2.5 py-1.5 text-xs text-slate-300 tabular-nums"
                    data-testid="proof-image-lightbox-counter"
                  >
                    {lightboxIndex + 1} / {gallery.length}
                  </span>
                )}
                <a
                  href={lightbox.downloadHref}
                  className="inline-flex items-center gap-1 rounded border border-slate-600 bg-slate-900/90 px-2.5 py-1.5 text-xs text-emerald-300 hover:bg-slate-800"
                  data-testid="proof-image-lightbox-download"
                >
                  <Download className="w-3.5 h-3.5" /> Baixar
                </a>
                <a
                  href={lightbox.openHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded border border-slate-600 bg-slate-900/90 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Nova aba
                </a>
              </div>
            </div>
            <img
              src={lightbox.fullSrc}
              alt={lightbox.alt}
              className="max-h-[calc(100vh-8rem)] max-w-[calc(100vw-5rem)] object-contain rounded shadow-2xl"
              data-testid="proof-image-lightbox-img"
              onClick={(e) => e.stopPropagation()}
            />
          </div>,
          document.body,
        )}
    </div>
  );
};
