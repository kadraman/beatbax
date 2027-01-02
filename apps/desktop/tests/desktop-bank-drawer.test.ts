/// <reference path="./test-types.d.ts" />

/**
 * Spec 131: bank drawer instrument rows — keyboard activation scope. Enter on
 * the row itself opens the instrument editor; Enter on a nested Rename /
 * Duplicate / Delete button bubbles to the row's keydown handler, so the row
 * must ignore events whose target is not the row itself and let the button
 * perform its own action instead.
 */

import { act } from 'react';

import { parse } from '@beatbax/engine/parser';

import { createDesktopBankDrawer, type DesktopBankDrawerHandle } from '../src/renderer/src/features/bank-drawer/DesktopBankDrawer';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SONG = [
  'chip gameboy',
  'inst lead type=pulse1',
  'inst bass type=wave',
  'pat a = C4 . E4 .',
  'channel 1 => inst lead seq a',
  '',
].join('\n');

describe('DesktopBankDrawer instrument row keyboard activation (spec 131)', () => {
  let container: HTMLDivElement;
  let drawer: DesktopBankDrawerHandle;
  let opened: string[];
  let applied: string[];

  beforeEach(async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    opened = [];
    applied = [];
    await act(async () => {
      drawer = createDesktopBankDrawer(container, {
        initialPage: 'instrument',
        getSource: () => SONG,
        getAst: () => parse(SONG),
        onApplySource: (next) => { applied.push(next); },
        onOpenPattern: () => undefined,
        onPreviewPattern: () => undefined,
        onOpenInstrument: (name) => { opened.push(name); },
      });
      drawer.update(SONG, parse(SONG));
      drawer.open();
    });
  });

  afterEach(async () => {
    await act(async () => drawer.dispose());
    container.remove();
  });

  const rowFor = (name: string): HTMLElement => {
    const item = [...container.querySelectorAll<HTMLElement>('.bb-bank-drawer__item')].find(
      (el) => el.querySelector('.bb-bank-drawer__item-name')?.textContent === name,
    );
    expect(item).toBeDefined();
    return item!.querySelector<HTMLElement>('.bb-bank-drawer__item-row')!;
  };

  const keyEnter = async (el: HTMLElement): Promise<void> => {
    await act(async () => {
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    });
  };

  it('Enter on the row itself opens the instrument editor', async () => {
    await keyEnter(rowFor('bass'));
    expect(opened).toEqual(['bass']);
  });

  it('Enter bubbling from a nested management button does not open the editor', async () => {
    const row = rowFor('bass');
    for (const label of ['Rename instrument', 'Duplicate instrument', 'Delete instrument']) {
      const btn = row.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
      expect(btn).toBeDefined();
      await keyEnter(btn!);
      expect(opened).toEqual([]);
    }
  });

  it('a management button still performs its own action on activation', async () => {
    const row = rowFor('bass');
    await act(async () => {
      row.querySelector<HTMLButtonElement>('button[aria-label="Duplicate instrument"]')!.click();
    });
    expect(opened).toEqual([]); // duplicating does not open the editor
    expect(applied).toHaveLength(1);
    expect(applied[0]).toContain('inst bass2');
  });
});
