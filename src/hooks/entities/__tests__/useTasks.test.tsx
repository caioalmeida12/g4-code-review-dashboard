import React from 'react';
import { describe, it, expect } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { filterTasksBySearch, matchesTaskStatus, useTasks } from '../useTasks';
import { server } from '../../../api/mocks/server';
import { mockClickUpTasks } from '../../../api/mocks/mockTasks';

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

describe('useTasks — busca client-side', () => {
  it('filtra por search sem refetch no backend', async () => {
    const requests: string[] = [];

    server.use(
      http.get('*/api/clickup/tasks', ({ request }) => {
        requests.push(request.url);
        const url = new URL(request.url);
        const status = url.searchParams.get('status');
        let tasks = [...mockClickUpTasks];
        if (status && status !== 'all') {
          const statusMap: Record<string, string> = {
            'code-review': 'code review',
            qa: 'qa',
            correcao: 'em correção',
            aprovado: 'aprovado',
          };
          const targetStatus = statusMap[status] || status;
          tasks = tasks.filter(
            (task) => task.status.status.toLowerCase() === targetStatus.toLowerCase(),
          );
        }
        return HttpResponse.json(tasks);
      }),
    );

    const { result, rerender } = renderHook(
      ({ search }: { search?: string }) => useTasks({ status: 'code-review', search }),
      {
        wrapper: createWrapper(),
        initialProps: { search: undefined as string | undefined },
      },
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
      expect(result.current.tasks.length).toBeGreaterThan(1);
    });

    expect(requests).toHaveLength(1);
    expect(new URL(requests[0]).searchParams.has('search')).toBe(false);

    await act(async () => {
      rerender({ search: 'socket' });
    });

    await waitFor(() => {
      expect(result.current.tasks).toHaveLength(1);
      expect(result.current.tasks[0].name).toMatch(/socket/i);
    });

    expect(requests).toHaveLength(1);
    expect(result.current.isFetching).toBe(false);
  });

  it('inclui ids que não estão na primeira página da lista', async () => {
    server.use(
      http.get('*/api/clickup/tasks', () => {
        return HttpResponse.json(mockClickUpTasks.filter((task) => task.id === 'task-1'));
      }),
      http.get('*/api/clickup/tasks/by-ids', ({ request }) => {
        const url = new URL(request.url);
        const ids = new Set((url.searchParams.get('ids') || '').split(',').filter(Boolean));
        return HttpResponse.json(
          mockClickUpTasks.filter((task) => ids.has(task.id) || ids.has(task.custom_id || '')),
        );
      }),
    );

    const { result } = renderHook(
      () => useTasks({ status: 'all', search: 'task-1 task-2 task-3' }),
      { wrapper: createWrapper() },
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
      expect(result.current.tasks.map((task) => task.id).sort()).toEqual([
        'task-1',
        'task-2',
        'task-3',
      ]);
    });
  });
});

describe('useTasks — refs colados com filtro de status', () => {
  it('com status all retorna todas as tasks dos refs', async () => {
    server.use(
      http.get('*/api/clickup/tasks/by-ids', ({ request }) => {
        const url = new URL(request.url);
        const ids = new Set((url.searchParams.get('ids') || '').split(',').filter(Boolean));
        return HttpResponse.json(
          mockClickUpTasks.filter((task) => ids.has(task.id) || ids.has(task.custom_id || '')),
        );
      }),
    );

    const { result } = renderHook(
      () => useTasks({ status: 'all', search: 'task-1 task-2 task-3' }),
      { wrapper: createWrapper() },
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
      expect(result.current.hasExplicitRefs).toBe(true);
      expect(result.current.tasks.map((t) => t.id).sort()).toEqual(['task-1', 'task-2', 'task-3']);
      expect(result.current.allRefTasks).toHaveLength(3);
    });
  });

  it('com status code-review filtra apenas tasks em code review', async () => {
    server.use(
      http.get('*/api/clickup/tasks/by-ids', ({ request }) => {
        const url = new URL(request.url);
        const ids = new Set((url.searchParams.get('ids') || '').split(',').filter(Boolean));
        return HttpResponse.json(
          mockClickUpTasks.filter((task) => ids.has(task.id) || ids.has(task.custom_id || '')),
        );
      }),
    );

    const { result } = renderHook(
      () => useTasks({ status: 'code-review', search: 'task-1 task-2 task-3' }),
      { wrapper: createWrapper() },
    );

    await waitFor(() => {
      expect(result.current.tasks.map((t) => t.id).sort()).toEqual(['task-1', 'task-3']);
    });
  });

  it('com status qa filtra apenas tasks em QA', async () => {
    server.use(
      http.get('*/api/clickup/tasks/by-ids', ({ request }) => {
        const url = new URL(request.url);
        const ids = new Set((url.searchParams.get('ids') || '').split(',').filter(Boolean));
        return HttpResponse.json(
          mockClickUpTasks.filter((task) => ids.has(task.id) || ids.has(task.custom_id || '')),
        );
      }),
    );

    const { result } = renderHook(
      () => useTasks({ status: 'qa', search: 'task-1 task-2 task-3' }),
      { wrapper: createWrapper() },
    );

    await waitFor(() => {
      expect(result.current.tasks.map((t) => t.id)).toEqual(['task-2']);
    });
  });
});

describe('matchesTaskStatus', () => {
  it('mapeia aliases de correção', () => {
    expect(
      matchesTaskStatus(
        {
          ...mockClickUpTasks[0],
          status: { status: 'pendência/correção', color: '', type: 'custom' },
        },
        'correcao',
      ),
    ).toBe(true);
  });
});

describe('filterTasksBySearch — refs ClickUp', () => {
  it('filtra por um link ClickUp com match exato de id', () => {
    const filtered = filterTasksBySearch(
      mockClickUpTasks,
      'https://app.clickup.com/t/3034181/task-1',
    );
    expect(filtered.map((t) => t.id)).toEqual(['task-1']);
  });

  it('filtra por vários links ClickUp (OR entre refs)', () => {
    const filtered = filterTasksBySearch(
      mockClickUpTasks,
      [
        'https://app.clickup.com/t/3034181/task-1',
        'https://app.clickup.com/t/task-3',
      ].join('\n'),
    );
    expect(filtered.map((t) => t.id).sort()).toEqual(['task-1', 'task-3']);
  });

  it('filtra por ids normalizados na barra (após paste)', () => {
    const filtered = filterTasksBySearch(mockClickUpTasks, 'task-1 task-2');
    expect(filtered.map((t) => t.id).sort()).toEqual(['task-1', 'task-2']);
  });

  it('mantém busca textual por includes quando não há refs ClickUp', () => {
    const filtered = filterTasksBySearch(mockClickUpTasks, 'socket');
    expect(filtered).toHaveLength(1);
    expect(filtered[0].name).toMatch(/socket/i);
  });
});

