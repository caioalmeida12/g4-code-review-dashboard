import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Loader2,
  RotateCcw,
  X,
  ZoomIn,
} from 'lucide-react';
import { Button } from '../ui/button';
import { cn } from '../../lib/utils';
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
  /** Classe extra na lista de comentários (ex.: max-h-[60vh] no dock). */
  commentsListClassName?: string;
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
  title = 'Prova na task',
  className = '',
  proofValue,
  onProofValueChange,
  proofToggleDisabled = false,
  proofToggleDisabledTitle = null,
  allowNotFound = true,
  onReturnMissingProof,
  returnMissingProofPending = false,
  commentsListClassName,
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
      className={cn('space-y-3', className)}
      data-testid="task-comments-panel"
      data-collapsed={decided && !forceExpanded ? 'true' : 'false'}
    >
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h3 className="text-sm font-semibold tracking-tight text-foreground">{title}</h3>
        <div className="flex items-center gap-2 flex-wrap justify-end">
          {showToggle && (
            <div
              className="inline-flex gap-1 flex-wrap"
              role="group"
              aria-label="Atestado de prova de comportamento"
              title={proofToggleDisabled ? proofToggleDisabledTitle || undefined : undefined}
              data-testid="proof-toggle"
            >
              <Button
                type="button"
                variant={value === 'seen' ? 'default' : 'outline'}
                size="sm"
                disabled={proofToggleDisabled}
                title={proofToggleDisabled ? proofToggleDisabledTitle || undefined : undefined}
                onClick={selectSeen}
                data-testid="proof-toggle-seen"
                aria-pressed={value === 'seen'}
              >
                {PROOF_TOGGLE_SEEN_LABEL}
              </Button>
              {allowNotFound && (
                <Button
                  type="button"
                  variant={value === 'not_found' ? 'secondary' : 'outline'}
                  size="sm"
                  disabled={proofToggleDisabled}
                  title={proofToggleDisabled ? proofToggleDisabledTitle || undefined : undefined}
                  onClick={selectNotFound}
                  data-testid="proof-toggle-not-found"
                  aria-pressed={value === 'not_found'}
                >
                  {PROOF_TOGGLE_NOT_FOUND_LABEL}
                </Button>
              )}
            </div>
          )}
          {taskUrl && (
            <a
              href={taskUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
              data-testid="task-comments-open-clickup"
            >
              ClickUp ↗
            </a>
          )}
        </div>
      </div>

      {decided && !forceExpanded && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setForceExpanded(true)}
          className="w-full justify-between h-auto py-2"
          data-testid="proof-comments-expand"
        >
          <span className="inline-flex items-center gap-1.5 text-xs">
            <ChevronRight className="w-3.5 h-3.5" />
            {summaryLabel}
          </span>
          <span className="text-[10px] text-primary">Ver comentários</span>
        </Button>
      )}

      {decided && forceExpanded && (
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={() => setForceExpanded(false)}
          data-testid="proof-comments-collapse"
        >
          <ChevronDown className="w-3 h-3" />
          Ocultar comentários
        </Button>
      )}

      {commentsExpanded && (
        <ul
          className={cn('overflow-y-auto divide-y divide-border', commentsListClassName)}
          data-testid="task-comments-list"
        >
          {isLoading && (
            <li className="flex items-center gap-1.5 text-muted-foreground">
              <Loader2 className="w-3 h-3 animate-spin" /> Carregando comentários…
            </li>
          )}
          {isError && !isLoading && (
            <li className="text-destructive" data-testid="task-comments-error">
              Não foi possível carregar os comentários. Abra a task no ClickUp.
            </li>
          )}
          {!isLoading && !isError && comments.length === 0 && (
            <li className="text-amber-600 dark:text-amber-400" data-testid="task-comments-empty">
              Nenhum comentário na task — se não houver prova aqui, use “Não encontrei”.
            </li>
          )}
          {comments.map((c) => {
            const when = formatCommentDate(c.date);
            const images = c.images || [];
            return (
              <li
                key={c.id}
                className="py-3.5 space-y-1.5 first:pt-0"
                data-testid={`task-comment-${c.id}`}
              >
                <div className="flex flex-wrap items-baseline gap-x-2">
                  {c.user && (
                    <span className="font-medium text-foreground text-xs">{c.user}</span>
                  )}
                  {when && <span className="text-muted-foreground text-[11px]">{when}</span>}
                </div>
                {c.text ? (
                  <p className="text-[13px] leading-relaxed text-foreground/90 whitespace-pre-wrap break-words">
                    {c.text}
                  </p>
                ) : null}
                {images.length > 0 && (
                  <div
                    className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 mt-2"
                    data-testid={`task-comment-images-${c.id}`}
                  >
                    {images.map((img) => {
                      const item = toGalleryImage(img);
                      return (
                        <div key={img.id} className="min-w-0">
                          <button
                            type="button"
                            onClick={() => openAt(img.id)}
                            className="group relative block w-full cursor-zoom-in overflow-hidden rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            data-testid={`task-comment-image-btn-${img.id}`}
                            aria-label={`Ampliar imagem ${item.alt}`}
                          >
                            <img
                              src={item.thumbSrc}
                              alt={item.alt}
                              loading="lazy"
                              className="aspect-video h-40 w-full object-cover object-top rounded-md border bg-muted"
                              data-testid={`task-comment-image-${img.id}`}
                            />
                            <span className="pointer-events-none absolute right-1.5 top-1.5 inline-flex items-center justify-center rounded-md bg-background/85 p-1 text-foreground opacity-0 transition-opacity duration-150 ease group-hover:opacity-100">
                              <ZoomIn className="w-3.5 h-3.5" />
                            </span>
                          </button>
                          {item.caption ? (
                            <p
                              className="mt-1 text-[11px] text-muted-foreground whitespace-pre-wrap break-words"
                              data-testid={`task-comment-image-caption-${img.id}`}
                            >
                              {item.caption}
                            </p>
                          ) : null}
                          <div className="mt-1 flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => openAt(img.id)}
                              className="inline-flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground"
                              data-testid={`task-comment-image-expand-${img.id}`}
                            >
                              <ZoomIn className="w-3 h-3" /> Tela cheia
                            </button>
                            <a
                              href={img.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground"
                              data-testid={`task-comment-image-open-${img.id}`}
                            >
                              <ExternalLink className="w-3 h-3" /> Nova aba
                            </a>
                            <a
                              href={item.downloadHref}
                              className="inline-flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground"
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

      {showToggle && allowNotFound && value === 'not_found' && onReturnMissingProof && (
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
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void onReturnMissingProof()}
                disabled={returnMissingProofPending || proofToggleDisabled}
                title={
                  returnMissingProofPending
                    ? 'Aguardando devolução…'
                    : proofToggleDisabled
                      ? proofToggleDisabledTitle || undefined
                      : undefined
                }
                data-testid="proof-not-found-return-btn"
              >
                {returnMissingProofPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RotateCcw className="w-3.5 h-3.5" />
                )}
                {PROOF_NOT_FOUND_RETURN_BUTTON_LABEL}
              </Button>
            </span>
      )}

      {lightbox && lightboxIndex !== null &&
        createPortal(
          <div
            className="cr-backdrop fixed inset-0 z-[200] flex items-center justify-center bg-black/90 p-4"
            data-testid="proof-image-lightbox"
            role="dialog"
            aria-modal="true"
            aria-label="Imagem da prova em tela cheia"
            onClick={() => setLightboxIndex(null)}
          >
            <button
              type="button"
              onClick={() => setLightboxIndex(null)}
              className="absolute top-4 right-4 z-10 inline-flex items-center gap-1.5 rounded-md border bg-card/90 px-2.5 py-1.5 text-xs text-foreground hover:bg-accent"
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
                  className="absolute left-3 top-1/2 z-10 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-full border bg-card/90 text-foreground hover:bg-accent"
                  data-testid="proof-image-lightbox-prev"
                  aria-label="Imagem anterior"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  className="absolute right-3 top-1/2 z-10 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-full border bg-card/90 text-foreground hover:bg-accent"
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
                  className="rounded-md border bg-card/90 px-3 py-2 text-sm text-foreground whitespace-pre-wrap break-words text-center shadow-lg"
                  data-testid="proof-image-lightbox-caption"
                >
                  {lightbox.caption}
                </p>
              ) : null}
              <div className="flex items-center gap-3">
                {hasMultiple && (
                  <span
                    className="rounded-md border bg-card/90 px-2.5 py-1.5 text-xs text-muted-foreground tabular-nums"
                    data-testid="proof-image-lightbox-counter"
                  >
                    {lightboxIndex + 1} / {gallery.length}
                  </span>
                )}
                <a
                  href={lightbox.downloadHref}
                  className="inline-flex items-center gap-1 rounded-md border bg-card/90 px-2.5 py-1.5 text-xs text-emerald-600 dark:text-emerald-300 hover:bg-accent"
                  data-testid="proof-image-lightbox-download"
                >
                  <Download className="w-3.5 h-3.5" /> Baixar
                </a>
                <a
                  href={lightbox.openHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border bg-card/90 px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-accent"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Nova aba
                </a>
              </div>
            </div>
            <img
              src={lightbox.fullSrc}
              alt={lightbox.alt}
              className="cr-modal-panel max-h-[calc(100vh-8rem)] max-w-[calc(100vw-5rem)] object-contain rounded shadow-2xl"
              data-testid="proof-image-lightbox-img"
              onClick={(e) => e.stopPropagation()}
            />
          </div>,
          document.body,
        )}
    </div>
  );
};
