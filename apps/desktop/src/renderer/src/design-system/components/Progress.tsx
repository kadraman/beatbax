/**
 * Progress / Meter — Base UI adapters (FR-017; guidelines §1.15:
 * role=progressbar / role=meter with aria-valuenow).
 */
import { Progress as BaseProgress } from '@base-ui-components/react/progress';
import { Meter as BaseMeter } from '@base-ui-components/react/meter';

import { cx } from '../utils/cx';
import './Progress.css';

export interface ProgressProps {
  value?: number; // 0..100; omit for indeterminate
  label?: string;
  className?: string;
}

export function Progress({ value, label, className }: ProgressProps): React.JSX.Element {
  return (
    <BaseProgress.Root value={value ?? null} className={cx('bb-progress', className)} data-testid="bb-progress" aria-label={label}>
      <BaseProgress.Track className="bb-progress__track">
        <BaseProgress.Indicator className="bb-progress__indicator" />
      </BaseProgress.Track>
    </BaseProgress.Root>
  );
}

export function Meter({ value, min = 0, max = 100, label, className }: { value: number; min?: number; max?: number; label?: string; className?: string }): React.JSX.Element {
  return (
    <BaseMeter.Root value={value} min={min} max={max} className={cx('bb-meter', className)} data-testid="bb-meter" aria-label={label}>
      <BaseMeter.Track className="bb-meter__track">
        <BaseMeter.Indicator className="bb-meter__indicator" />
      </BaseMeter.Track>
    </BaseMeter.Root>
  );
}
