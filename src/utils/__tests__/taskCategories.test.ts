import { describe, it, expect } from 'vitest';
import { getTaskCategory, TASK_CATEGORIES } from '../taskCategories';
import type { ClickUpTask } from '../../types/task';

function makeTask(overrides: Partial<ClickUpTask>): ClickUpTask {
  return {
    id: 'test-1',
    name: 'Test Task',
    status: { status: 'code review', color: '#fff', type: 'custom' },
    date_created: '123',
    date_updated: '123',
    creator: { id: 1, username: 'dev', email: 'dev@test.com' },
    assignees: [],
    tags: [],
    url: 'http://test',
    ...overrides,
  };
}

describe('taskCategories - getTaskCategory', () => {
  it('classifica como CORRECAO quando possui tag de correção', () => {
    const task = makeTask({
      tags: [{ name: 'cr-front-end-corrigir', tag_fg: '#fff', tag_bg: '#000' }],
    });
    expect(getTaskCategory(task)).toBe('CORRECAO');
    expect(TASK_CATEGORIES.CORRECAO.label).toContain('PENDÊNCIA / CORREÇÃO');
  });

  it('classifica como PENDENTE quando não possui aprovação do front-end', () => {
    const task = makeTask({
      tags: [{ name: 'front-end', tag_fg: '#fff', tag_bg: '#000' }],
    });
    expect(getTaskCategory(task)).toBe('PENDENTE');
  });

  it('classifica como OK_FRONT para tarefa 100% front-end aprovada no front', () => {
    const task = makeTask({
      touches_frontend: true,
      touches_backend: false,
      is_mixed: false,
      has_front_ok: true,
      tags: [{ name: 'cr-front-end-ok', tag_fg: '#fff', tag_bg: '#000' }],
    });
    expect(getTaskCategory(task)).toBe('OK_FRONT');
    expect(TASK_CATEGORIES.OK_FRONT.label).toBe('✅ CR 100% OK (APENAS FRONT-END)');
  });

  it('classifica como PARCIAL para tarefa mista aprovada no front-end mas aguardando back-end', () => {
    const task = makeTask({
      touches_frontend: true,
      touches_backend: true,
      is_mixed: true,
      has_front_ok: true,
      has_back_ok: false,
      tags: [
        { name: 'cr-front-end-ok', tag_fg: '#fff', tag_bg: '#000' },
        { name: 'back-end', tag_fg: '#fff', tag_bg: '#000' },
      ],
    });
    expect(getTaskCategory(task)).toBe('PARCIAL');
    expect(TASK_CATEGORIES.PARCIAL.label).toBe('🔄 CR FRONT-END OK (FRONT+BACK - PENDENTE BACK)');
  });

  it('classifica como OK_MIXED para tarefa mista aprovada tanto no front-end quanto no back-end', () => {
    const task = makeTask({
      touches_frontend: true,
      touches_backend: true,
      is_mixed: true,
      has_front_ok: true,
      has_back_ok: true,
      tags: [
        { name: 'cr-front-end-ok', tag_fg: '#fff', tag_bg: '#000' },
        { name: 'cr-back-end-ok', tag_fg: '#fff', tag_bg: '#000' },
      ],
    });
    expect(getTaskCategory(task)).toBe('OK_MIXED');
    expect(TASK_CATEGORIES.OK_MIXED.label).toBe('✅ CR 100% OK (FRONT + BACK)');
  });

  it('classifica como PARCIAL ou OK se possui cr-front-end-ok mesmo contendo tag legada de correção', () => {
    const task = makeTask({
      id: '86ajpjn4h',
      touches_frontend: true,
      touches_backend: true,
      is_mixed: true,
      has_front_ok: true,
      has_back_ok: false,
      tags: [
        { name: 'cr-front-end-corrigir', tag_fg: '#fff', tag_bg: '#000' },
        { name: 'cr-front-end-ok', tag_fg: '#fff', tag_bg: '#000' },
      ],
    });
    expect(getTaskCategory(task)).toBe('PARCIAL');
  });

  it('classifica como CORRECAO no modelo novo com cr-corrigir', () => {
    const task = makeTask({
      tags: [{ name: 'cr-corrigir', tag_fg: '#fff', tag_bg: '#000' }],
    });
    expect(getTaskCategory(task)).toBe('CORRECAO');
  });

  it('classifica como OK no modelo novo com cr-ok', () => {
    const task = makeTask({
      tags: [{ name: 'cr-ok', tag_fg: '#fff', tag_bg: '#000' }],
    });
    expect(getTaskCategory(task)).toBe('OK');
    expect(TASK_CATEGORIES.OK.label).toBe('✅ CR OK');
  });

  it('cr-ok prevalece sobre cr-corrigir no modelo novo', () => {
    const task = makeTask({
      tags: [
        { name: 'cr-corrigir', tag_fg: '#fff', tag_bg: '#000' },
        { name: 'cr-ok', tag_fg: '#fff', tag_bg: '#000' },
      ],
    });
    expect(getTaskCategory(task)).toBe('OK');
  });
});
