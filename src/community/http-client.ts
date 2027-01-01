// Shared JSON-over-fetch client for community services: device/auth headers, one timeout that
// stays armed across response-body reads, and status-to-CommunityError mapping.

import { getCommunityIdentity } from './host-bridge';
import { CommunityError } from './types';

export const COMMUNITY_REQUEST_TIMEOUT_MS = 8_000;

export interface CommunityHttpMessages {
  readonly timeout: string;
  readonly offline: string;
  readonly unexpectedResponse: string;
  readonly notFound: string;
  readonly unauthorized: string;
  readonly rateLimited: string;
  readonly invalid: string;
  readonly server: string;
}

export interface CommunityRequestOptions {
  readonly messages: CommunityHttpMessages;
  /** Override for tests; defaults to COMMUNITY_REQUEST_TIMEOUT_MS. */
  readonly timeoutMs?: number;
}

export function isAbortError(err: unknown): boolean {
  return Boolean(err && typeof err === 'object' && (err as { name?: unknown }).name === 'AbortError');
}

export function mapStatusToError(
  status: number,
  message: string,
  messages: Pick<CommunityHttpMessages, 'notFound' | 'unauthorized' | 'rateLimited' | 'invalid' | 'server'>,
): CommunityError {
  if (status === 404) return new CommunityError('not_found', message || messages.notFound, status);
  if (status === 401 || status === 403) return new CommunityError('unauthorized', message || messages.unauthorized, status);
  if (status === 429) return new CommunityError('rate_limited', message || messages.rateLimited, status);
  if (status >= 400 && status < 500) return new CommunityError('invalid', message || messages.invalid, status);
  return new CommunityError('server', message || messages.server, status);
}

/**
 * Fetch `${baseUrl}${path}` with community identity headers and parse JSON.
 * The timeout timer wraps both `fetch()` and `res.json()` so a stalled body aborts as offline.
 */
export async function requestCommunityJson<T>(
  baseUrl: string,
  path: string,
  init: RequestInit = {},
  options: CommunityRequestOptions,
): Promise<T> {
  const identity = getCommunityIdentity();
  const normalized = new Headers(init.headers);
  const headers: Record<string, string> = {
    Accept: normalized.get('accept') ?? 'application/json',
    'X-KGA-Device': normalized.get('x-kga-device') ?? identity.deviceId,
  };
  normalized.forEach((value, key) => {
    if (key === 'accept' || key === 'x-kga-device' || key === 'content-type' || key === 'authorization') return;
    headers[key] = value;
  });
  const contentType = normalized.get('content-type');
  if (contentType) {
    headers['Content-Type'] = contentType;
  } else if (init.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const authorization = identity.token ? `Bearer ${identity.token}` : normalized.get('authorization');
  if (authorization) {
    headers.Authorization = authorization;
  }

  const timeoutMs = options.timeoutMs ?? COMMUNITY_REQUEST_TIMEOUT_MS;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    let res: Response;
    try {
      res = await fetch(`${baseUrl}${path}`, {
        ...init,
        headers,
        signal: controller?.signal,
      });
    } catch (err) {
      const msg = isAbortError(err) ? options.messages.timeout : options.messages.offline;
      throw new CommunityError('offline', msg);
    }

    if (!res.ok) {
      let msg = res.statusText || 'Request failed.';
      try {
        const body = (await res.json()) as { error?: unknown; message?: unknown };
        if (typeof body.error === 'string' && body.error) msg = body.error;
        else if (typeof body.message === 'string' && body.message) msg = body.message;
      } catch (err) {
        if (isAbortError(err)) throw new CommunityError('offline', options.messages.timeout);
        // Keep statusText fallback when response body is not JSON.
      }
      throw mapStatusToError(res.status, msg, options.messages);
    }

    if (res.status === 204) return undefined as T;
    try {
      return (await res.json()) as T;
    } catch (err) {
      if (isAbortError(err)) throw new CommunityError('offline', options.messages.timeout);
      throw new CommunityError('server', options.messages.unexpectedResponse, res.status);
    }
  } finally {
    if (timer) clearTimeout(timer);
  }
}
