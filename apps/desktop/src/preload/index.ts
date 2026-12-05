import { contextBridge, ipcRenderer } from 'electron';
import type {
  DesktopDocumentChangedPayload,
  DesktopFilePayload,
  DesktopOpenFileOptions,
  DesktopRemoteAssetRequest,
  DesktopSaveFileOptions,
  DesktopUserChipPluginInfo,
  DesktopWindowState,
  DevToolsState,
  DiagnosticsLogEntry,
  ElectronAPI,
  MenuAction,
} from '../shared/electron-api';
import { IPC_CHANNELS } from '../shared/ipc';
import { stripIpcErrorPrefix } from '../shared/ipc-error';

async function invokeUserChipPlugin<T>(channel: string, ...args: unknown[]): Promise<T> {
  try {
    return (await ipcRenderer.invoke(channel, ...args)) as T;
  } catch (error) {
    throw new Error(stripIpcErrorPrefix(error instanceof Error ? error.message : String(error)));
  }
}

const electronAPI: ElectronAPI = {
  openFile: (options?: DesktopOpenFileOptions) => ipcRenderer.invoke(IPC_CHANNELS.OPEN_FILE, options),
  openMidiFile: () => ipcRenderer.invoke(IPC_CHANNELS.OPEN_MIDI_FILE),
  openImportConfig: (defaultDir) => ipcRenderer.invoke(IPC_CHANNELS.OPEN_IMPORT_CONFIG, defaultDir),
  openBundledExample: (virtualPath: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.OPEN_BUNDLED_EXAMPLE, virtualPath),
  saveFile: (options: DesktopSaveFileOptions, data: Uint8Array) => ipcRenderer.invoke(IPC_CHANNELS.SAVE_FILE, options, data),
  fetchRemoteAsset: async (request: DesktopRemoteAssetRequest) => {
    try {
      return await ipcRenderer.invoke(IPC_CHANNELS.FETCH_REMOTE_ASSET, request);
    } catch (error) {
      throw new Error(stripIpcErrorPrefix(error instanceof Error ? error.message : String(error)));
    }
  },
  getRemoteAssetAllowlist: () => ipcRenderer.invoke(IPC_CHANNELS.GET_REMOTE_ASSET_ALLOWLIST),
  setRemoteAssetAllowlist: (hosts: string[]) => ipcRenderer.invoke(IPC_CHANNELS.SET_REMOTE_ASSET_ALLOWLIST, hosts),
  writeFileSync: (targetPath: string, data: Uint8Array) => {
    ipcRenderer.send(IPC_CHANNELS.WRITE_FILE_SYNC, targetPath, data);
  },
  readFileSync: (targetPath: string, encoding?: string) => {
    const result = ipcRenderer.sendSync(IPC_CHANNELS.READ_FILE_SYNC, targetPath, encoding) as
      | string
      | { __error: string };
    if (result && typeof result === 'object' && '__error' in result) {
      throw new Error(result.__error);
    }
    return result;
  },
  existsSync: (targetPath: string) => ipcRenderer.sendSync(IPC_CHANNELS.EXISTS_SYNC, targetPath) as boolean,
  getRecentFiles: () => ipcRenderer.invoke(IPC_CHANNELS.GET_RECENT_FILES),
  addRecentFile: async (targetPath: string) => {
    await ipcRenderer.invoke(IPC_CHANNELS.ADD_RECENT_FILE, targetPath);
  },
  clearRecentFiles: async () => {
    await ipcRenderer.invoke(IPC_CHANNELS.CLEAR_RECENT_FILES);
  },
  getAIAPIKey: () => ipcRenderer.invoke(IPC_CHANNELS.AI_GET_API_KEY),
  setAIAPIKey: async (apiKey: string) => {
    await ipcRenderer.invoke(IPC_CHANNELS.AI_SET_API_KEY, apiKey);
  },
  clearAIAPIKey: async () => {
    await ipcRenderer.invoke(IPC_CHANNELS.AI_CLEAR_API_KEY);
  },
  validateAIAPIKey: (endpoint: string, apiKey: string) => ipcRenderer.invoke(
    IPC_CHANNELS.AI_VALIDATE_API_KEY,
    endpoint,
    apiKey,
  ),
  listAIModels: (endpoint: string, apiKey: string) => ipcRenderer.invoke(
    IPC_CHANNELS.AI_LIST_MODELS,
    endpoint,
    apiKey,
  ),
  createAIChatCompletion: (request) => ipcRenderer.invoke(IPC_CHANNELS.AI_CHAT_COMPLETION, request),
  cancelAIChatCompletion: () => ipcRenderer.invoke(IPC_CHANNELS.AI_CANCEL_CHAT_COMPLETION),
  getVersion: () => ipcRenderer.sendSync(IPC_CHANNELS.GET_VERSION),
  getCwd: () => ipcRenderer.sendSync(IPC_CHANNELS.GET_CWD) as string,
  getPlatform: () => process.platform,
  openRecentFile: (filePath: string) => {
    ipcRenderer.send(IPC_CHANNELS.OPEN_RECENT_FILE, filePath);
  },
  openExternal: (url: string) => ipcRenderer.invoke(IPC_CHANNELS.OPEN_EXTERNAL, url),
  minimizeWindow: () => ipcRenderer.send(IPC_CHANNELS.WINDOW_MINIMIZE),
  toggleMaximizeWindow: () => ipcRenderer.send(IPC_CHANNELS.WINDOW_TOGGLE_MAXIMIZE),
  closeWindow: () => ipcRenderer.send(IPC_CHANNELS.WINDOW_CLOSE),
  toggleDevTools: () => ipcRenderer.send(IPC_CHANNELS.WINDOW_TOGGLE_DEVTOOLS),
  getDevToolsState: () => ipcRenderer.invoke(IPC_CHANNELS.GET_DEVTOOLS_STATE) as Promise<DevToolsState>,
  setDevToolsEnabled: (enabled: boolean) =>
    ipcRenderer.invoke(IPC_CHANNELS.SET_DEVTOOLS_ENABLED, enabled) as Promise<DevToolsState>,
  onDevToolsStateChanged: (callback: (state: DevToolsState) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, state: DevToolsState): void => callback(state);
    ipcRenderer.on(IPC_CHANNELS.DEVTOOLS_STATE_CHANGED, listener);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.DEVTOOLS_STATE_CHANGED, listener);
  },
  logDiagnostics: (entry: DiagnosticsLogEntry) => {
    ipcRenderer.send(IPC_CHANNELS.DIAGNOSTICS_LOG, entry);
  },
  openLogsFolder: async () => {
    await ipcRenderer.invoke(IPC_CHANNELS.OPEN_LOGS_FOLDER);
  },
  queryWindowState: () => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_QUERY_STATE) as Promise<DesktopWindowState>,
  onWindowStateChanged: (callback: (state: DesktopWindowState) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, state: DesktopWindowState) => callback(state);
    ipcRenderer.on(IPC_CHANNELS.WINDOW_STATE_CHANGED, listener);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.WINDOW_STATE_CHANGED, listener);
  },
  onMenuAction: (callback: (action: MenuAction) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, action: MenuAction) => callback(action);
    ipcRenderer.on(IPC_CHANNELS.MENU_ACTION, listener);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.MENU_ACTION, listener);
  },
  onFileOpened: (callback: (payload: DesktopFilePayload) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: DesktopFilePayload) => callback(payload);
    ipcRenderer.on(IPC_CHANNELS.FILE_OPENED, listener);
    ipcRenderer.send(IPC_CHANNELS.FILE_OPENED_REQUEST);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.FILE_OPENED, listener);
  },
  watchDocument: (filePath: string) => ipcRenderer.invoke(IPC_CHANNELS.WATCH_DOCUMENT, filePath),
  unwatchDocument: () => ipcRenderer.invoke(IPC_CHANNELS.UNWATCH_DOCUMENT),
  onDocumentChanged: (callback: (payload: DesktopDocumentChangedPayload) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: DesktopDocumentChangedPayload) =>
      callback(payload);
    ipcRenderer.on(IPC_CHANNELS.DOCUMENT_CHANGED, listener);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.DOCUMENT_CHANGED, listener);
  },
  refreshNativeMenu: () => {
    ipcRenderer.send(IPC_CHANNELS.MENU_REFRESH_REQUEST);
  },
  listUserChipPlugins: () =>
    invokeUserChipPlugin<DesktopUserChipPluginInfo[]>(IPC_CHANNELS.USER_CHIP_PLUGINS_LIST),
  installUserChipPluginFromArchive: () =>
    invokeUserChipPlugin<DesktopUserChipPluginInfo | null>(
      IPC_CHANNELS.USER_CHIP_PLUGINS_INSTALL_ARCHIVE
    ),
  setUserChipPluginEnabled: (packageName: string, enabled: boolean) =>
    invokeUserChipPlugin<DesktopUserChipPluginInfo>(
      IPC_CHANNELS.USER_CHIP_PLUGINS_SET_ENABLED,
      packageName,
      enabled
    ),
  removeUserChipPlugin: (packageName: string) =>
    invokeUserChipPlugin<void>(IPC_CHANNELS.USER_CHIP_PLUGINS_REMOVE, packageName),
};

if (process.contextIsolated) {
  contextBridge.exposeInMainWorld('electronAPI', electronAPI);
} else {
  window.electronAPI = electronAPI;
}
