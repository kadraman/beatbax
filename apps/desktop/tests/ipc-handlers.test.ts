/** @jest-environment node */

import os from 'node:os';
import path from 'node:path';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import {
  assertAbsoluteFilePath,
  assertRemoteAssetUrl,
  addRecentFileEntry,
  clearRecentFileEntries,
  existsSyncSafe,
  fetchRemoteAssetBytes,
  isRemoteAssetHostAllowed,
  mergeRecentFiles,
  normalizeRemoteAssetHost,
  persistFile,
  chooseOpenFile,
  chooseMidiFile,
  chooseImportConfigFile,
  readDesktopRemoteAssetAllowlist,
  readFileSyncSafe,
  toFileBuffer,
  writeDesktopRemoteAssetAllowlist,
} from '../src/main/ipc-handlers';

jest.mock('electron', () => ({
  dialog: {
    showOpenDialog: jest.fn(),
    showSaveDialog: jest.fn(),
  },
  app: {
    addRecentDocument: jest.fn(),
    clearRecentDocuments: jest.fn(),
    getPath: jest.fn(() => os.tmpdir()),
  },
}));

const { dialog, app } = jest.requireMock<{
  dialog: { showSaveDialog: jest.Mock; showOpenDialog: jest.Mock };
  app: { addRecentDocument: jest.Mock; clearRecentDocuments: jest.Mock; getPath: jest.Mock };
}>('electron');

describe('ipc handlers path validation', () => {
  const songPath = path.join(os.tmpdir(), 'song.bax');
  const olderPath = path.join(os.tmpdir(), 'older.bax');

  it('accepts absolute normalized paths', () => {
    expect(assertAbsoluteFilePath(songPath)).toBe(path.resolve(songPath));
  });

  it('rejects relative paths', () => {
    expect(() => assertAbsoluteFilePath('../song.bax')).toThrow('Expected an absolute file path.');
  });

  it('rejects relative paths used by desktop:watch-document', () => {
    expect(() => assertAbsoluteFilePath('reload-test.bax')).toThrow('Expected an absolute file path.');
  });

  it('rejects path traversal segments', () => {
    const traversalPath = `${path.dirname(os.tmpdir())}${path.sep}..${path.sep}song.bax`;
    expect(() => assertAbsoluteFilePath(traversalPath)).toThrow('Path traversal is not allowed.');
  });

  it('deduplicates and prepends recent files', () => {
    expect(mergeRecentFiles([olderPath, songPath], songPath)).toEqual([
      path.resolve(songPath),
      path.resolve(olderPath),
    ]);
  });

  it('skips invalid persisted recent file entries while merging', () => {
    const traversalPath = `${path.dirname(os.tmpdir())}${path.sep}..${path.sep}legacy.bax`;

    expect(mergeRecentFiles(['relative.bax', traversalPath, olderPath], songPath)).toEqual([
      path.resolve(songPath),
      path.resolve(olderPath),
    ]);
  });

  it('deduplicates recent files case-insensitively on Windows', () => {
    const originalPlatform = Object.getOwnPropertyDescriptor(process, 'platform');
    Object.defineProperty(process, 'platform', { value: 'win32' });
    const upperPath = path.join(os.tmpdir(), 'SONG.bax');
    const lowerPath = path.join(os.tmpdir(), 'song.bax');

    try {
      expect(mergeRecentFiles([upperPath, olderPath], lowerPath)).toEqual([
        path.resolve(lowerPath),
        path.resolve(olderPath),
      ]);
    } finally {
      if (originalPlatform) Object.defineProperty(process, 'platform', originalPlatform);
    }
  });
});

