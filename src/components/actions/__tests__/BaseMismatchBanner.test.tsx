import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { BaseMismatchBanner } from '../BaseMismatchBanner';

describe('BaseMismatchBanner', () => {
  it('mostra MR fora da base e dispara devolver', async () => {
    const user = userEvent.setup();
    const onDevolver = vi.fn();
    render(
      <BaseMismatchBanner
        reason="feature_wrong_base"
        taskTitle="feat: filtro"
        actualTarget="master"
        mrs={[
          {
            iid: 42,
            source_branch: 'feat/x',
            target_branch: 'master',
            project_path: 'g4/flex-platform',
          },
        ]}
        onDevolver={onDevolver}
      />,
    );

    expect(screen.getByTestId('base-mismatch-banner')).toBeInTheDocument();
    expect(screen.getByTestId('banner-expected-target')).toHaveTextContent('develop');
    expect(screen.getByTestId('banner-mr-42')).toHaveTextContent(/master/);
    expect(screen.getByTestId('base-mismatch-banner')).toHaveTextContent(/MR !42/);

    await user.click(screen.getByTestId('base-mismatch-devolver-btn'));
    expect(onDevolver).toHaveBeenCalled();
  });
});
