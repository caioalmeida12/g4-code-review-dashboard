import { describe, it, expect } from 'vitest';
import { normalizeClickUpComments } from '../clickupComments';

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
});
