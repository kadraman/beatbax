import { app, dialog, ipcMain, safeStorage, shell } from 'electron'
import { constants as fsConstants, existsSync as fsExistsSync, readFileSync as fsReadFileSync } from 'node:fs'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { companionConfigName } from '@beatbax/app-core/import/midi-import-filenames'
import { resolveHostEngineVersion as resolveHostEngineVersionFromRoots } from './resolve-host-engine-version'
import type { BrowserWindow, IpcMainInvokeEvent } from 'electron'
import { IPC_CHANNELS } from '../shared/ipc'
import type {
  DesktopDocumentChangedPayload,
  DesktopFilePayload,
  DesktopMidiImportPayload,
  DesktopOpenFileOptions,
  DesktopRemoteAssetRequest,
  DesktopSaveFileOptions,
  DesktopUserChipPluginInfo,
  AIChatCompletionRequest,
  AIChatCompletionResult,
  ReasoningEffortRequest,
} from '../shared/electron-api'
import {
  installUserChipPluginFromArchive,
} from './user-chip-plugin-install'
import {
  listManifestEntries,
  removeManifestEntry,
  setManifestEntryEnabled,
  chipPluginsRoot,
} from './user-chip-plugin-manifest'
import { buildUserChipPluginEntryUrl } from './user-chip-plugin-protocol'
import { parseAIChatCompletionResponse } from '../shared/ai-chat-completion'
import {
  CUSTOM_REASONING_EFFORT_PATTERN,
  chatTimeoutMs,
  createNegotiationCache,
  isReasoningEffortLevel,
  isReplyBudgetTooLarge,
  negotiateChatCompletion,
  type ChatAttemptResponse,
  type NegotiatedChatFailure,
  type NegotiatedChatSuccess,
} from '../shared/ai-request-negotiation'
import { resolveBundledSongFile, resolveExampleSongsOpenDir } from './path-utils'
import { createDocumentFileWatcher, type DocumentFileWatcher } from './file-watcher'
import {
  rememberLastFileDialogDirectory,
  resolveOpenDialogDefaultPath,
  resolveSaveDialogDefaultPath,
} from './last-file-dialog'
import type { DevToolsPolicy } from './devtools-policy'
import { createRendererLogGate, describeErrorSafely, getDiagnosticsLog, logDiagnostics } from './diagnostics-log'

const TEXT_FILE_FILTERS = [
  { name: 'BeatBax Songs', extensions: ['bax', 'uge', 'txt'] },
  { name: 'All Files', extensions: ['*'] }
]

const REMOTE_ASSET_DEFAULT_TIMEOUT_MS = 10000
const REMOTE_ASSET_DEFAULT_MAX_BYTES = 1024 * 1024
const REMOTE_ASSET_MAX_REDIRECTS = 5
const REMOTE_ASSET_DEFAULT_ALLOWLIST = new Set<string>(['raw.githubusercontent.com'])

interface DesktopRemoteAssetSettingsFile {
  version: 1
  remoteAssetAllowlist: string[]
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.max(min, Math.min(max, Math.floor(value)))
}

export function normalizeRemoteAssetHost(rawHost: string): string {
  const trimmed = String(rawHost || '')
    .trim()
    .toLowerCase()
  if (!trimmed) {
    throw new Error('Allowlist entries must not be empty.')
  }
  if (trimmed.includes('://') || /[/?#]/.test(trimmed)) {
    throw new Error(`Allowlist entry '${rawHost}' must be a hostname only.`)
  }

  let parsed: URL
  try {
    parsed = new URL(`https://${trimmed}`)
  } catch {
    throw new Error(`Allowlist entry '${rawHost}' is not a valid hostname.`)
  }

  if (parsed.hostname !== trimmed || parsed.username || parsed.password || parsed.port) {
    throw new Error(
      `Allowlist entry '${rawHost}' must be a bare hostname with no port or credentials.`
    )
  }
  if (trimmed.includes('*')) {
    throw new Error(`Allowlist entry '${rawHost}' must not use wildcards.`)
  }

  return trimmed
}

function normalizeRemoteAssetAllowlist(hosts: Iterable<string>): string[] {
  const normalized = new Set<string>()
  for (const host of hosts) {
    normalized.add(normalizeRemoteAssetHost(host))
  }
  return Array.from(normalized).sort()
}

function desktopRemoteAssetSettingsPath(): string {
  return path.join(app.getPath('userData'), 'desktop-remote-assets.json')
}

export async function readDesktopRemoteAssetAllowlist(): Promise<string[]> {
  try {
    const raw = await fs.readFile(desktopRemoteAssetSettingsPath(), 'utf8')
    const parsed = JSON.parse(raw) as Partial<DesktopRemoteAssetSettingsFile>
    if (parsed.version !== 1 || !Array.isArray(parsed.remoteAssetAllowlist)) return []
    return normalizeRemoteAssetAllowlist(
      parsed.remoteAssetAllowlist.filter((value): value is string => typeof value === 'string')
    )
  } catch {
    return []
  }
}

export async function writeDesktopRemoteAssetAllowlist(hosts: string[]): Promise<string[]> {
  const normalized = normalizeRemoteAssetAllowlist(hosts)
  const payload: DesktopRemoteAssetSettingsFile = {
    version: 1,
    remoteAssetAllowlist: normalized
  }
  await fs.mkdir(path.dirname(desktopRemoteAssetSettingsPath()), { recursive: true })
  await fs.writeFile(desktopRemoteAssetSettingsPath(), JSON.stringify(payload, null, 2), 'utf8')
  return normalized
}

async function getEffectiveRemoteAssetAllowlist(): Promise<Set<string>> {
  const effective = new Set<string>(REMOTE_ASSET_DEFAULT_ALLOWLIST)
  for (const host of await readDesktopRemoteAssetAllowlist()) {
    effective.add(host)
  }
  return effective
}

export async function isRemoteAssetHostAllowed(hostname: string): Promise<boolean> {
  return (await getEffectiveRemoteAssetAllowlist()).has(
    String(hostname || '')
      .trim()
      .toLowerCase()
  )
}

export async function assertRemoteAssetUrl(rawUrl: string): Promise<URL> {
  if (typeof rawUrl !== 'string' || rawUrl.trim().length === 0) {
    throw new Error('Remote asset URL must be a non-empty string.')
  }

  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    throw new Error('Remote asset URL is invalid.')
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Only https:// remote assets are allowed in Desktop.')
  }
  if (parsed.username || parsed.password) {
    throw new Error('Remote asset URL must not include credentials.')
  }
  if (parsed.port) {
    throw new Error('Remote asset URL must not include an explicit port.')
  }
  if (!(await isRemoteAssetHostAllowed(parsed.hostname))) {
    throw new Error(
      `Remote asset host '${parsed.hostname}' is not in the Desktop allowlist. ` +
      'Add it under Settings → Advanced → Remote host allowlist.',
    )
  }

  return parsed
}