describe('addRecentFileEntry', () => {
  let tempDir = '';

  beforeEach(() => {
    tempDir = mkdtempSync(path.join(os.tmpdir(), 'beatbax-recent-'));
    app.addRecentDocument.mockReset();
    app.clearRecentDocuments.mockReset();
  });

  afterEach(() => {
    if (tempDir) rmSync(tempDir, { recursive: true, force: true });
  });

  it('registers the normalized path with the OS recent-documents list', async () => {
    const recentFilesPath = path.join(tempDir, 'recent-files.json');
    const unnormalized = `${tempDir}${path.sep}.${path.sep}song.bax`;

    await addRecentFileEntry(recentFilesPath, unnormalized);

    expect(app.addRecentDocument).toHaveBeenCalledWith(path.resolve(unnormalized));
    expect(app.addRecentDocument).not.toHaveBeenCalledWith(unnormalized);
  });

  it('clears stored and OS recent documents', async () => {
    const recentFilesPath = path.join(tempDir, 'recent-files.json');
    writeFileSync(recentFilesPath, JSON.stringify([path.join(tempDir, 'song.bax')]), 'utf8');

    await clearRecentFileEntries(recentFilesPath);

    expect(JSON.parse(readFileSync(recentFilesPath, 'utf8'))).toEqual([]);
    expect(app.clearRecentDocuments).toHaveBeenCalledTimes(1);
  });
});

describe('toFileBuffer', () => {
  it('accepts Uint8Array payloads', () => {
    expect(toFileBuffer(new Uint8Array([65, 66])).toString('utf8')).toBe('AB');
  });

  it('accepts plain numeric arrays from IPC serialization', () => {
    expect(toFileBuffer([65, 66]).toString('utf8')).toBe('AB');
  });
});

describe('persistFile', () => {
  let tempDir = '';

  beforeEach(() => {
    tempDir = mkdtempSync(path.join(os.tmpdir(), 'beatbax-save-'));
    dialog.showSaveDialog.mockReset();
    app.getPath.mockImplementation((name: string) => {
      if (name === 'userData') return tempDir;
      return os.tmpdir();
    });
  });

  afterEach(() => {
    if (tempDir) rmSync(tempDir, { recursive: true, force: true });
  });

  it('writes without dialog when showDialog is false and path is absolute', async () => {
    const target = path.join(tempDir, 'song.bax');
    const content = Buffer.from('chip gameboy\n');

    const savedPath = await persistFile({} as never, { defaultPath: target, showDialog: false }, content);

    expect(savedPath).toBe(path.resolve(target));
    expect(readFileSync(target, 'utf8')).toBe('chip gameboy\n');
    expect(dialog.showSaveDialog).not.toHaveBeenCalled();
  });

  it('uses export-specific filters when an extension is provided', async () => {
    const target = path.join(tempDir, 'green_zone.vgm');
    dialog.showSaveDialog.mockResolvedValue({ canceled: false, filePath: target });

    await persistFile(
      {} as never,
      { defaultPath: target, showDialog: true, extension: 'vgm', title: 'Export green_zone.vgm' },
      Buffer.from([0x56, 0x67, 0x6d]),
    );

    expect(dialog.showSaveDialog).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        defaultPath: target,
        filters: [
          { name: 'VGM files', extensions: ['vgm'] },
          { name: 'All Files', extensions: ['*'] },
        ],
      }),
    );
  });

  it('puts a bare Save filename in the last Open/Save folder', async () => {
    const lastDir = path.join(tempDir, 'pack');
    mkdirSync(lastDir);
    writeFileSync(
      path.join(tempDir, 'last-file-dialog.json'),
      JSON.stringify({ version: 1, directory: lastDir }),
    );
    const target = path.join(lastDir, 'untitled.bax');
    dialog.showSaveDialog.mockResolvedValue({ canceled: false, filePath: target });

    await persistFile({} as never, { defaultPath: 'untitled.bax', showDialog: true }, Buffer.from('chip gameboy\n'));

    expect(dialog.showSaveDialog).toHaveBeenCalledWith(
      {},
      expect.objectContaining({ defaultPath: target }),
    );
  });
});

