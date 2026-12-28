// Lazy singleton resolver for the active SprintLeaderboardService.
// Automatically switches between LocalSprintLeaderboardService (standalone / GitHub Pages)
// and HttpSprintLeaderboardService (Cloudflare Pages Functions + D1) when an API URL is provided.

import { onHostBridgeChange, resolveCommunityApiUrl } from './host-bridge';
import { HttpSprintLeaderboardService } from './sprint-leaderboard-http';
import { LocalSprintLeaderboardService } from './sprint-leaderboard-local';
import type { SprintLeaderboardService } from './sprint-leaderboard-types';

let cachedService: SprintLeaderboardService | null = null;
let cachedApiUrl = '';
let overrideService: SprintLeaderboardService | null = null;
let subscribed = false;

export function getSprintLeaderboardService(): SprintLeaderboardService {
  if (overrideService) return overrideService;
  if (!subscribed) {
    subscribed = true;
    onHostBridgeChange(() => {
      if (resolveCommunityApiUrl() !== cachedApiUrl) {
        cachedService = null;
      }
    });
  }
  const apiUrl = resolveCommunityApiUrl();
  if (!cachedService || apiUrl !== cachedApiUrl) {
    cachedApiUrl = apiUrl;
    cachedService = apiUrl ? new HttpSprintLeaderboardService(apiUrl) : new LocalSprintLeaderboardService();
  }
  return cachedService;
}

/** Test helper to inject a mock/fresh SprintLeaderboardService or reset the singleton. */
export function setSprintLeaderboardServiceForTests(service: SprintLeaderboardService | null): void {
  overrideService = service;
  cachedService = null;
  cachedApiUrl = '';
}
