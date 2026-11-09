import { describe, it, expect, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useAppPage } from '../useAppPage';

describe('useAppPage', () => {
  beforeEach(() => {
    window.location.hash = '';
  });

  it('defaults to review and switches to activity via hash', () => {
    const { result } = renderHook(() => useAppPage());
    expect(result.current[0]).toBe('review');

    act(() => {
      result.current[1]('activity');
    });

    expect(result.current[0]).toBe('activity');
    expect(window.location.hash).toBe('#/activity');
  });
});
