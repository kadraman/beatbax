/**
 * Button — custom primitive (brand-critical; DEC-08 keeps buttons in-repo).
 * Token-styled per design-system.md; states per component-guidelines.md §1.1.
 */
import type { ButtonHTMLAttributes } from 'react';

import { cx } from '../utils/cx';
import './Button.css';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  type = 'button',
  ...rest
}: ButtonProps): React.JSX.Element {
  return (
    <button
      type={type}
      className={cx('bb-btn', `bb-btn--${variant}`, `bb-btn--${size}`, className)}
      data-testid={rest['data-testid'] ?? 'bb-button'}
      {...rest}
    />
  );
}