describe('chooseOpenFile last-folder', () => {
  let tempDir = '';

  beforeEach(() => {
    tempDir = mkdtempSync(path.join(os.tmpdir(), 'beatbax-open-'));
    dialog.showOpenDialog.mockReset();
    app.getPath.mockImplementation((name: string) => {
      if (name === 'userData') return tempDir;
      if (name === 'documents') return tempDir;
      return os.tmpdir();
    });
  });

  afterEach(() => {
    if (tempDir) rmSync(tempDir, { recursive: true, force: true });
  });

  it('starts the next Open dialog in the folder of the last chosen file', async () => {
    const firstDir = path.join(tempDir, 'first');
    const secondDir = path.join(tempDir, 'second');
    mkdirSync(firstDir);
    mkdirSync(secondDir);
    const firstSong = path.join(firstDir, 'a.bax');
    const secondSong = path.join(secondDir, 'b.bax');
    writeFileSync(firstSong, 'chip gameboy\n');
    writeFileSync(secondSong, 'chip gameboy\n');

    dialog.showOpenDialog.mockResolvedValueOnce({ canceled: false, filePaths: [firstSong] });
    await chooseOpenFile({} as never, {});

    dialog.showOpenDialog.mockResolvedValueOnce({ canceled: false, filePaths: [secondSong] });
    await chooseOpenFile({} as never, {});

    expect(dialog.showOpenDialog.mock.calls[1][1].defaultPath).toBe(firstDir);
  });

  it('returns MIDI and exact sibling config bytes and remembers the MIDI folder', async () => {
    const midi = path.join(tempDir, 'Song.take.MIDI');
    const companion = path.join(tempDir, 'Song.take.import.json');
    writeFileSync(midi, Buffer.from([0x4d, 0x54, 0x68, 0x64]));
    writeFileSync(companion, '{"chip":"nes"}');
    dialog.showOpenDialog.mockResolvedValueOnce({ canceled: false, filePaths: [midi] });
    const result = await chooseMidiFile({} as never);
    expect(result?.midi).toEqual({ path: midi, name: 'Song.take.MIDI', data: Uint8Array.of(0x4d, 0x54, 0x68, 0x64) });
    expect(result?.companionConfig).toEqual({
      path: companion, name: 'Song.take.import.json', data: Uint8Array.from(Buffer.from('{"chip":"nes"}')),
    });
    expect(dialog.showOpenDialog.mock.calls[0][1].filters.map((filter: { extensions: string[] }) => filter.extensions))
      .toEqual([['mid', 'midi'], ['*']]);

    dialog.showOpenDialog.mockResolvedValueOnce({ canceled: true, filePaths: [midi] });
    await expect(chooseMidiFile({} as never)).resolves.toBeNull();
    expect(dialog.showOpenDialog.mock.calls[1][1].defaultPath).toBe(tempDir);
  });

  it('ignores plain JSON, directories and oversized companion files', async () => {
    const midi = path.join(tempDir, 'Song.mid');
    const companion = path.join(tempDir, 'Song.import.json');
    writeFileSync(midi, 'midi');
    writeFileSync(path.join(tempDir, 'Song.json'), '{}');
    for (const prepare of [
      () => {},
      () => mkdirSync(companion),
      () => { rmSync(companion, { recursive: true }); writeFileSync(companion, Buffer.alloc(1024 * 1024)); },
    ]) {
      prepare();
      dialog.showOpenDialog.mockResolvedValueOnce({ canceled: false, filePaths: [midi] });
      expect((await chooseMidiFile({} as never))?.companionConfig).toBeUndefined();
    }
  });

  it('browses for JSON in the MIDI directory without changing the remembered folder', async () => {
    const otherDir = path.join(tempDir, 'configs');
    mkdirSync(otherDir);
    const midi = path.join(tempDir, 'Song.mid');
    const chosen = path.join(otherDir, 'picked.json');
    writeFileSync(midi, 'midi');
    writeFileSync(chosen, '{}');
    dialog.showOpenDialog.mockResolvedValueOnce({ canceled: false, filePaths: [midi] });
    await chooseMidiFile({} as never);
    dialog.showOpenDialog.mockResolvedValueOnce({ canceled: false, filePaths: [chosen] });
    expect(await chooseImportConfigFile({} as never, tempDir)).toEqual({
      path: chosen, name: 'picked.json', data: Uint8Array.of(123, 125),
    });
    expect(dialog.showOpenDialog.mock.calls[1][1]).toMatchObject({
      defaultPath: tempDir, filters: [{ extensions: ['json'] }],
    });
    dialog.showOpenDialog.mockResolvedValueOnce({ canceled: true, filePaths: [] });
    await expect(chooseMidiFile({} as never)).resolves.toBeNull();
    expect(dialog.showOpenDialog.mock.calls[2][1].defaultPath).toBe(tempDir);
  });
});