async function resolveRemoteRedirectLocation(
  currentUrl: URL,
  location: string | null
): Promise<URL> {
  if (!location) {
    throw new Error('Remote asset redirect is missing a Location header.')
  }
  return assertRemoteAssetUrl(new URL(location, currentUrl).toString())
}

/**
 * E2E-only: when `BEATBAX_E2E_REMOTE_ASSET_DIR` is set, serve fixture files from that
 * directory by URL basename after the normal allowlist / HTTPS policy checks (spec 093).
 */
function readE2ERemoteAssetFixture(targetUrl: URL): Uint8Array | null {
  const dir = process.env.BEATBAX_E2E_REMOTE_ASSET_DIR?.trim()
  if (!dir) return null
  const name = path.basename(targetUrl.pathname)
  if (!name || name === '/' || name === '.') {
    throw new Error('E2E remote asset fixture: URL has no basename.')
  }
  const filePath = path.join(dir, name)
  if (!fsExistsSync(filePath)) {
    throw new Error(`E2E remote asset fixture missing: ${name}`)
  }
  return new Uint8Array(fsReadFileSync(filePath))
}

export async function fetchRemoteAssetBytes(
  request: DesktopRemoteAssetRequest
): Promise<Uint8Array> {
  let targetUrl = await assertRemoteAssetUrl(request?.url)
  const e2eFixture = readE2ERemoteAssetFixture(targetUrl)
  if (e2eFixture) {
    return e2eFixture
  }
  const timeoutMs = clampNumber(request?.timeoutMs, 1000, 30000, REMOTE_ASSET_DEFAULT_TIMEOUT_MS)
  const maxBytes = clampNumber(
    request?.maxBytes,
    1024,
    8 * 1024 * 1024,
    REMOTE_ASSET_DEFAULT_MAX_BYTES
  )

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)

  try {
    for (let redirectCount = 0; redirectCount <= REMOTE_ASSET_MAX_REDIRECTS; redirectCount++) {
      const response = await fetch(targetUrl.toString(), {
        signal: controller.signal,
        redirect: 'manual'
      })

      if (response.status >= 300 && response.status < 400) {
        if (redirectCount === REMOTE_ASSET_MAX_REDIRECTS) {
          throw new Error(`Remote asset redirect limit exceeded (${REMOTE_ASSET_MAX_REDIRECTS}).`)
        }
        targetUrl = await resolveRemoteRedirectLocation(targetUrl, response.headers.get('location'))
        continue
      }

      if (!response.ok) {
        throw new Error(`Remote asset fetch failed (${response.status} ${response.statusText}).`)
      }

      const contentLengthHeader = response.headers.get('content-length')
      if (contentLengthHeader) {
        const contentLength = Number(contentLengthHeader)
        if (Number.isFinite(contentLength) && contentLength > maxBytes) {
          throw new Error(`Remote asset exceeds max size (${maxBytes} bytes).`)
        }
      }

      const buffer = await response.arrayBuffer()
      const bytes = new Uint8Array(buffer)
      if (bytes.byteLength > maxBytes) {
        throw new Error(`Remote asset exceeds max size (${maxBytes} bytes).`)
      }
      return bytes
    }

    throw new Error('Remote asset fetch reached an unexpected redirect state.')
  } catch (error) {
    if ((error as { name?: string })?.name === 'AbortError') {
      throw new Error(`Remote asset fetch timed out after ${timeoutMs}ms.`)
    }
    throw error
  } finally {
    clearTimeout(timeout)
  }
}

function saveDialogFilters(options: DesktopSaveFileOptions) {
  const extension = options.extension?.replace(/^\./, '').trim()
  if (extension) {
    return [
      { name: `${extension.toUpperCase()} files`, extensions: [extension] },
      { name: 'All Files', extensions: ['*'] }
    ]
  }
  return TEXT_FILE_FILTERS
}

interface SecureAIKeyFile {
  version: 1
  encryptedApiKey: string
}

interface AIAPIKeyValidationResult {
  ok: boolean
  message: string
}

interface AIModelListResult {
  ok: boolean
  models: string[]
  message?: string
}

let e2eMemoryAIAPIKey = ''

function useE2EMemoryAIKeyStore(): boolean {
  return process.env.BEATBAX_E2E_AI_KEY_STORE === 'memory'
}

/** Normalize IPC file payloads (Uint8Array, Buffer, or serialized arrays) for fs.writeFile. */
function toFileBuffer(data: unknown): Buffer {
  if (Buffer.isBuffer(data)) return data
  if (data instanceof Uint8Array) return Buffer.from(data)
  if (data instanceof ArrayBuffer) return Buffer.from(data)
  if (Array.isArray(data)) return Buffer.from(data)
  if (data && typeof data === 'object') {
    const record = data as Record<string, unknown>
    if (record.type === 'Buffer' && Array.isArray(record.data)) {
      return Buffer.from(record.data as number[])
    }
    const bytes = Object.values(record).filter((v): v is number => typeof v === 'number')
    if (bytes.length > 0) return Buffer.from(bytes)
  }
  throw new Error('Invalid file payload type.')
}

const RECENT_FILES_LIMIT = 10

