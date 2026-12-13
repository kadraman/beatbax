/**
 * Tooltip — Base UI adapter (FR-017; guidelines §1.13: 500 ms delay, role=
 * tooltip, never carries essential information).
 */
import { Tooltip as BaseTooltip } from '@base-ui-components/react/tooltip';
import type { ReactElement, ReactNode } from 'react';

import './Tooltip.css';

export interface TooltipProps {
  content: ReactNode;
  children: ReactElement;
  delay?: number;
  /** Controlled open (optional; hover/focus opens by default). */
  open?: boolean;
}

export function Tooltip({ content, children, delay = 500, open }: TooltipProps): React.JSX.Element {
  return (
    <BaseTooltip.Provider delay={delay}>
      <BaseTooltip.Root open={open}>
        <BaseTooltip.Trigger render={children as ReactElement<Record<string, unknown>>} />
        <BaseTooltip.Portal>
          <BaseTooltip.Positioner>
            <BaseTooltip.Popup className="bb-tooltip" role="tooltip" data-testid="bb-tooltip">
              {content}
            </BaseTooltip.Popup>
          </BaseTooltip.Positioner>
        </BaseTooltip.Portal>
      </BaseTooltip.Root>
    </BaseTooltip.Provider>
  );
}
