import {
  bankGroupsForPage,
  normalizeVisualPage,
  readVisualPage,
  visualInstrumentPresentation,
  visualPageDocumentKey,
  VISUAL_PAGE_DEFAULT,
  VISUAL_PAGES,
} from '../src/utils/visual-page';
import { storage } from '../src/utils/local-storage';

afterEach(() => {
  storage.remove('ui.visualPage.doc-a');
});

describe('visual-page', () => {
  test('normalizeVisualPage clamps unknown values to the default', () => {
    expect(normalizeVisualPage('song')).toBe('song');
    expect(normalizeVisualPage('mix')).toBe('mix');
    expect(normalizeVisualPage('bogus')).toBe(VISUAL_PAGE_DEFAULT);
    expect(normalizeVisualPage(undefined)).toBe(VISUAL_PAGE_DEFAULT);
  });

  test('VISUAL_PAGES is in the shared FM-1 order', () => {
    expect(VISUAL_PAGES).toEqual(['song', 'sequence', 'pattern', 'instrument', 'mix']);
  });

  test('visualPageDocumentKey sanitises paths and falls back to untitled', () => {
    expect(visualPageDocumentKey(null)).toBe('untitled');
    expect(visualPageDocumentKey('/Users/a/My Song.bax')).toBe('_Users_a_My_Song.bax');
    expect(visualPageDocumentKey('/a/b.bax')).not.toContain('/');
  });

  test('bankGroupsForPage follows the arranging page (spec 131 instrument scope)', () => {
    expect(bankGroupsForPage('song')).toEqual([]);
    expect(bankGroupsForPage('sequence')).toEqual(['patterns']);
    expect(bankGroupsForPage('pattern')).toEqual(['patterns', 'instruments']);
    expect(bankGroupsForPage('instrument')).toEqual(['instruments']);
    expect(bankGroupsForPage('mix')).toEqual([]);
  });

  test('visualInstrumentPresentation hosts the editor on the Visual Instrument page only', () => {
    expect(visualInstrumentPresentation('visual', 'instrument')).toBe('page');
    expect(visualInstrumentPresentation('visual', 'sequence')).toBe('modal');
    expect(visualInstrumentPresentation('visual', 'mix')).toBe('modal');
    expect(visualInstrumentPresentation('code', 'instrument')).toBe('modal');
  });

  test('readVisualPage and writeVisualPage round-trip per document', () => {
    storage.set('ui.visualPage.doc-a', 'pattern');
    expect(readVisualPage('doc-a')).toBe('pattern');
    expect(readVisualPage('doc-b')).toBe(VISUAL_PAGE_DEFAULT);
  });
});
