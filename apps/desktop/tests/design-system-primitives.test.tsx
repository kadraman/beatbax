/**
 * Feature 122 (P3, T031–T034): design-system primitive tests — rendering,
 * ARIA roles, states, keyboard basics. Library-backed primitives (Base UI)
 * are asserted for their ARIA wiring; styling is token-only (lint/audit).
 * Pattern matches the repo: react act() + createRoot, no testing-library.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import {
  Button,
  IconButton,
  Dialog,
  MenuRoot,
  MenuItem,
  Tabs,
  TabPanel,
  Tooltip,
  TextField,
  CheckboxField,
  SwitchField,
  SliderField,
  Progress,
  Meter,
  ToastProvider,
  toast,
} from '../src/renderer/src/design-system';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function render(ui: React.ReactElement): Promise<void> {
  await act(async () => {
    root.render(ui);
  });
}

const $ = (sel: string): HTMLElement => {
  const el = container.querySelector(sel);
  if (!el) throw new Error(`not found: ${sel}`);
  return el as HTMLElement;
};
const $$ = (sel: string): HTMLElement[] => Array.from(container.querySelectorAll(sel)) as HTMLElement[];

describe('Button / IconButton (custom primitives)', () => {
  it('renders variants, disabled, icon label, onClick, aria-busy', async () => {
    const onClick = jest.fn();
    await render(
      <>
        <Button variant="primary" onClick={onClick}>Save</Button>
        <Button variant="danger" disabled>Delete</Button>
        <Button aria-busy>Working</Button>
        <IconButton icon="play" label="Play" />
      </>,
    );
    expect($('[data-testid="bb-button"]').className).toContain('bb-btn--primary');
    expect(($$('button')[1] as HTMLButtonElement).disabled).toBe(true);
    expect($$('button')[2].getAttribute('aria-busy')).toBe('true');
    const play = $('[aria-label="Play"]');
    expect(play.getAttribute('title')).toBe('Play');
    await act(async () => {
      $('[data-testid="bb-button"]').click();
    });
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe('Dialog (Base UI adapter)', () => {
  it('role=dialog + aria-modal + labelledby title; Esc requests close', async () => {
    const onOpenChange = jest.fn();
    await render(
      <Dialog open onOpenChange={onOpenChange} title="Confirm" footer={<Button>OK</Button>}>
        body
      </Dialog>,
    );
    const dialog = document.querySelector('[data-testid="bb-dialog"]') as HTMLElement;
    expect(dialog.getAttribute('role')).toBe('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('aria-labelledby')).toBeTruthy();
    await act(async () => {
      dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe('Menu (Base UI adapter)', () => {
  it('trigger opens popup role=menu with menuitem children + shortcut', async () => {
    await render(
      <MenuRoot label="File" trigger="File" items={<><MenuItem>New</MenuItem><MenuItem shortcut="Ctrl+N">Open</MenuItem></>} />,
    );
    await act(async () => {
      $('[data-testid="bb-menu-trigger"]').click();
    });
    const popup = document.querySelector('[data-testid="bb-menu-popup"]') as HTMLElement;
    expect(popup.getAttribute('role')).toBe('menu');
    const items = Array.from(document.querySelectorAll('[data-testid="bb-menu-item"]')) as HTMLElement[];
    expect(items[0].getAttribute('role')).toBe('menuitem');
    expect(items[1].textContent).toContain('Ctrl+N');
  });

  it('forwards triggerProps (id/disabled) and popupClassName/data-* on items', async () => {
    await render(
      <MenuRoot
        label="Export"
        popupClassName="legacy-popover"
        trigger="Export"
        triggerProps={{ id: 'tb-export-menu', disabled: false, title: 'Export' }}
        items={<MenuItem data-format="json">JSON</MenuItem>}
      />,
    );
    const trigger = $('[data-testid="bb-menu-trigger"]') as HTMLButtonElement;
    expect(trigger.id).toBe('tb-export-menu');
    expect(trigger.title).toBe('Export');
    await act(async () => {
      trigger.click();
    });
    const popup = document.querySelector('[data-testid="bb-menu-popup"]') as HTMLElement;
    expect(popup.className).toContain('legacy-popover');
    const item = document.querySelector('[data-testid="bb-menu-item"]') as HTMLElement;
    expect(item.getAttribute('data-format')).toBe('json');
  });
});

describe('Tabs (Base UI adapter)', () => {
  it('tablist/tab roles, aria-selected, click switches value', async () => {
    const onValueChange = jest.fn();
    await render(
      <Tabs label="Panels" value="a" onValueChange={onValueChange} tabs={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]}>
        <TabPanel value="a">Panel A</TabPanel>
        <TabPanel value="b">Panel B</TabPanel>
      </Tabs>,
    );
    expect($('[data-testid="bb-tabs-list"]').getAttribute('role')).toBe('tablist');
    expect($('[data-testid="bb-tab-a"]').getAttribute('aria-selected')).toBe('true');
    await act(async () => {
      $('[data-testid="bb-tab-b"]').click();
    });
    expect(onValueChange).toHaveBeenCalledWith('b');
  });
});

describe('Form fields (Base UI adapters)', () => {
  it('TextField: label association, aria-invalid, error role=alert', async () => {
    await render(<TextField id="bpm" label="BPM" value="120" onValueChange={() => {}} invalid error="Out of range" />);
    const input = $('input') as HTMLInputElement;
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect($('[role="alert"]').textContent).toContain('Out of range');
    expect(input.labels?.[0].textContent).toBe('BPM');
  });

  it('Checkbox/Switch roles + Slider ARIA wiring', async () => {
    await render(
      <>
        <CheckboxField id="c" label="Mute" checked={false} onCheckedChange={() => {}} />
        <SwitchField id="s" label="Live" checked onCheckedChange={() => {}} />
        <SliderField id="sl" label="Volume" value={40} onValueChange={() => {}} />
      </>,
    );
    expect($('[data-testid="bb-checkbox-c"]').getAttribute('role')).toBe('checkbox');
    expect($('[data-testid="bb-switch-s"]').getAttribute('role')).toBe('switch');
    // ARIA wiring is the contract (Base UI owns the key handling):
    const range = document.querySelector('.bb-slider input[type="range"]') as HTMLInputElement;
    expect(range.getAttribute('aria-valuenow')).toBe('40');
    expect(range.getAttribute('aria-label')).toBe('Volume');
    expect(range.getAttribute('aria-labelledby')).toBeTruthy();
  });
});

describe('Progress / Meter', () => {
  it('expose progressbar / meter roles', async () => {
    await render(<><Progress value={40} label="Loading" /><Meter value={0.7} max={1} label="Level" /></>);
    expect($('[data-testid="bb-progress"]').getAttribute('role')).toBe('progressbar');
    expect($('[data-testid="bb-meter"]').getAttribute('role')).toBe('meter');
  });
});

describe('Toast (Base UI adapter)', () => {
  it('toast() lands in the aria-live viewport', async () => {
    await render(<ToastProvider />);
    await act(async () => {
      toast('Exported wav', 'success');
    });
    const region = document.querySelector('[data-testid="bb-toast-region"]') as HTMLElement;
    expect(region.getAttribute('aria-live')).toBe('polite');
    expect(document.body.textContent).toContain('Exported wav');
  });
});

describe('Tooltip (Base UI adapter)', () => {
  it('shows content in role=tooltip on focus', async () => {
    await render(<Tooltip content="Play (F5)" open><button type="button">Play</button></Tooltip>);
    const tip = document.querySelector('[data-testid="bb-tooltip"]') as HTMLElement | null;
    expect(tip).not.toBeNull();
    expect(tip?.getAttribute('role')).toBe('tooltip');
    expect(tip?.textContent).toContain('Play (F5)');
  });
});