describe('desktop sync file reads', () => {
  let tempDir = '';

  beforeEach(() => {
    tempDir = mkdtempSync(path.join(os.tmpdir(), 'beatbax-read-'));
  });

  afterEach(() => {
    if (tempDir) rmSync(tempDir, { recursive: true, force: true });
  });

  it('reads text files with path validation', () => {
    const target = path.join(tempDir, 'foo.ins');
    writeFileSync(target, 'inst foo\n', 'utf8');

    expect(readFileSyncSafe(target, 'utf-8')).toBe('inst foo\n');
  });

  it('reports file existence with path validation', () => {
    const target = path.join(tempDir, 'foo.ins');
    writeFileSync(target, 'inst foo\n', 'utf8');

    expect(existsSyncSafe(path.join(tempDir, 'missing.ins'))).toBe(false);
    expect(existsSyncSafe(target)).toBe(true);
  });
});

describe('remote asset URL policy', () => {
  it('allows the default GitHub raw host', async () => {
    await expect(isRemoteAssetHostAllowed('raw.githubusercontent.com')).resolves.toBe(true);
  });

  it('rejects hosts outside the allowlist', async () => {
    await expect(isRemoteAssetHostAllowed('example.com')).resolves.toBe(false);
  });

  it('accepts valid https URL on allowed host', async () => {
    const parsed = await assertRemoteAssetUrl('https://raw.githubusercontent.com/kadraman/beatbax/main/songs/nes/samples/ik_snare.dmc');
    expect(parsed.hostname).toBe('raw.githubusercontent.com');
  });

  it('rejects non-https URLs', async () => {
    await expect(assertRemoteAssetUrl('http://raw.githubusercontent.com/foo/bar')).rejects.toThrow(
      'Only https:// remote assets are allowed in Desktop.',
    );
  });

  it('rejects disallowed hosts with remediation guidance', async () => {
    await expect(assertRemoteAssetUrl('https://example.com/sample.dmc')).rejects.toThrow(
      "Remote asset host 'example.com' is not in the Desktop allowlist. Add it under Settings → Advanced → Remote host allowlist.",
    );
  });

  it('rejects URLs with credentials', async () => {
    await expect(assertRemoteAssetUrl('https://user:pass@raw.githubusercontent.com/foo/bar.dmc')).rejects.toThrow(
      'Remote asset URL must not include credentials.',
    );
  });

  it('rejects URLs with explicit ports', async () => {
    await expect(assertRemoteAssetUrl('https://raw.githubusercontent.com:8443/foo/bar.dmc')).rejects.toThrow(
      'Remote asset URL must not include an explicit port.',
    );
  });
});

describe('remote asset allowlist persistence', () => {
  let tempDir = '';

  beforeEach(() => {
    tempDir = mkdtempSync(path.join(os.tmpdir(), 'beatbax-allowlist-'));
    app.getPath.mockImplementation((name: string) => {
      if (name === 'userData') return tempDir;
      return os.tmpdir();
    });
  });

  afterEach(() => {
    app.getPath.mockImplementation(() => os.tmpdir());
    if (tempDir) rmSync(tempDir, { recursive: true, force: true });
  });

  it('normalizes hostnames to lowercase bare hosts', () => {
    expect(normalizeRemoteAssetHost(' Raw.GitHubusercontent.com ')).toBe('raw.githubusercontent.com');
  });

  it('rejects invalid host entries', () => {
    expect(() => normalizeRemoteAssetHost('https://raw.githubusercontent.com')).toThrow('must be a hostname only');
    expect(() => normalizeRemoteAssetHost('example.com/path')).toThrow('must be a hostname only');
    expect(() => normalizeRemoteAssetHost('*.example.com')).toThrow('must not use wildcards');
  });

  it('writes and reads a normalized allowlist', async () => {
    const saved = await writeDesktopRemoteAssetAllowlist([
      'Raw.GitHubusercontent.com',
      'cdn.example.org',
      'cdn.example.org',
    ]);
    expect(saved).toEqual(['cdn.example.org', 'raw.githubusercontent.com']);

    const loaded = await readDesktopRemoteAssetAllowlist();
    expect(loaded).toEqual(['cdn.example.org', 'raw.githubusercontent.com']);
  });
});