export interface DesktopIpcHandlersOptions {
  getWindow: () => BrowserWindow | null
  recentFilesPath: string
  onRecentFilesChanged?: () => void
  devToolsPolicy: DevToolsPolicy
}

/** Open the diagnostics logs folder in the OS file manager, creating it if needed. */
export async function openLogsFolder(): Promise<void> {
  const logsDir = app.getPath('logs')
  await fs.mkdir(logsDir, { recursive: true })
  const failure = await shell.openPath(logsDir)
  if (failure) logDiagnostics('warn', 'main', `Could not open logs folder: ${failure}`)
}

function rememberAIAPIKeyForRedaction(apiKey: string): void {
  getDiagnosticsLog()?.setSecret('ai-api-key', apiKey.trim())
}

function aiProviderHost(endpoint: string): string {
  try {
    return new URL(endpoint).host
  } catch {
    return 'unknown provider'
  }
}

let desktopIpcHandlersRegistered = false
let documentFileWatcher: DocumentFileWatcher | null = null

function noteDocumentSelfWrite(filePath: string): void {
  documentFileWatcher?.markSelfWrite(filePath)
}

function requireMainWindow(getWindow: () => BrowserWindow | null): BrowserWindow {
  const window = getWindow()
  if (!window || window.isDestroyed()) {
    throw new Error('No BeatBax window is open.')
  }
  return window
}

function assertAbsoluteFilePath(targetPath: string): string {
  if (!path.isAbsolute(targetPath)) {
    throw new Error('Expected an absolute file path.')
  }
  if (targetPath.split(/[/\\]/).some((segment) => segment === '..')) {
    throw new Error('Path traversal is not allowed.')
  }
  return path.resolve(targetPath)
}

function recentFileIdentity(filePath: string): string {
  const normalized = assertAbsoluteFilePath(filePath)
  return process.platform === 'win32' ? normalized.toLowerCase() : normalized
}

function normalizeExistingRecentFile(filePath: string): { path: string; identity: string } | null {
  try {
    const normalized = assertAbsoluteFilePath(filePath)
    return {
      path: normalized,
      identity: process.platform === 'win32' ? normalized.toLowerCase() : normalized
    }
  } catch {
    return null
  }
}

async function readFilePayload(filePath: string): Promise<DesktopFilePayload> {
  const safePath = assertAbsoluteFilePath(filePath)
  const data = new Uint8Array(await fs.readFile(safePath))
  return {
    path: safePath,
    name: path.basename(safePath),
    data
  }
}

async function readRecentFiles(recentFilesPath: string): Promise<string[]> {
  try {
    const raw = await fs.readFile(recentFilesPath, 'utf8')
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed)
      ? parsed.filter((value): value is string => typeof value === 'string')
      : []
  } catch {
    return []
  }
}

async function writeRecentFiles(recentFilesPath: string, recentFiles: string[]): Promise<void> {
  await fs.mkdir(path.dirname(recentFilesPath), { recursive: true })
  await fs.writeFile(recentFilesPath, JSON.stringify(recentFiles, null, 2), 'utf8')
}

export async function clearRecentFileEntries(recentFilesPath: string): Promise<void> {
  await writeRecentFiles(recentFilesPath, [])
  app.clearRecentDocuments?.()
}

export function mergeRecentFiles(existing: string[], filePath: string): string[] {
  const safePath = assertAbsoluteFilePath(filePath)
  const safeIdentity = recentFileIdentity(safePath)
  const merged = [safePath]
  const seen = new Set([safeIdentity])

  for (const entry of existing) {
    const normalized = normalizeExistingRecentFile(entry)
    if (!normalized || seen.has(normalized.identity)) continue
    seen.add(normalized.identity)
    merged.push(normalized.path)
  }

  return merged.slice(0, RECENT_FILES_LIMIT)
}

export function readFileSyncSafe(targetPath: string, encoding: BufferEncoding = 'utf-8'): string {
  return fsReadFileSync(assertAbsoluteFilePath(targetPath), encoding)
}

export function existsSyncSafe(targetPath: string): boolean {
  try {
    return fsExistsSync(assertAbsoluteFilePath(targetPath))
  } catch {
    return false
  }
}

function aiCredentialPath(): string {
  return path.join(app.getPath('userData'), 'secure-ai-credentials.json')
}

async function readSecureAIAPIKey(): Promise<string> {
  if (useE2EMemoryAIKeyStore()) return e2eMemoryAIAPIKey
  try {
    const raw = await fs.readFile(aiCredentialPath(), 'utf8')
    const parsed = JSON.parse(raw) as Partial<SecureAIKeyFile>
    if (parsed.version !== 1 || typeof parsed.encryptedApiKey !== 'string') return ''
    return safeStorage.decryptString(Buffer.from(parsed.encryptedApiKey, 'base64'))
  } catch {
    return ''
  }
}

async function clearSecureAIAPIKey(): Promise<void> {
  if (useE2EMemoryAIKeyStore()) {
    e2eMemoryAIAPIKey = ''
    return
  }
  await fs.rm(aiCredentialPath(), { force: true })
}

async function writeSecureAIAPIKey(apiKey: string): Promise<void> {
  if (useE2EMemoryAIKeyStore()) {
    e2eMemoryAIAPIKey = apiKey.trim()
    return
  }
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('Secure credential storage is not available on this system.')
  }

  const trimmed = apiKey.trim()
  if (!trimmed) {
    await clearSecureAIAPIKey()
    return
  }
  if (/[^\x20-\x7E]/.test(trimmed)) {
    throw new Error('API key contains invalid characters.')
  }

  const encrypted = safeStorage.encryptString(trimmed)
  const targetPath = aiCredentialPath()
  const payload: SecureAIKeyFile = {
    version: 1,
    encryptedApiKey: encrypted.toString('base64')
  }
  await fs.mkdir(path.dirname(targetPath), { recursive: true })
  await fs.writeFile(targetPath, JSON.stringify(payload, null, 2), {
    encoding: 'utf8',
    mode: 0o600
  })
}

