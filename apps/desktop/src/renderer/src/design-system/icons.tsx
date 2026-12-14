/**
 * Typed React icon registry (feature 122, agent-rules.md: no innerHTML icons in
 * new code). Paths are the Heroicons v2 outline set vendored in utils/icons.ts
 * (MIT). New code uses <Icon name="play" /> instead of icon() string injection.
 */
import { ICON_PATHS } from '../utils/icons';

export type IconName = keyof typeof ICON_PATHS;

export interface IconProps {
  name: string;
  className?: string;
  /** Stroke width; Heroicons default 1.5. */
  strokeWidth?: number;
  'aria-hidden'?: boolean;
}

export function Icon({ name, className, strokeWidth = 1.5 }: IconProps): React.JSX.Element | null {
  const path = ICON_PATHS[name];
  if (!path) return null;
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      className={className ?? 'bb-icon'}
      aria-hidden="true"
      data-icon={name}
      dangerouslySetInnerHTML={{ __html: path }}
    />
  );
}
