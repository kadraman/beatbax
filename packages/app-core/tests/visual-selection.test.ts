import { VisualSelection } from '../src/editor/visual-selection';
import { VisualCommandRegistry } from '../src/editor/visual-command-registry';

describe('VisualSelection', () => {
  test('selects a single item and clears the previous selection', () => {
    const s = new VisualSelection();
    s.select(2);
    expect(s.indices()).toEqual([2]);
    s.select(5);
    expect(s.indices()).toEqual([5]);
  });

  test('extend selects a contiguous range from the anchor', () => {
    const s = new VisualSelection();
    s.select(3);
    s.extend(6);
    expect(s.indices()).toEqual([3, 4, 5, 6]);
    s.extend(1);
    expect(s.indices()).toEqual([1, 2, 3]);
  });

  test('toggle adds and removes an item without disturbing others', () => {
    const s = new VisualSelection();
    s.select(2);
    s.extend(4);
    s.toggle(6);
    expect(s.indices()).toEqual([2, 3, 4, 6]);
    s.toggle(3);
    expect(s.indices()).toEqual([2, 4, 6]);
  });

  test('isContiguous reports gaps', () => {
    const s = new VisualSelection();
    s.select(2);
    s.extend(4);
    expect(s.isContiguous).toBe(true);
    s.toggle(6);
    expect(s.isContiguous).toBe(false);
  });

  test('moveFocus moves a single selection and clamps to bounds', () => {
    const s = new VisualSelection();
    s.select(1);
    expect(s.moveFocus(1)).toBe(2);
    expect(s.moveFocus(5, 0, 3)).toBe(3);
    expect(s.moveFocus(-10, 0, 3)).toBe(0);
  });

  test('moveFocus returns null for a multi-selection', () => {
    const s = new VisualSelection();
    s.select(1);
    s.extend(3);
    expect(s.moveFocus(1)).toBeNull();
  });
});

describe('VisualCommandRegistry', () => {
  test('registers, lists and runs commands', () => {
    const registry = new VisualCommandRegistry();
    const run = jest.fn();
    registry.register({ id: 'dup', label: 'Duplicate', enabled: () => true, run });
    expect(registry.list().map((c) => c.id)).toEqual(['dup']);
    expect(registry.run('dup')).toBe(true);
    expect(run).toHaveBeenCalledTimes(1);
  });

  test('skips disabled commands', () => {
    const registry = new VisualCommandRegistry();
    const run = jest.fn();
    registry.register({ id: 'del', label: 'Delete', enabled: () => false, run });
    expect(registry.run('del')).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });

  test('returns false for an unknown command', () => {
    const registry = new VisualCommandRegistry();
    expect(registry.run('nope')).toBe(false);
  });

  test('unregister removes the command', () => {
    const registry = new VisualCommandRegistry();
    const run = jest.fn();
    const unregister = registry.register({ id: 'x', label: 'X', enabled: () => true, run });
    unregister();
    expect(registry.get('x')).toBeUndefined();
    expect(registry.run('x')).toBe(false);
  });
});
