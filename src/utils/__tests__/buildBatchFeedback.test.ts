import { describe, expect, it } from 'vitest';
import { buildBatchFeedback } from '../buildBatchFeedback';
import type { CrActionEntry } from '../../types/crAction';
import type { BatchFeedbackTask } from '../buildBatchFeedback';

function task(partial: BatchFeedbackTask): BatchFeedbackTask {
  return partial;
}

function action(partial: CrActionEntry): CrActionEntry {
  return partial;
}

const tasks: BatchFeedbackTask[] = [
  task({
    id: '86ak3x5wr',
    name: 'Conflito no header',
    status: { status: 'pendência/correção' },
    has_conflicts: true,
  }),
  task({
    id: '86ak975k2',
    custom_id: 'DEZ-2',
    name: 'Filtro em QA',
    url: 'https://app.clickup.com/t/3034181/86ak975k2',
    status: { status: 'em homologação qa' },
  }),
  task({
    id: 'pipe-1',
    name: 'Esteira',
    status: { status: 'em correção' },
    has_pipeline_failure: true,
  }),
  task({
    id: 'base-1',
    name: 'Base',
    status: { status: 'correção' },
  }),
];

describe('buildBatchFeedback', () => {
  it('ordena pela lista colada e formata status no modo curto', () => {
    const text = buildBatchFeedback({
      tasks,
      actions: [],
      refOrder: ['86ak975k2', '86ak3x5wr'],
    });
    expect(text).toBe(
      [
        'https://app.clickup.com/t/3034181/86ak975k2 - QA',
        'https://app.clickup.com/t/3034181/86ak3x5wr - Correção (conflito)',
        'https://app.clickup.com/t/3034181/pipe-1 - Correção (falha na esteira)',
        'https://app.clickup.com/t/3034181/base-1 - Correção',
      ].join('\n'),
    );
  });

  it('enriquece com a ação mais recente de devolução', () => {
    const actions: CrActionEntry[] = [
      action({
        id: 'old',
        timestamp: '2026-12-01T10:00:00.000Z',
        action: 'return_pipeline',
        taskId: '86ak3x5wr',
      }),
      action({
        id: 'new',
        timestamp: '2026-12-07T10:00:00.000Z',
        action: 'return_conflict',
        taskId: '86ak3x5wr',
      }),
      action({
        id: 'pipe',
        timestamp: '2026-12-07T11:00:00.000Z',
        action: 'return_pipeline',
        taskCustomId: 'DEZ-2',
        taskId: '86ak975k2',
      }),
      action({
        id: 'base',
        timestamp: '2026-12-07T12:00:00.000Z',
        action: 'devolver',
        taskId: 'base-1',
        reasonId: 'homolog_wrong_base',
        detail: '**CR — Devolver para correção**\nMotivo: Esperado: pre-release. Atual: develop.',
      }),
      action({
        id: 'proof',
        timestamp: '2026-12-07T12:00:00.000Z',
        action: 'flush_return',
        taskId: 'pipe-1',
        reasonId: 'missing_proof',
      }),
      action({
        id: 'sync',
        timestamp: '2026-12-07T09:00:00.000Z',
        action: 'devolver',
        taskId: 'sync-1',
        reasonId: 'mr_not_synced',
      }),
    ];

    const short = buildBatchFeedback({
      tasks: [
        ...tasks,
        task({ id: 'sync-1', status: { status: 'code review' }, name: 'Sync' }),
        task({
          id: 'note-1',
          status: { status: 'em andamento' },
          name: 'Nota',
        }),
      ],
      actions: [
        ...actions,
        action({
          id: 'comment',
          timestamp: '2026-12-07T13:00:00.000Z',
          action: 'comment',
          taskId: 'note-1',
          detail:
            '**CR — Devolver para correção** Motivo: o dev não anexou a prova de comportamento no card e o texto passa de oitenta caracteres facilmente aqui',
        }),
      ],
    });

    expect(short).toContain('https://app.clickup.com/t/3034181/86ak3x5wr - Correção (conflito)');
    expect(short).toContain('https://app.clickup.com/t/3034181/86ak975k2 - QA (falha na esteira)');
    expect(short).toContain('https://app.clickup.com/t/3034181/pipe-1 - Correção (sem prova na task)');
    expect(short).toContain('https://app.clickup.com/t/3034181/base-1 - Correção (base errada)');
    expect(short).toContain('https://app.clickup.com/t/3034181/sync-1 - Code Review (MR desatualizada)');
    expect(short).toContain('o dev não anexou a prova');
    expect(short).not.toContain('Motivo:');
    expect(short).not.toContain('CR — Devolver');
    const noteLine = short.split('\n').find((line) => line.includes('note-1')) || '';
    expect(noteLine).toContain('o dev não anexou');
    expect(noteLine.endsWith('…)')).toBe(true);
    expect(noteLine).not.toContain('facilmente aqui');

    const detailed = buildBatchFeedback({
      tasks: [tasks[3]!, tasks[1]!],
      actions,
      mode: 'detailed',
      refOrder: ['DEZ-2', 'base-1'],
    });
    expect(detailed.startsWith('Finalizei as 2 tarefas: 1 QA, 1 Correção')).toBe(true);
    expect(detailed).toContain('86ak975k2 - QA — falha na esteira');
    expect(detailed).toContain('base-1 - Correção — base errada (pre-release)');
    expect(detailed).toContain('Atual: develop');
  });
});