describe('remote asset fetch policy', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('follows redirects only when each hop stays on the allowlist', async () => {
    global.fetch = jest.fn()
      .mockResolvedValueOnce({
        status: 302,
        ok: false,
        statusText: 'Found',
        headers: { get: (name: string) => name.toLowerCase() === 'location' ? '/kadraman/beatbax/main/songs/nes/samples/ik_snare.dmc' : null },
      })
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        statusText: 'OK',
        headers: { get: () => null },
        arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
      }) as typeof global.fetch;

    const bytes = await fetchRemoteAssetBytes({
      url: 'https://raw.githubusercontent.com/kadraman/beatbax/main/songs/nes/samples/ik_snare.dmc',
    });

    expect(Array.from(bytes)).toEqual([1, 2, 3]);
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it('blocks redirects to hosts outside the allowlist', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      status: 302,
      ok: false,
      statusText: 'Found',
      headers: { get: (name: string) => name.toLowerCase() === 'location' ? 'https://example.com/sample.dmc' : null },
    }) as typeof global.fetch;

    await expect(fetchRemoteAssetBytes({
      url: 'https://raw.githubusercontent.com/kadraman/beatbax/main/songs/nes/samples/ik_snare.dmc',
    })).rejects.toThrow("Remote asset host 'example.com' is not in the Desktop allowlist.");
  });

  it('rejects oversized responses from content-length before reading the body', async () => {
    const arrayBufferSpy = jest.fn(async () => new Uint8Array([1, 2, 3]).buffer);
    global.fetch = jest.fn().mockResolvedValue({
      status: 200,
      ok: true,
      statusText: 'OK',
      headers: { get: (name: string) => name.toLowerCase() === 'content-length' ? '4097' : null },
      arrayBuffer: arrayBufferSpy,
    }) as typeof global.fetch;

    await expect(fetchRemoteAssetBytes({
      url: 'https://raw.githubusercontent.com/kadraman/beatbax/main/songs/nes/samples/ik_snare.dmc',
      maxBytes: 4096,
    })).rejects.toThrow('Remote asset exceeds max size (4096 bytes).');

    expect(arrayBufferSpy).not.toHaveBeenCalled();
  });

  it('serves BEATBAX_E2E_REMOTE_ASSET_DIR fixtures after allowlist checks without calling fetch', async () => {
    const fixtureDir = mkdtempSync(path.join(os.tmpdir(), 'beatbax-e2e-remote-'));
    const previous = process.env.BEATBAX_E2E_REMOTE_ASSET_DIR;
    writeFileSync(path.join(fixtureDir, 'kit.ins'), 'inst lead type=pulse1\n', 'utf8');
    process.env.BEATBAX_E2E_REMOTE_ASSET_DIR = fixtureDir;
    global.fetch = jest.fn() as typeof global.fetch;

    try {
      const bytes = await fetchRemoteAssetBytes({
        url: 'https://raw.githubusercontent.com/kadraman/beatbax-instruments/main/kit.ins',
      });
      expect(new TextDecoder().decode(bytes)).toBe('inst lead type=pulse1\n');
      expect(global.fetch).not.toHaveBeenCalled();

      await expect(
        fetchRemoteAssetBytes({ url: 'https://example.com/kit.ins' }),
      ).rejects.toThrow("Remote asset host 'example.com' is not in the Desktop allowlist.");
    } finally {
      if (previous === undefined) delete process.env.BEATBAX_E2E_REMOTE_ASSET_DIR;
      else process.env.BEATBAX_E2E_REMOTE_ASSET_DIR = previous;
      rmSync(fixtureDir, { recursive: true, force: true });
    }
  });
});
