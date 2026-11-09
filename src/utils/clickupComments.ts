export interface ClickUpCommentImage {
  id: string;
  name: string;
  url: string;
  thumbnailUrl: string | null;
  /** Texto que segue a imagem no comentário ClickUp (legenda). */
  caption: string | null;
}

export interface ClickUpCommentPreview {
  id: string;
  text: string;
  date: string | null;
  user: string | null;
  images: ClickUpCommentImage[];
}

export interface ClickUpAttachmentAuthz {
  id: string;
  url: string;
  thumbnailUrl?: string | null;
  name?: string | null;
  parentId?: string | null;
  mimetype?: string | null;
}

const MAX_COMMENTS = 15;
const MAX_TEXT_LEN = 400;
const MAX_CAPTION_LEN = 280;
const MAX_IMAGES_PER_COMMENT = 12;

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

function isLikelyImageMime(mimetype: string | null | undefined, name: string): boolean {
  if (mimetype && mimetype.startsWith('image/')) return true;
  return /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(name);
}

function isImageFilenameNoise(text: string, imageNames?: Set<string>): boolean {
  const t = text.trim();
  if (!t) return true;
  if (/^image\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(t)) return true;
  if (imageNames?.has(t)) return true;
  return false;
}

type CommentOp = {
  type?: string;
  text?: string;
  image?: {
    id?: string;
    url?: string;
    name?: string;
    title?: string;
    thumbnail_large?: string;
    thumbnail_medium?: string;
    thumbnail_small?: string;
  };
};

function opPlainText(item: unknown): string | null {
  if (typeof item === 'string') {
    const t = item.trim();
    return t || null;
  }
  if (!item || typeof item !== 'object') return null;
  const op = item as CommentOp;
  if (op.type === 'image') return null;
  const t = typeof op.text === 'string' ? op.text.trim() : '';
  return t || null;
}

/**
 * Extrai imagens inline + legenda (texto que segue cada imagem até a próxima).
 * Texto antes da primeira imagem fica em `leadingText`.
 */
export function extractCommentImagesAndText(raw: unknown): {
  leadingText: string;
  images: ClickUpCommentImage[];
} {
  if (!raw || typeof raw !== 'object') return { leadingText: '', images: [] };
  const c = raw as Record<string, unknown>;
  if (!Array.isArray(c.comment)) {
    const fallback =
      (typeof c.comment_text === 'string' && c.comment_text) ||
      (typeof c.text === 'string' && c.text) ||
      '';
    return { leadingText: fallback.trim(), images: [] };
  }

  const leadingParts: string[] = [];
  const images: ClickUpCommentImage[] = [];
  let current: ClickUpCommentImage | null = null;
  let captionParts: string[] = [];

  const commitCaption = () => {
    if (!current) return;
    const caption = captionParts.join('\n').trim();
    current.caption = caption ? truncate(caption, MAX_CAPTION_LEN) : null;
    captionParts = [];
  };

  for (const item of c.comment) {
    if (item && typeof item === 'object') {
      const op = item as CommentOp;
      if (op.type === 'image' && op.image) {
        commitCaption();
        const id = String(op.image.id || op.image.url || images.length);
        const name = op.image.name || op.image.title || op.text || 'image';
        const url = op.image.url || '';
        if (!url) {
          current = null;
          continue;
        }
        current = {
          id,
          name,
          url,
          thumbnailUrl:
            op.image.thumbnail_medium ||
            op.image.thumbnail_large ||
            op.image.thumbnail_small ||
            null,
          caption: null,
        };
        images.push(current);
        if (images.length >= MAX_IMAGES_PER_COMMENT) break;
        continue;
      }
    }

    const plain = opPlainText(item);
    if (!plain) continue;
    if (isImageFilenameNoise(plain)) continue;

    if (current) {
      captionParts.push(plain);
    } else {
      leadingParts.push(plain);
    }
  }
  commitCaption();

  return {
    leadingText: leadingParts.join('\n').trim(),
    images,
  };
}

/**
 * Extrai imagens inline dos ops do comentário ClickUp (`type: "image"`).
 * @deprecated prefer extractCommentImagesAndText — mantido para testes legados.
 */
export function extractCommentImages(raw: unknown): ClickUpCommentImage[] {
  return extractCommentImagesAndText(raw).images;
}

