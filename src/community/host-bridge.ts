// Site host bridge connecting Keep Gary Alive to a future Cloudflare Pages portal.
// Supports same-origin `window.__KGA_HOST__`, iframe `postMessage`, or build-time
// `VITE_COMMUNITY_API_URL`, with automatic standalone fallback for local / GitHub Pages.

import { sanitizeCourseText, sanitizeHandle } from './types';

export interface HostUser {
  id: string;
  handle: string;
  token?: string;
}

export interface KgaHostConfig {
  apiBaseUrl?: string;
  shareOrigin?: string;
  user?: HostUser;
}

export interface CommunityIdentity {
  id: string;
  handle: string;
  token?: string;
  deviceId: string;
  /** True when the account handle is supplied by the parent game site. */
  isHostedAccount: boolean;
}

const IDENTITY_STORAGE_KEY = 'kga:community:identity:v1';

interface StoredIdentity {
  deviceId: string;
  handle: string;
}

declare global {
  interface Window {
    __KGA_HOST__?: KgaHostConfig;
  }
}

type HostListener = () => void;
const listeners = new Set<HostListener>();
let messageBridgeInstalled = false;
let messageBridgeListener: ((event: MessageEvent) => void) | null = null;
let dynamicHostConfig: KgaHostConfig | null = null;
let memoryIdentity: StoredIdentity | null = null;

function readStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function generateDeviceId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `dev-${crypto.randomUUID()}`;
    }
  } catch {
    // Fall back to timestamp + pseudo-random string.
  }
  const ts = Date.now().toString(36);
  const rand = Math.floor(Math.random() * 0xffffffff).toString(36).padStart(7, '0');
  return `dev-${ts}-${rand}`;
}

function generateCallsign(): string {
  const num = 100 + Math.floor(Math.random() * 899);
  return `JR-GOD #${num}`;
}

function readStoredIdentity(): StoredIdentity {
  const store = readStorage();
  if (store) {
    try {
      const raw = store.getItem(IDENTITY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StoredIdentity>;
        if (typeof parsed.deviceId === 'string' && parsed.deviceId.length >= 6) {
          const handle = typeof parsed.handle === 'string' ? sanitizeHandle(parsed.handle) : '';
          const resolved: StoredIdentity = { deviceId: parsed.deviceId, handle: handle || generateCallsign() };
          memoryIdentity = resolved;
          return resolved;
        }
      }
    } catch {
      // Regenerate identity cleanly if corrupted.
    }
  }
  if (memoryIdentity) return memoryIdentity;
  const created: StoredIdentity = { deviceId: generateDeviceId(), handle: generateCallsign() };
  memoryIdentity = created;
  writeStoredIdentity(created);
  return created;
}

function writeStoredIdentity(id: StoredIdentity): void {
  memoryIdentity = id;
  const store = readStorage();
  if (!store) return;
  try {
    store.setItem(IDENTITY_STORAGE_KEY, JSON.stringify(id));
  } catch {
    // Ignore storage quota/privacy mode failures.
  }
}

function readHostConfig(): KgaHostConfig {
  const globalCfg =
    typeof window !== 'undefined' && window.__KGA_HOST__ && typeof window.__KGA_HOST__ === 'object'
      ? window.__KGA_HOST__
      : null;
  return {
    ...(globalCfg ?? {}),
    ...(dynamicHostConfig ?? {}),
    user: dynamicHostConfig?.user ?? globalCfg?.user,
  };
}

function envApiBaseUrl(): string {
  try {
    const val = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_COMMUNITY_API_URL;
    return typeof val === 'string' ? val.trim() : '';
  } catch {
    return '';
  }
}

function normalizeOrigin(raw: string | undefined): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.origin;
  } catch {
    return '';
  }
}

function parseAllowedOrigins(raw: string | readonly string[] | undefined): string[] {
  if (!raw) return [];
  const entries = typeof raw === 'string' ? raw.split(/[\s,]+/) : raw;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of entries) {
    const origin = normalizeOrigin(entry);
    if (origin && !seen.has(origin)) {
      seen.add(origin);
      out.push(origin);
    }
  }
  return out;
}

function envAllowedHostOrigins(): string[] {
  try {
    const val = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_ALLOWED_HOST_ORIGINS;
    return parseAllowedOrigins(val);
  } catch {
    return [];
  }
}

function sanitizeApiBase(raw: string | undefined): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed || /[\u0000-\u0020\u007f]/.test(trimmed)) return '';
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return '';
  if (trimmed.startsWith('/')) {
    if (trimmed.includes('\\') || /[?#]/.test(trimmed)) return '';
    try {
      const parsed = new URL(trimmed, 'https://placeholder.invalid');
      if (
        parsed.origin !== 'https://placeholder.invalid' ||
        parsed.username ||
        parsed.password ||
        parsed.search ||
        parsed.hash
      ) {
        return '';
      }
      return trimmed;
    } catch {
      return '';
    }
  }
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
      if (!parsed.hostname || parsed.username || parsed.password) return '';
      if (parsed.search || parsed.hash) return '';
      const pathname = parsed.pathname.replace(/\/+$/, '');
      return `${parsed.origin}${pathname}`;
    } catch {
      return '';
    }
  }
  return '';
}

function sanitizeOrigin(raw: string | undefined): string {
  if (typeof raw !== 'string') return '';
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    if (!parsed.hostname || parsed.username || parsed.password) return '';
    const pathname = parsed.pathname.replace(/\/+$/, '');
    return `${parsed.origin}${pathname}`;
  } catch {
    return '';
  }
}