function endpointModelsURL(endpoint: string): string {
  const url = new URL(endpoint.trim())
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('Endpoint must use http or https.')
  }
  url.pathname = `${url.pathname.replace(/\/+$/, '')}/models`
  url.search = ''
  url.hash = ''
  return url.toString()
}

function endpointChatCompletionsURL(endpoint: string): string {
  const url = new URL(endpoint.trim())
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('Endpoint must use http or https.')
  }
  url.pathname = `${url.pathname.replace(/\/+$/, '')}/chat/completions`
  url.search = ''
  url.hash = ''
  return url.toString()
}

async function validateAIAPIKey(
  endpoint: string,
  apiKey: string
): Promise<AIAPIKeyValidationResult> {
  const trimmedEndpoint = typeof endpoint === 'string' ? endpoint.trim() : ''
  const trimmedKey = typeof apiKey === 'string' ? apiKey.trim() : ''
  if (!trimmedEndpoint)
    return { ok: false, message: 'Enter an API endpoint before validating the key.' }
  if (!trimmedKey) return { ok: false, message: 'No API key set.' }

  let url: string
  try {
    url = endpointModelsURL(trimmedEndpoint)
  } catch (error) {
    return { ok: false, message: `Invalid endpoint: ${(error as Error).message}` }
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8_000)
  try {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${trimmedKey}` },
      signal: controller.signal
    })
    if (response.ok) return { ok: true, message: 'API key validated.' }
    if (response.status === 401 || response.status === 403) {
      return { ok: false, message: 'API key was rejected by the provider.' }
    }
    const body = await response.text().catch(() => '')
    const suffix = body.trim() ? ` ${body.trim().slice(0, 240)}` : ''
    return {
      ok: false,
      message: `Could not validate key: provider returned HTTP ${response.status}.${suffix}`
    }
  } catch (error) {
    if ((error as Error).name === 'AbortError') {
      return { ok: false, message: 'Could not validate key: provider did not respond.' }
    }
    return {
      ok: false,
      message: `Could not validate key: ${(error as Error).message || 'request failed'}.`
    }
  } finally {
    clearTimeout(timeout)
  }
}

async function listAIModels(endpoint: string, apiKey: string): Promise<AIModelListResult> {
  const trimmedEndpoint = typeof endpoint === 'string' ? endpoint.trim() : ''
  const trimmedKey = typeof apiKey === 'string' ? apiKey.trim() : ''
  if (!trimmedEndpoint)
    return { ok: false, models: [], message: 'Enter an API endpoint before loading models.' }

  let url: string
  try {
    url = endpointModelsURL(trimmedEndpoint)
  } catch (error) {
    return { ok: false, models: [], message: `Invalid endpoint: ${(error as Error).message}` }
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8_000)
  try {
    const headers: Record<string, string> = {}
    if (trimmedKey) headers.Authorization = `Bearer ${trimmedKey}`
    const response = await fetch(url, { headers, signal: controller.signal })
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        return { ok: false, models: [], message: 'The provider rejected the API key.' }
      }
      return {
        ok: false,
        models: [],
        message: `Could not load models: provider returned HTTP ${response.status}.`
      }
    }
    const data = (await response.json().catch(() => null)) as {
      data?: Array<{ id?: unknown }>
    } | null
    const models = Array.isArray(data?.data)
      ? data.data
          .map((entry) => (typeof entry?.id === 'string' ? entry.id : ''))
          .filter((id): id is string => id.length > 0)
      : []
    return { ok: true, models }
  } catch (error) {
    if ((error as Error).name === 'AbortError') {
      return { ok: false, models: [], message: 'Could not load models: provider did not respond.' }
    }
    return {
      ok: false,
      models: [],
      message: `Could not load models: ${(error as Error).message || 'request failed'}.`
    }
  } finally {
    clearTimeout(timeout)
  }
}

function sanitizeAIChatRequest(request: unknown): AIChatCompletionRequest {
  const value = request as Partial<AIChatCompletionRequest> | null
  if (!value || typeof value !== 'object') throw new Error('Invalid AI request.')
  if (typeof value.endpoint !== 'string' || !value.endpoint.trim())
    throw new Error('No AI endpoint configured.')
  if (typeof value.model !== 'string' || !value.model.trim())
    throw new Error('No AI model configured.')
  if (!Array.isArray(value.messages)) throw new Error('Invalid AI messages.')
  const messages = value.messages.map((message) => {
    if (!message || typeof message !== 'object') throw new Error('Invalid AI message.')
    if (message.role !== 'system' && message.role !== 'user' && message.role !== 'assistant') {
      throw new Error('Invalid AI message role.')
    }
    if (typeof message.content !== 'string') throw new Error('Invalid AI message content.')
    return { role: message.role, content: message.content }
  })
  const sanitized: AIChatCompletionRequest = {
    endpoint: value.endpoint.trim(),
    apiKey: typeof value.apiKey === 'string' ? value.apiKey.trim() : '',
    model: value.model.trim(),
    messages,
    temperature: typeof value.temperature === 'number' ? value.temperature : 0.7,
    maxTokens: positiveTokenCount(value.maxTokens) ?? 1024
  }
  const reasoningEffort = sanitizeReasoningEffortRequest(value.reasoningEffort)
  if (reasoningEffort) sanitized.reasoningEffort = reasoningEffort
  if (value.mode === 'ask' || value.mode === 'edit') sanitized.mode = value.mode
  return sanitized
}

function positiveTokenCount(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : undefined
}

function sanitizeReasoningEffortRequest(value: unknown): ReasoningEffortRequest | undefined {
  if (!value || typeof value !== 'object') return undefined
  const record = value as { level?: unknown; value?: unknown }
  if (!isReasoningEffortLevel(record.level)) return undefined
  if (record.level !== 'custom') return { level: record.level }
  return typeof record.value === 'string' && CUSTOM_REASONING_EFFORT_PATTERN.test(record.value)
    ? { level: 'custom', value: record.value }
    : undefined
}

function formatProviderError(status: number, body: string): string {
  let providerMessage = body.trim()
  let providerCode = ''
  try {
    const parsed = JSON.parse(body) as {
      error?: { message?: unknown; code?: unknown; type?: unknown }
    }
    if (typeof parsed.error?.message === 'string') providerMessage = parsed.error.message
    if (typeof parsed.error?.code === 'string') providerCode = parsed.error.code
    else if (typeof parsed.error?.type === 'string') providerCode = parsed.error.type
  } catch {
    /* provider body was not JSON */
  }

  if (status === 401 || status === 403) {
    return 'The AI provider rejected the API key. Check the key in AI Settings.'
  }
  if (status === 429) {
    if (providerCode === 'insufficient_quota') {
      return 'OpenAI quota exceeded. Check your plan and billing details, or choose a different provider/key in AI Settings.'
    }
    return 'The AI provider rate limit was reached. Try again later or use a different provider/key.'
  }
  const suffix = providerMessage ? ` ${providerMessage.slice(0, 240)}` : ''
  const hint = isReplyBudgetTooLarge(status, providerMessage)
    ? ' Lower the Edit or Ask reply budget in Settings → AI → Advanced.'
    : ''
  return `The AI provider returned HTTP ${status}.${suffix}${hint}`
}

function isLocalAiEndpoint(endpoint: string): boolean {
  const trimmed = endpoint.trim()
  if (!trimmed) return false
  try {
    const host = new URL(trimmed).hostname.toLowerCase().replace(/^\[|\]$/g, '')
    return host === 'localhost' || host === '127.0.0.1' || host === '::1'
  } catch {
    return false
  }
}

function sentReplyBudget(body: Record<string, unknown>): number {
  const tokens = body.max_completion_tokens ?? body.max_tokens
  return typeof tokens === 'number' ? tokens : 1024
}

/** AbortController for the in-flight AI chat request (if any). */
let activeAIChatAbort: AbortController | null = null
let aiChatUserCancelled = false
const aiNegotiationCache = createNegotiationCache()

function cancelAIChatCompletion(): void {
  if (!activeAIChatAbort) return
  aiChatUserCancelled = true
  activeAIChatAbort.abort()
}

async function createAIChatCompletion(request: unknown): Promise<AIChatCompletionResult> {
  // A new request supersedes any still-running one.
  if (activeAIChatAbort) {
    aiChatUserCancelled = true
    activeAIChatAbort.abort()
  }
  aiChatUserCancelled = false

  const payload = sanitizeAIChatRequest(request)
  getDiagnosticsLog()?.setSecret('ai-request-key', payload.apiKey)
  const url = endpointChatCompletionsURL(payload.endpoint)
  const failureContext = `${aiProviderHost(payload.endpoint)}, model ${payload.model}`
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (payload.apiKey) headers.Authorization = `Bearer ${payload.apiKey}`

  const local = isLocalAiEndpoint(payload.endpoint)
  const state = aiNegotiationCache.stateFor(payload.endpoint, payload.model)

  const send = async (body: Record<string, unknown>): Promise<ChatAttemptResponse> => {
    const controller = new AbortController()
    activeAIChatAbort = controller
    const timeoutMs = chatTimeoutMs({ local, mode: payload.mode, maxTokens: sentReplyBudget(body) })
    const timeout = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: controller.signal
      })
      if (response.ok) return { ok: true, status: response.status, data: await response.json() }
      return { ok: false, status: response.status, text: await response.text().catch(() => '') }
    } catch (error) {
      if ((error as Error).name === 'AbortError') {
        if (aiChatUserCancelled) throw new Error('AI request cancelled.')
        logDiagnostics('warn', 'copilot', `AI request timed out (${failureContext})`)
        throw new Error('AI request timed out.')
      }
      logDiagnostics('warn', 'copilot', `AI request failed (${failureContext}): ${describeErrorSafely(error)}`)
      throw error
    } finally {
      clearTimeout(timeout)
      if (activeAIChatAbort === controller) activeAIChatAbort = null
    }
  }

  const outcome = await negotiateChatCompletion(payload, state, send)
  if (outcome.ok === false) {
    const failure = outcome as NegotiatedChatFailure
    logDiagnostics('warn', 'copilot', `AI request failed: HTTP ${failure.status} (${failureContext})`)
    throw new Error(formatProviderError(failure.status, failure.text))
  }
  const success = outcome as NegotiatedChatSuccess
  return {
    ...parseAIChatCompletionResponse(success.data),
    effectiveReasoningEffort: success.effectiveReasoningEffort,
    tokenParam: success.tokenParam
  }
}

export async function addRecentFileEntry(
  recentFilesPath: string,
  filePath: string
): Promise<string[]> {
  const safePath = assertAbsoluteFilePath(filePath)
  const recentFiles = mergeRecentFiles(await readRecentFiles(recentFilesPath), safePath)
  await writeRecentFiles(recentFilesPath, recentFiles)
  app.addRecentDocument(safePath)
  await rememberLastFileDialogDirectory(safePath)
  return recentFiles
}

async function chooseOpenFile(
  browserWindow: BrowserWindow,
  options?: DesktopOpenFileOptions
): Promise<DesktopFilePayload | null> {
  const result = await dialog.showOpenDialog(browserWindow, {
    title: options?.title ?? 'Open BeatBax Song',
    // First launch: bundled songs (macOS packaged uses ~/Documents/BeatBax/Examples
    // because NSOpenPanel cannot see inside the .app). Later launches: last Open/Save folder.
    defaultPath: await resolveOpenDialogDefaultPath(
      options?.defaultPath,
      resolveExampleSongsOpenDir(__dirname, app.isPackaged, {
        documentsPath: app.getPath('documents'),
      })
    ),
    properties: ['openFile'],
    filters: options?.filters?.length ? options.filters : TEXT_FILE_FILTERS
  })

  const selectedPath = result.canceled ? null : result.filePaths[0]
  if (!selectedPath) return null
  if (options?.pathOnly) {
    return {
      path: assertAbsoluteFilePath(selectedPath),
      name: path.basename(selectedPath),
      data: new Uint8Array()
    }
  }
  await rememberLastFileDialogDirectory(selectedPath)
  return readFilePayload(selectedPath)
}

const COMPANION_CONFIG_LIMIT = 1024 * 1024

async function chooseMidiFile(browserWindow: BrowserWindow): Promise<DesktopMidiImportPayload | null> {
  const midi = await chooseOpenFile(browserWindow, {
    title: 'Import MIDI',
    filters: [
      { name: 'MIDI Files', extensions: ['mid', 'midi'] },
      { name: 'All Files', extensions: ['*'] },
    ],
  })
  if (!midi) return null

  const companionPath = path.join(path.dirname(midi.path), companionConfigName(midi.name))
  try {
    // Only auto-read a small, regular sibling file. Links can still be browsed explicitly.
    const stat = await fs.lstat(companionPath)
    if (stat.isFile() && stat.size < COMPANION_CONFIG_LIMIT) {
      const handle = await fs.open(companionPath, fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW ?? 0) | (fsConstants.O_NONBLOCK ?? 0))
      try {
        const opened = await handle.stat()
        if (opened.isFile() && opened.dev === stat.dev && opened.ino === stat.ino && opened.size < COMPANION_CONFIG_LIMIT) {
          // A concurrent writer must not turn a bounded auto-read into an unbounded one.
          const bytes = new Uint8Array(COMPANION_CONFIG_LIMIT)
          let length = 0
          while (length < bytes.length) {
            const { bytesRead } = await handle.read(bytes, length, bytes.length - length, length)
            if (bytesRead === 0) {
              return { midi, companionConfig: { path: companionPath, name: path.basename(companionPath), data: bytes.slice(0, length) } }
            }
            length += bytesRead
          }
        }
      } finally {
        await handle.close()
      }
    }
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code !== 'ENOENT' && code !== 'ELOOP') throw error
  }
  return { midi }
}

async function chooseImportConfigFile(browserWindow: BrowserWindow, defaultDir: string): Promise<DesktopFilePayload | null> {
  // The renderer's directory is only a picker hint; the native selection authorizes the read.
  const result = await dialog.showOpenDialog(browserWindow, {
    title: 'Open MIDI Import Config',
    defaultPath: typeof defaultDir === 'string' && path.isAbsolute(defaultDir) ? defaultDir : undefined,
    properties: ['openFile'],
    filters: [{ name: 'JSON Files', extensions: ['json'] }],
  })
  const selectedPath = result.canceled ? null : result.filePaths[0]
  return selectedPath ? readFilePayload(selectedPath) : null
}

/** Load a bundled example by virtual path (`/songs/gameboy/foo.bax`). */
async function openBundledExample(virtualPath: string): Promise<DesktopFilePayload | null> {
  const absolutePath = resolveBundledSongFile(__dirname, app.isPackaged, virtualPath)
  if (!absolutePath) return null
  return readFilePayload(absolutePath)
}

async function persistFile(
  browserWindow: BrowserWindow,
  options: DesktopSaveFileOptions,
  data: Uint8Array
): Promise<string | null> {
  let destination = options.defaultPath?.trim() || ''

  if (options.showDialog !== false || !destination) {
    const result = await dialog.showSaveDialog(browserWindow, {
      title: options.title ?? 'Save BeatBax Song',
      defaultPath: await resolveSaveDialogDefaultPath(destination || undefined),
      filters: saveDialogFilters(options)
    })

    if (result.canceled || !result.filePath) {
      return null
    }

    destination = result.filePath
  }

  const safePath = assertAbsoluteFilePath(destination)
  const payload = toFileBuffer(data)
  await fs.mkdir(path.dirname(safePath), { recursive: true })
  noteDocumentSelfWrite(safePath)
  await fs.writeFile(safePath, payload)
  noteDocumentSelfWrite(safePath)
  await rememberLastFileDialogDirectory(safePath)
  return safePath
}

export async function openRecentFile(
  _window: BrowserWindow,
  filePath: string
): Promise<DesktopFilePayload> {
  return readFilePayload(filePath)
}

export function registerDesktopIpcHandlers(options: DesktopIpcHandlersOptions): void {
  if (desktopIpcHandlersRegistered) return
  desktopIpcHandlersRegistered = true

  const { getWindow, recentFilesPath, onRecentFilesChanged, devToolsPolicy } = options
  const rendererLogGate = createRendererLogGate()

  void readSecureAIAPIKey().then(rememberAIAPIKeyForRedaction)

  documentFileWatcher = createDocumentFileWatcher({
    onChange: (payload: DesktopDocumentChangedPayload) => {
      const window = getWindow()
      if (!window || window.isDestroyed()) return
      window.webContents.send(IPC_CHANNELS.DOCUMENT_CHANGED, payload)
    }
  })

  let watchOpChain: Promise<void> = Promise.resolve()
  const enqueueWatchOp = (op: () => void): Promise<void> => {
    const next = watchOpChain.then(() => {
      op()
    })
    watchOpChain = next.catch((error) => {
      console.error('desktop document watch op failed', error)
      logDiagnostics('error', 'main', 'Document watch operation failed', error)
    })
    return next
  }

  ipcMain.handle(
    IPC_CHANNELS.OPEN_FILE,
    async (_event: IpcMainInvokeEvent, request?: DesktopOpenFileOptions) => {
      const payload = await chooseOpenFile(requireMainWindow(getWindow), request)
      if (payload?.path && !request?.pathOnly) {
        await addRecentFileEntry(recentFilesPath, payload.path)
        onRecentFilesChanged?.()
      }
      return payload
    }
  )

  ipcMain.handle(IPC_CHANNELS.OPEN_MIDI_FILE, () => chooseMidiFile(requireMainWindow(getWindow)))
  ipcMain.handle(IPC_CHANNELS.OPEN_IMPORT_CONFIG, (_event, defaultDir: string) =>
    chooseImportConfigFile(requireMainWindow(getWindow), defaultDir)
  )

  ipcMain.handle(
    IPC_CHANNELS.OPEN_BUNDLED_EXAMPLE,
    async (_event: IpcMainInvokeEvent, virtualPath: string) => {
      return openBundledExample(typeof virtualPath === 'string' ? virtualPath : '')
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.SAVE_FILE,
    async (_event, request: DesktopSaveFileOptions, data: Uint8Array) => {
      const savedPath = await persistFile(requireMainWindow(getWindow), request, data)
      if (savedPath) {
        await addRecentFileEntry(recentFilesPath, savedPath)
        onRecentFilesChanged?.()
      }
      return savedPath
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.FETCH_REMOTE_ASSET,
    async (_event, request: DesktopRemoteAssetRequest) => {
      return fetchRemoteAssetBytes(request)
    }
  )

  ipcMain.handle(IPC_CHANNELS.GET_REMOTE_ASSET_ALLOWLIST, async () => {
    return readDesktopRemoteAssetAllowlist()
  })

  ipcMain.handle(IPC_CHANNELS.SET_REMOTE_ASSET_ALLOWLIST, async (_event, hosts: string[]) => {
    return writeDesktopRemoteAssetAllowlist(Array.isArray(hosts) ? hosts : [])
  })

  ipcMain.on(IPC_CHANNELS.WRITE_FILE_SYNC, (_event, targetPath: string, data: unknown) => {
    let safePath: string
    let payload: Buffer
    try {
      safePath = assertAbsoluteFilePath(targetPath)
      payload = toFileBuffer(data)
    } catch (error) {
      console.error('desktop writeFileSync rejected payload', error)
      logDiagnostics('warn', 'main', 'File write rejected', error)
      return
    }
    fs.mkdir(path.dirname(safePath), { recursive: true })
      .then(() => {
        noteDocumentSelfWrite(safePath)
        return fs.writeFile(safePath, payload)
      })
      .then(() => {
        noteDocumentSelfWrite(safePath)
      })
      .catch((error) => {
        console.error('desktop writeFileSync failed', error)
        logDiagnostics('error', 'main', 'File write failed', error)
      })
  })

  ipcMain.handle(IPC_CHANNELS.GET_RECENT_FILES, async () => readRecentFiles(recentFilesPath))

  ipcMain.handle(IPC_CHANNELS.ADD_RECENT_FILE, async (_event, targetPath: string) => {
    await addRecentFileEntry(recentFilesPath, targetPath)
    onRecentFilesChanged?.()
  })

  ipcMain.handle(IPC_CHANNELS.CLEAR_RECENT_FILES, async () => {
    await clearRecentFileEntries(recentFilesPath)
    onRecentFilesChanged?.()
  })

  ipcMain.handle(IPC_CHANNELS.AI_GET_API_KEY, async () => readSecureAIAPIKey())

  ipcMain.handle(IPC_CHANNELS.AI_SET_API_KEY, async (_event, apiKey: string) => {
    const value = typeof apiKey === 'string' ? apiKey : ''
    await writeSecureAIAPIKey(value)
    rememberAIAPIKeyForRedaction(value)
  })

  ipcMain.handle(IPC_CHANNELS.AI_CLEAR_API_KEY, async () => {
    await clearSecureAIAPIKey()
    rememberAIAPIKeyForRedaction('')
  })

  ipcMain.handle(
    IPC_CHANNELS.AI_VALIDATE_API_KEY,
    async (_event, endpoint: string, apiKey: string) => validateAIAPIKey(endpoint, apiKey)
  )

  ipcMain.handle(IPC_CHANNELS.AI_LIST_MODELS, async (_event, endpoint: string, apiKey: string) =>
    listAIModels(endpoint, apiKey)
  )

  ipcMain.handle(IPC_CHANNELS.AI_CHAT_COMPLETION, async (_event, request: unknown) =>
    createAIChatCompletion(request)
  )

  ipcMain.handle(IPC_CHANNELS.AI_CANCEL_CHAT_COMPLETION, async () => {
    cancelAIChatCompletion()
  })

  ipcMain.on(IPC_CHANNELS.GET_VERSION, (event) => {
    event.returnValue = app.getVersion()
  })

  ipcMain.on(IPC_CHANNELS.GET_CWD, (event) => {
    event.returnValue = process.cwd()
  })

  ipcMain.on(IPC_CHANNELS.READ_FILE_SYNC, (event, targetPath: string, encoding?: string) => {
    try {
      event.returnValue = readFileSyncSafe(targetPath, (encoding as BufferEncoding) || 'utf-8')
    } catch (error) {
      event.returnValue = { __error: error instanceof Error ? error.message : String(error) }
    }
  })

  ipcMain.on(IPC_CHANNELS.EXISTS_SYNC, (event, targetPath: string) => {
    event.returnValue = existsSyncSafe(targetPath)
  })

  ipcMain.on(IPC_CHANNELS.OPEN_RECENT_FILE, (_event, filePath: string) => {
    const window = getWindow()
    if (!window || window.isDestroyed()) return

    openRecentFile(window, filePath)
      .then(async (payload) => {
        await addRecentFileEntry(recentFilesPath, payload.path)
        onRecentFilesChanged?.()
        window.webContents.send(IPC_CHANNELS.FILE_OPENED, payload)
      })
      .catch((error) => {
        console.error('Failed to open recent file', error)
        logDiagnostics('error', 'main', 'Failed to open recent file', error)
      })
  })

  ipcMain.handle(IPC_CHANNELS.OPEN_EXTERNAL, async (_event, url: string) => {
    if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
      await shell.openExternal(url)
    }
  })

  ipcMain.on(IPC_CHANNELS.WINDOW_MINIMIZE, () => {
    getWindow()?.minimize()
  })

  ipcMain.on(IPC_CHANNELS.WINDOW_TOGGLE_MAXIMIZE, () => {
    const window = getWindow()
    if (!window || window.isDestroyed()) return
    if (window.isMaximized()) window.unmaximize()
    else window.maximize()
  })

  ipcMain.on(IPC_CHANNELS.WINDOW_CLOSE, () => {
    getWindow()?.close()
  })

  ipcMain.on(IPC_CHANNELS.WINDOW_TOGGLE_DEVTOOLS, () => {
    devToolsPolicy.toggle(getWindow())
  })

  ipcMain.handle(IPC_CHANNELS.GET_DEVTOOLS_STATE, () => devToolsPolicy.getState())

  ipcMain.handle(IPC_CHANNELS.SET_DEVTOOLS_ENABLED, async (_event, enabled: unknown) => {
    if (typeof enabled !== 'boolean') throw new Error('Developer tools setting must be true or false.')
    return devToolsPolicy.setEnabled(enabled)
  })

  ipcMain.on(IPC_CHANNELS.DIAGNOSTICS_LOG, (event, entry: unknown) => {
    const key = event.sender.id
    const dropped = rendererLogGate.takeDropped(key)
    if (dropped > 0) logDiagnostics('warn', 'renderer', `${dropped} renderer log entries dropped`)
    const accepted = rendererLogGate.accept(key, entry)
    if (!accepted) return
    getDiagnosticsLog()?.append(accepted.level, accepted.source, accepted.message, accepted.stack)
  })

  ipcMain.handle(IPC_CHANNELS.OPEN_LOGS_FOLDER, () => openLogsFolder())

  ipcMain.handle(IPC_CHANNELS.WINDOW_QUERY_STATE, () => {
    const window = getWindow()
    return {
      maximized: window ? !window.isDestroyed() && window.isMaximized() : false
    }
  })

  ipcMain.handle(IPC_CHANNELS.WATCH_DOCUMENT, async (_event, filePath: string) => {
    const watcher = documentFileWatcher
    if (!watcher) return
    await enqueueWatchOp(() => {
      try {
        watcher.watch(assertAbsoluteFilePath(typeof filePath === 'string' ? filePath : ''))
      } catch (error) {
        console.error('desktop watchDocument failed', error)
        logDiagnostics('warn', 'main', 'Document watch failed', error)
      }
    })
  })

  ipcMain.handle(IPC_CHANNELS.UNWATCH_DOCUMENT, async () => {
    await enqueueWatchOp(() => {
      documentFileWatcher?.unwatch()
    })
  })

  ipcMain.handle(IPC_CHANNELS.USER_CHIP_PLUGINS_LIST, async (): Promise<DesktopUserChipPluginInfo[]> => {
    return listUserChipPluginsForRenderer()
  })

  ipcMain.handle(
    IPC_CHANNELS.USER_CHIP_PLUGINS_INSTALL_ARCHIVE,
    async (): Promise<DesktopUserChipPluginInfo | null> => {
      const browserWindow = requireMainWindow(getWindow)
      const result = await dialog.showOpenDialog(browserWindow, {
        title: 'Install chip plugin package',
        properties: ['openFile'],
        filters: [
          { name: 'Chip plugin packages', extensions: ['zip', 'tgz', 'gz'] },
          { name: 'All files', extensions: ['*'] },
        ],
      })
      if (result.canceled || !result.filePaths[0]) {
        return null
      }
      const installed = await installUserChipPluginFromArchive(
        app.getPath('userData'),
        result.filePaths[0],
        resolveHostEngineVersion()
      )
      return toUserChipPluginInfo(installed.entry)
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.USER_CHIP_PLUGINS_SET_ENABLED,
    async (
      _event: IpcMainInvokeEvent,
      packageName?: string,
      enabled?: boolean
    ): Promise<DesktopUserChipPluginInfo> => {
      if (typeof packageName !== 'string' || !packageName.trim()) {
        throw new Error('Missing package name.')
      }
      const entry = await setManifestEntryEnabled(
        app.getPath('userData'),
        packageName.trim(),
        Boolean(enabled)
      )
      return toUserChipPluginInfo(entry)
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.USER_CHIP_PLUGINS_REMOVE,
    async (_event: IpcMainInvokeEvent, packageName?: string): Promise<void> => {
      if (typeof packageName !== 'string' || !packageName.trim()) {
        throw new Error('Missing package name.')
      }
      await removeManifestEntry(app.getPath('userData'), packageName.trim())
    }
  )
}

function resolveHostEngineVersion(): string {
  // Prefer filesystem walks over require.resolve: engine exports map
  // `@beatbax/engine/package.json` to a non-existent dist file.
  return resolveHostEngineVersionFromRoots([
    process.cwd(),
    path.join(process.cwd(), 'apps', 'desktop'),
    app.getAppPath(),
    __dirname,
    path.join(__dirname, '..'),
    path.join(__dirname, '../..'),
    path.join(__dirname, '../../..'),
  ])
}

function toUserChipPluginInfo(entry: {
  packageName: string
  version: string
  chipName: string
  aliases: string[]
  enabled: boolean
  installId: string
  entryRelativePath: string
}): DesktopUserChipPluginInfo {
  const entryPath = path.join(
    chipPluginsRoot(app.getPath('userData')),
    entry.installId,
    entry.entryRelativePath
  )
  return {
    packageName: entry.packageName,
    version: entry.version,
    chipName: entry.chipName,
    aliases: entry.aliases ?? [],
    enabled: entry.enabled,
    installId: entry.installId,
    entryRelativePath: entry.entryRelativePath,
    entryUrl: buildUserChipPluginEntryUrl(entry.installId, entry.entryRelativePath),
    missingOnDisk: !fsExistsSync(entryPath),
  }
}

async function listUserChipPluginsForRenderer(): Promise<DesktopUserChipPluginInfo[]> {
  const entries = await listManifestEntries(app.getPath('userData'))
  return entries.map((entry) => toUserChipPluginInfo(entry))
}

export function attachWindowStateEvents(window: BrowserWindow): () => void {
  const emitState = (): void => {
    window.webContents.send(IPC_CHANNELS.WINDOW_STATE_CHANGED, {
      maximized: window.isMaximized()
    })
  }

  window.on('maximize', emitState)
  window.on('unmaximize', emitState)
  return () => {
    window.removeListener('maximize', emitState)
    window.removeListener('unmaximize', emitState)
  }
}

export { assertAbsoluteFilePath, chooseOpenFile, chooseMidiFile, chooseImportConfigFile, openBundledExample, persistFile, readRecentFiles, toFileBuffer }