/**
 * Troca URLs nuas das imagens por URLs com `authz_token` vindas dos anexos da task.
 * Sem token o CDN do ClickUp redireciona e a <img> quebra no browser.
 */
export function enrichCommentImagesWithAttachments(
  images: ClickUpCommentImage[],
  attachments: ClickUpAttachmentAuthz[],
): ClickUpCommentImage[] {
  if (!attachments.length) return images;
  const byId = new Map(attachments.map((a) => [a.id, a]));
  return images.map((img) => {
    const att = byId.get(img.id);
    if (!att?.url) return img;
    return {
      ...img,
      name: att.name || img.name,
      url: att.url,
      thumbnailUrl: att.thumbnailUrl || img.thumbnailUrl || att.url,
    };
  });
}

export function normalizeClickUpAttachments(payload: unknown): ClickUpAttachmentAuthz[] {
  if (!payload || typeof payload !== 'object') return [];
  const root = payload as { attachments?: unknown };
  const list = Array.isArray(root.attachments) ? root.attachments : [];
  const out: ClickUpAttachmentAuthz[] = [];
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const a = raw as Record<string, unknown>;
    const id = String(a.id || '');
    const url = typeof a.url === 'string' ? a.url : '';
    if (!id || !url) continue;
    const name = typeof a.title === 'string' ? a.title : id;
    const mimetype = typeof a.mimetype === 'string' ? a.mimetype : null;
    if (!isLikelyImageMime(mimetype, name)) continue;
    out.push({
      id,
      url,
      name,
      parentId: a.parent_id != null ? String(a.parent_id) : null,
      mimetype,
      thumbnailUrl:
        (typeof a.thumbnail_medium === 'string' && a.thumbnail_medium) ||
        (typeof a.thumbnail_large === 'string' && a.thumbnail_large) ||
        (typeof a.thumbnail_small === 'string' && a.thumbnail_small) ||
        url,
    });
  }
  return out;
}

/**
 * Normaliza resposta ClickUp GET /task/:id/comment para preview no CR WEB.
 * Passe `attachments` (GET task) para liberar URLs autenticadas das imagens.
 */
export function normalizeClickUpComments(
  payload: unknown,
  attachments: ClickUpAttachmentAuthz[] = [],
): ClickUpCommentPreview[] {
  const root = payload as { comments?: unknown } | unknown[] | null;
  const list = Array.isArray(root)
    ? root
    : Array.isArray((root as { comments?: unknown })?.comments)
      ? ((root as { comments: unknown[] }).comments)
      : [];

  const attachmentsByParent = new Map<string, ClickUpAttachmentAuthz[]>();
  for (const att of attachments) {
    if (!att.parentId) continue;
    const bucket = attachmentsByParent.get(att.parentId) || [];
    bucket.push(att);
    attachmentsByParent.set(att.parentId, bucket);
  }

  const mapped: ClickUpCommentPreview[] = [];
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const c = raw as Record<string, unknown>;
    const id = String(c.id ?? mapped.length);
    const parsed = extractCommentImagesAndText(c);
    let images = enrichCommentImagesWithAttachments(parsed.images, attachments);

    const linked = attachmentsByParent.get(id) || [];
    for (const att of linked) {
      if (images.some((img) => img.id === att.id)) continue;
      images.push({
        id: att.id,
        name: att.name || att.id,
        url: att.url,
        thumbnailUrl: att.thumbnailUrl || att.url,
        caption: null,
      });
    }
    images = images.slice(0, MAX_IMAGES_PER_COMMENT);

    let text = parsed.leadingText;
    // Sem ops estruturados: cai no comment_text agregado e limpa nomes de arquivo.
    if (!Array.isArray(c.comment)) {
      text = parsed.leadingText;
      if (images.length && text) {
        const imageNames = new Set(images.map((img) => img.name));
        text = text
          .split('\n')
          .filter((line) => !isImageFilenameNoise(line, imageNames))
          .join('\n')
          .trim();
      }
    }

    text = truncate(text, MAX_TEXT_LEN);
    if (!text && images.length === 0) continue;

    const userObj = c.user as { username?: string; email?: string } | undefined;
    mapped.push({
      id,
      text,
      date: typeof c.date === 'string' ? c.date : null,
      user: userObj?.username || userObj?.email || null,
      images,
    });
  }

  return mapped.slice(0, MAX_COMMENTS);
}
