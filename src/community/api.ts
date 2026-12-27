// Lazy singleton resolver for the active CommunityService.
// Switches automatically between LocalCommunityService (standalone / GitHub Pages)
// and HttpCommunityService (Cloudflare Pages Functions + D1) when an API URL is provided.

import { onHostBridgeChange, resolveCommunityApiUrl } from './host-bridge';
import { HttpCommunityService } from './http-service';
import { LocalCommunityService } from './local-service';
import type { CommunityService } from './types';

let cachedService: CommunityService | null = null;
let cachedApiUrl = '';
let overrideService: CommunityService | null = null;
let subscribed = false;

export function getCommunityService(): CommunityService {
  if (overrideService) return overrideService;
  if (!subscribed) {
    subscribed = true;
    onHostBridgeChange(() => {
      // Rebuild if a parent portal supplies a live API URL after boot.
      if (resolveCommunityApiUrl() !== cachedApiUrl) {
        cachedService = null;
      }
    });
  }
  const apiUrl = resolveCommunityApiUrl();
  if (!cachedService || apiUrl !== cachedApiUrl) {
    cachedApiUrl = apiUrl;
    cachedService = apiUrl ? new HttpCommunityService(apiUrl) : new LocalCommunityService();
  }
  return cachedService;
}

/** Test helper to inject a mock/fresh CommunityService or reset the singleton. */
export function setCommunityServiceForTests(service: CommunityService | null): void {
  overrideService = service;
  cachedService = null;
  cachedApiUrl = '';
}
