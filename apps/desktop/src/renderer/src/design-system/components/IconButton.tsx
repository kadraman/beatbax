/**
 * IconButton — icon-only button; requires aria-label (component-guidelines §1.2).
 */
import type { ButtonHTMLAttributes } from 'react';

import { Icon } from '../icons';
import { Button, type ButtonProps } from './Button';

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: string;
  /** Required for icon-only buttons (a11y). */
  label: string;
  variant?: ButtonProps['variant'];
  size?: ButtonProps['size'];
}

export function IconButton({ icon, label, variant = 'ghost', size = 'md', ...rest }: IconButtonProps): React.JSX.Element {
  return (
    <Button variant={variant} size={size} aria-label={label} title={rest.title ?? label} data-testid={rest['data-testid'] ?? 'bb-icon-button'} {...rest}>
      <Icon name={icon} />
    </Button>
  );
}
