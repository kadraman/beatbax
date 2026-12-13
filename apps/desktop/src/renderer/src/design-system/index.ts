/** design-system barrel — feature 122. Feature code imports from here, never
 *  from the underlying library directly (agent-rules.md §7). */
export { Button, type ButtonProps } from './components/Button';
export { IconButton, type IconButtonProps } from './components/IconButton';
export { Dialog, type DialogProps } from './components/Dialog';
export { MenuRoot, MenuItem, MenuSeparator, type MenuRootProps, type MenuItemProps } from './components/Menu';
export { Tabs, TabPanel, type TabsProps, type TabDef } from './components/Tabs';
export { Tooltip, type TooltipProps } from './components/Tooltip';
export { ToastProvider, toast, type ToastSeverity } from './components/Toast';
export { Progress, Meter, type ProgressProps } from './components/Progress';
export {
  TextField, CheckboxField, SwitchField, RadioGroupField, SliderField,
  type TextFieldProps,
} from './components/Form';
export { Popover, type PopoverProps } from './components/Popover';
export { Icon, type IconName, type IconProps } from './icons';
export { announce } from './a11y/announce';
export { cx } from './utils/cx';
export { ThemeProvider, useTheme, type ThemeContextValue } from './theme/ThemeProvider';
