import { describe, it, expect } from 'vitest';
import {
  enrichCommentImagesWithAttachments,
  extractCommentImages,
  extractCommentImagesAndText,
  normalizeClickUpAttachments,
  normalizeClickUpComments,
} from '../clickupComments';

describe('normalizeClickUpComments', () => {
  it('extrai texto, usuário e limita quantidade', () => {
    const comments = Array.from({ length: 20 }, (_, i) => ({
      id: `c${i}`,
      comment_text: `Comentário ${i} com prova`,
      date: '1700000000000',
      user: { username: `u${i}` },
    }));
    const result = normalizeClickUpComments({ comments });
    expect(result).toHaveLength(15);
    expect(result[0]).toEqual({
      id: 'c0',
      text: 'Comentário 0 com prova',
      date: '1700000000000',
      user: 'u0',
      images: [],
    });
  });

  it('trunca texto longo', () => {
    const long = 'x'.repeat(500);
    const result = normalizeClickUpComments({
      comments: [{ id: '1', comment_text: long }],
    });
    expect(result[0].text.length).toBeLessThanOrEqual(400);
    expect(result[0].text.endsWith('…')).toBe(true);
  });

  it('ignora comentários vazios', () => {
    expect(
      normalizeClickUpComments({
        comments: [{ id: '1', comment_text: '   ' }, { id: '2', comment_text: 'ok' }],
      }),
    ).toHaveLength(1);
  });

  it('mantém comentário só com imagem (sem texto útil)', () => {
    const result = normalizeClickUpComments(
      {
        comments: [
          {
            id: 'img-only',
            comment: [
              {
                text: 'image.png',
                type: 'image',
                image: {
                  id: 'abc.png',
                  url: 'https://cdn.example/abc.png',
                  name: 'image.png',
                },
              },
            ],
            comment_text: 'image.png',
          },
        ],
      },
      [
        {
          id: 'abc.png',
          url: 'https://cdn.example/abc.png?authz_token=tok',
          thumbnailUrl: 'https://cdn.example/abc_medium.png?authz_token=tok',
          name: 'image.png',
          parentId: 'img-only',
        },
      ],
    );
    expect(result).toHaveLength(1);
    expect(result[0].images).toHaveLength(1);
    expect(result[0].images[0].url).toContain('authz_token=tok');
    expect(result[0].images[0].caption).toBeNull();
    expect(result[0].text).toBe('');
  });

  it('associa legenda ao texto que segue cada imagem', () => {
    const result = normalizeClickUpComments({
      comments: [
        {
          id: 'with-captions',
          comment: [
            {
              type: 'image',
              text: 'image.png',
              image: {
                id: 'a.png',
                url: 'https://cdn.example/a.png',
                name: 'image.png',
              },
            },
            { text: 'Antes: checkbox marcado ao voltar', attributes: {} },
            {
              type: 'image',
              text: 'image.png',
              image: {
                id: 'b.png',
                url: 'https://cdn.example/b.png',
                name: 'image.png',
              },
            },
            { text: 'Depois: checkbox permanece desmarcado', attributes: {} },
          ],
          comment_text:
            'image.png\nAntes: checkbox marcado ao voltar\nimage.png\nDepois: checkbox permanece desmarcado',
        },
      ],
    });
    expect(result).toHaveLength(1);
    expect(result[0].text).toBe('');
    expect(result[0].images).toHaveLength(2);
    expect(result[0].images[0].caption).toBe('Antes: checkbox marcado ao voltar');
    expect(result[0].images[1].caption).toBe('Depois: checkbox permanece desmarcado');
  });
});

describe('extractCommentImagesAndText', () => {
  it('separa intro, imagens e legendas na ordem do ClickUp', () => {
    const parsed = extractCommentImagesAndText({
      comment: [
        { text: 'Segue a prova:', attributes: {} },
        {
          type: 'image',
          text: 'image.png',
          image: {
            id: 'a.png',
            url: 'https://cdn.example/a.png',
            name: 'image.png',
            thumbnail_medium: 'https://cdn.example/a_m.png',
          },
        },
        { text: 'print do relatório', attributes: {} },
      ],
    });
    expect(parsed.leadingText).toBe('Segue a prova:');
    expect(parsed.images).toEqual([
      {
        id: 'a.png',
        name: 'image.png',
        url: 'https://cdn.example/a.png',
        thumbnailUrl: 'https://cdn.example/a_m.png',
        caption: 'print do relatório',
      },
    ]);
  });
});

describe('extractCommentImages / enrich', () => {
  it('extrai ops type=image', () => {
    const images = extractCommentImages({
      comment: [
        {
          type: 'image',
          text: 'image.png',
          image: {
            id: 'a.png',
            url: 'https://cdn.example/a.png',
            name: 'image.png',
            thumbnail_medium: 'https://cdn.example/a_m.png',
          },
        },
        { text: 'depois', attributes: {} },
      ],
    });
    expect(images).toEqual([
      {
        id: 'a.png',
        name: 'image.png',
        url: 'https://cdn.example/a.png',
        thumbnailUrl: 'https://cdn.example/a_m.png',
        caption: 'depois',
      },
    ]);
  });

  it('enriquece com authz do anexo da task', () => {
    const enriched = enrichCommentImagesWithAttachments(
      [
        {
          id: 'a.png',
          name: 'image.png',
          url: 'https://cdn.example/a.png',
          thumbnailUrl: null,
          caption: 'legenda',
        },
      ],
      [
        {
          id: 'a.png',
          url: 'https://cdn.example/a.png?authz_token=xyz',
          thumbnailUrl: 'https://cdn.example/a_m.png?authz_token=xyz',
        },
      ],
    );
    expect(enriched[0].url).toContain('authz_token=xyz');
    expect(enriched[0].thumbnailUrl).toContain('authz_token=xyz');
    expect(enriched[0].caption).toBe('legenda');
  });
});

describe('normalizeClickUpAttachments', () => {
  it('filtra só imagens e lê thumbnails', () => {
    const atts = normalizeClickUpAttachments({
      attachments: [
        {
          id: '1.png',
          title: 'print.png',
          url: 'https://cdn/1.png?authz_token=a',
          mimetype: 'image/png',
          thumbnail_medium: 'https://cdn/1_m.png?authz_token=a',
          parent_id: 'c1',
        },
        {
          id: '2.pdf',
          title: 'doc.pdf',
          url: 'https://cdn/2.pdf?authz_token=b',
          mimetype: 'application/pdf',
        },
      ],
    });
    expect(atts).toHaveLength(1);
    expect(atts[0].id).toBe('1.png');
    expect(atts[0].parentId).toBe('c1');
  });
});
