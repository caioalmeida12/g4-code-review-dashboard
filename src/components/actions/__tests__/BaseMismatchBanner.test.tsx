import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { BaseMismatchBanner } from '../BaseMismatchBanner';

describe('BaseMismatchBanner', () => {
  it('mostra esperado vs atual e dispara devolver', async () => {
    const user = userEvent.setup();
    const onDevolver = vi.fn();
    render(
      <BaseMismatchBanner
        reason="feature_wrong_base"
        taskTitle="feat: filtro"
        actualTarget="master"
        onDevolver={onDevolver}
      />,
    );

    expect(screen.getByTestId('base-mismatch-banner')).toBeInTheDocument();
    expect(screen.getByText(/develop/i)).toBeInTheDocument();
    expect(screen.getByText(/master/i)).toBeInTheDocument();

    await user.click(screen.getByTestId('base-mismatch-devolver-btn'));
    expect(onDevolver).toHaveBeenCalled();
  });
});
