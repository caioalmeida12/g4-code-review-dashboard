import { describe, it, expect } from 'vitest';
import {
  markdownLiteToClickUpOps,
  buildClickUpCommentPayload,
} from '../clickupCommentFormat';

describe('markdownLiteToClickUpOps', () => {
  it('converte bold, italic, code e quebras', () => {
    const ops = markdownLiteToClickUpOps(
      '**CR — Devolver**\nMotivo: x\n_rodapé_\nUse `pre-release`',
    );
    expect(ops).toEqual([
      { text: 'CR — Devolver', attributes: { bold: true } },
      { text: '\n', attributes: {} },
      { text: 'Motivo: x', attributes: {} },
      { text: '\n', attributes: {} },
      { text: 'rodapé', attributes: { italic: true } },
      { text: '\n', attributes: {} },
      { text: 'Use ', attributes: {} },
      { text: 'pre-release', attributes: { code: true } },
    ]);
  });

  it('monta payload para POST do ClickUp', () => {
    const body = buildClickUpCommentPayload('**título**', false);
    expect(body.notify_all).toBe(false);
    expect(body.comment[0]).toEqual({
      text: 'título',
      attributes: { bold: true },
    });
  });
});
