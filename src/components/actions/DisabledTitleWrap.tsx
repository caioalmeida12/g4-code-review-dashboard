import React from 'react';

/**
 * Tooltip em botão desabilitado: browsers não disparam hover no `disabled`,
 * então o `title` fica no wrapper.
 * Mantém o wrapper sempre montado para não trocar o nó do botão no DOM
 * (evita referências stale em testes e perda de foco).
 */
export function DisabledTitleWrap({
  disabled,
  title,
  children,
  className = 'inline-flex',
}: {
  disabled: boolean;
  title?: string | null;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={className}
      title={disabled && title ? title : undefined}
      data-testid={disabled && title ? 'disabled-title-wrap' : undefined}
    >
      {children}
    </span>
  );
}
