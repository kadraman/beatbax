/**
 * Form field adapters over Base UI (FR-017; guidelines §1.4): Field + Input +
 * Checkbox + RadioGroup + Switch + Slider, with label / invalid / disabled
 * states and token styling.
 */
import { Field } from '@base-ui-components/react/field';
import { Input } from '@base-ui-components/react/input';
import { Checkbox } from '@base-ui-components/react/checkbox';
import { Radio } from '@base-ui-components/react/radio';
import { RadioGroup } from '@base-ui-components/react/radio-group';
import { Switch } from '@base-ui-components/react/switch';
import { Slider } from '@base-ui-components/react/slider';
import type { ReactNode } from 'react';

import { cx } from '../utils/cx';
import { Icon } from '../icons';
import './Form.css';

export interface TextFieldProps {
  id: string;
  label: ReactNode;
  value: string;
  onValueChange: (value: string) => void;
  type?: 'text' | 'number' | 'password';
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  error?: string;
  className?: string;
}

export function TextField({ id, label, value, onValueChange, type = 'text', placeholder, disabled, invalid, error, className }: TextFieldProps): React.JSX.Element {
  return (
    <Field.Root className={cx('bb-field', className)} data-testid={`bb-field-${id}`} invalid={invalid}>
      <Field.Label htmlFor={id} className="bb-field__label">{label}</Field.Label>
      <Field.Control
        id={id}
        render={<Input className="bb-field__input" data-testid={`bb-input-${id}`} />}
        value={value}
        onValueChange={(v: string) => onValueChange(v)}
        type={type}
        placeholder={placeholder}
        disabled={disabled}
        aria-invalid={invalid || undefined}
      />
      {invalid && error ? <div className="bb-field__error" role="alert">{error}</div> : null}
    </Field.Root>
  );
}

export function CheckboxField({ id, label, checked, onCheckedChange, disabled }: {
  id: string; label: ReactNode; checked: boolean; onCheckedChange: (v: boolean) => void; disabled?: boolean;
}): React.JSX.Element {
  return (
    <Field.Root className="bb-field bb-field--check" data-testid={`bb-field-${id}`}>
      <Checkbox.Root
        id={id}
        checked={checked}
        onCheckedChange={(v) => onCheckedChange(v === true)}
        disabled={disabled}
        className="bb-checkbox"
        data-testid={`bb-checkbox-${id}`}
      >
        <Checkbox.Indicator className="bb-checkbox__indicator">
          <Icon name="check" />
        </Checkbox.Indicator>
      </Checkbox.Root>
      <Field.Label htmlFor={id} className="bb-field__label">{label}</Field.Label>
    </Field.Root>
  );
}

export function SwitchField({ id, label, checked, onCheckedChange, disabled }: {
  id: string; label: ReactNode; checked: boolean; onCheckedChange: (v: boolean) => void; disabled?: boolean;
}): React.JSX.Element {
  return (
    <Field.Root className="bb-field bb-field--switch" data-testid={`bb-field-${id}`}>
      <Switch.Root
        id={id}
        checked={checked}
        onCheckedChange={(v) => onCheckedChange(v === true)}
        disabled={disabled}
        className="bb-switch"
        data-testid={`bb-switch-${id}`}
      >
        <Switch.Thumb className="bb-switch__thumb" />
      </Switch.Root>
      <Field.Label htmlFor={id} className="bb-field__label">{label}</Field.Label>
    </Field.Root>
  );
}

export function RadioGroupField({ name, label, value, onValueChange, options, disabled }: {
  name: string; label: ReactNode; value: string; onValueChange: (v: string) => void;
  options: Array<{ value: string; label: ReactNode }>; disabled?: boolean;
}): React.JSX.Element {
  return (
    <Field.Root className="bb-field" data-testid={`bb-field-${name}`}>
      <Field.Label className="bb-field__label">{label}</Field.Label>
      <RadioGroup
        name={name}
        value={value}
        onValueChange={(v) => onValueChange(String(v))}
        disabled={disabled}
        className="bb-radio-group"
      >
        {options.map((o) => (
          <div key={o.value} className="bb-radio">
            <Radio.Root id={`${name}-${o.value}`} value={o.value} className="bb-radio__root" data-testid={`bb-radio-${o.value}`}>
              <Radio.Indicator className="bb-radio__indicator" />
            </Radio.Root>
            <label htmlFor={`${name}-${o.value}`} className="bb-field__label">{o.label}</label>
          </div>
        ))}
      </RadioGroup>
    </Field.Root>
  );
}

export function SliderField({ id, label, value, onValueChange, min = 0, max = 100, step = 1, disabled, format }: {
  id: string; label: ReactNode; value: number; onValueChange: (v: number) => void;
  min?: number; max?: number; step?: number; disabled?: boolean; format?: (v: number) => string;
}): React.JSX.Element {
  return (
    <Field.Root className="bb-field" data-testid={`bb-field-${id}`}>
      <Field.Label htmlFor={id} className="bb-field__label">
        {label} <output className="bb-field__value" htmlFor={id}>{format ? format(value) : value}</output>
      </Field.Label>
      <Slider.Root
        id={id}
        value={value}
        onValueChange={(v) => onValueChange(Number(Array.isArray(v) ? v[0] : v))}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        className="bb-slider"
        data-testid={`bb-slider-${id}`}
      >
        <Slider.Control className="bb-slider__control">
          <Slider.Track className="bb-slider__track">
            <Slider.Indicator className="bb-slider__indicator" />
            <Slider.Thumb className="bb-slider__thumb" aria-label={typeof label === 'string' ? label : undefined} />
          </Slider.Track>
        </Slider.Control>
      </Slider.Root>
    </Field.Root>
  );
}