/** Resolved API base URL for Cloudflare Pages Functions (or empty string for local mode). */
export function resolveCommunityApiUrl(): string {
  const host = readHostConfig();
  return sanitizeApiBase(host.apiBaseUrl) || sanitizeApiBase(envApiBaseUrl());
}

/** Base URL used when building `?course=<id>` share links. */
export function resolveShareBaseUrl(): string {
  const host = readHostConfig();
  const origin = sanitizeOrigin(host.shareOrigin);
  if (origin) return `${origin}/`;
  if (typeof window !== 'undefined' && window.location) {
    return `${window.location.origin}${window.location.pathname}`;
  }
  return 'https://cazter23.github.io/idiotgame/';
}

export function getCommunityIdentity(): CommunityIdentity {
  const stored = readStoredIdentity();
  const host = readHostConfig();
  const user = host.user;
  if (user && typeof user.id === 'string' && user.id.trim().length > 0) {
    const handle = sanitizeHandle(user.handle ?? '') || 'Portal Player';
    const out: CommunityIdentity = {
      id: sanitizeCourseText(user.id, 64),
      handle,
      deviceId: stored.deviceId,
      isHostedAccount: true,
    };
    if (typeof user.token === 'string' && user.token.trim().length > 0) {
      out.token = user.token.trim();
    }
    return out;
  }
  return {
    id: stored.deviceId,
    handle: stored.handle,
    deviceId: stored.deviceId,
    isHostedAccount: false,
  };
}

/** Update standalone player handle (no-op when controlled by a host-site account). */
export function setLocalHandle(rawHandle: string): string {
  const current = getCommunityIdentity();
  if (current.isHostedAccount) return current.handle;
  const cleaned = sanitizeHandle(rawHandle);
  if (!cleaned) return current.handle;
  writeStoredIdentity({ deviceId: current.deviceId, handle: cleaned });
  notifyListeners();
  return cleaned;
}

export function onHostBridgeChange(listener: HostListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notifyListeners(): void {
  for (const listener of listeners) listener();
}

export interface HostBridgeOptions {
  /** Explicit allowlist of trusted parent origins (defaults to `VITE_ALLOWED_HOST_ORIGINS`). */
  allowedOrigins?: readonly string[];
}

/**
 * Install the optional iframe `postMessage` handshake so a parent Cloudflare Pages
 * portal can send `{ type: 'kga:host-init', payload: KgaHostConfig }` after load.
 * Only accepts messages from `window.location.origin` or `VITE_ALLOWED_HOST_ORIGINS`.
 */
export function initHostMessageBridge(options?: HostBridgeOptions): void {
  if (messageBridgeInstalled || typeof window === 'undefined') return;
  messageBridgeInstalled = true;
  if (!window.parent || window.parent === window) return;

  const configuredOrigins =
    options?.allowedOrigins !== undefined
      ? parseAllowedOrigins(options.allowedOrigins)
      : envAllowedHostOrigins();
  const selfOrigin = normalizeOrigin(window.location?.origin);
  const allowedOrigins = new Set<string>(configuredOrigins);
  if (selfOrigin) allowedOrigins.add(selfOrigin);

  const onMessage = (event: MessageEvent) => {
    // Only trust the immediate parent frame from an allowlisted or same-origin host.
    if (event.source !== window.parent) return;
    const eventOrigin = normalizeOrigin(event.origin);
    if (!eventOrigin || !allowedOrigins.has(eventOrigin)) return;

    const data = event.data;
    if (!data || typeof data !== 'object' || (data as { type?: unknown }).type !== 'kga:host-init') return;
    const payload = (data as { payload?: unknown }).payload;
    if (!payload || typeof payload !== 'object') return;
    const cfg = payload as KgaHostConfig;
    const next: KgaHostConfig = {};
    const api = sanitizeApiBase(cfg.apiBaseUrl);
    if (api) next.apiBaseUrl = api;
    const shareOrigin = sanitizeOrigin(cfg.shareOrigin);
    if (shareOrigin) next.shareOrigin = shareOrigin;
    if (cfg.user && typeof cfg.user.id === 'string' && typeof cfg.user.handle === 'string') {
      next.user = {
        id: cfg.user.id,
        handle: cfg.user.handle,
        token: typeof cfg.user.token === 'string' ? cfg.user.token : undefined,
      };
    }
    dynamicHostConfig = next;
    notifyListeners();
  };

  messageBridgeListener = onMessage;
  window.addEventListener('message', onMessage);

  // Send kga:host-hello only to a matched or explicitly configured target origin — never '*'.
  const referrerOrigin = typeof document !== 'undefined' ? normalizeOrigin(document.referrer) : '';
  let helloTargets: string[] = [];
  if (referrerOrigin) {
    if (allowedOrigins.has(referrerOrigin)) helloTargets = [referrerOrigin];
  } else if (configuredOrigins.length > 0) {
    helloTargets = configuredOrigins;
  }

  for (const targetOrigin of helloTargets) {
    try {
      window.parent.postMessage({ type: 'kga:host-hello' }, targetOrigin);
    } catch {
      // Ignore cross-origin frame restrictions.
    }
  }
}

/** Test helper to clear dynamic iframe bridge state between cases. */
export function resetHostBridgeForTests(): void {
  if (messageBridgeListener && typeof window !== 'undefined') {
    window.removeEventListener('message', messageBridgeListener);
  }
  messageBridgeListener = null;
  messageBridgeInstalled = false;
  dynamicHostConfig = null;
  memoryIdentity = null;
  listeners.clear();
}
