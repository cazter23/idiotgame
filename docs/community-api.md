# Community Levels API Specification (Cloudflare Pages + D1)

This documents the exact REST contract consumed by `HttpCommunityService` (`src/community/http-service.ts`).
Until a backend URL is configured, *Keep Gary Alive* runs identically on `LocalCommunityService` (`localStorage` + 6 seeded showcase courses).

---

## 1. Connecting the Game to Your Cloudflare Pages Site

Pick **one** of these three options (highest priority first, matching `readHostConfig()` in `src/community/host-bridge.ts`):

1. **Iframe `postMessage` bridge** (when embedded in an `<iframe>`; overrides `window.__KGA_HOST__` once `kga:host-init` is received):
   Add your portal's exact origin to the build-time allowlist, comma- or space-separated:
   ```env
   VITE_ALLOWED_HOST_ORIGINS=https://yoursite.com
   ```
   On boot, the game posts `{ type: 'kga:host-hello' }` to `window.parent` only for a matched referrer or configured allowlisted origin — never `'*'`. The bridge ignores `kga:host-init` from any origin other than `window.location.origin` or the allowlist (`VITE_ALLOWED_HOST_ORIGINS`, or `allowedOrigins` passed to `initHostMessageBridge`), and requires the message to come from `window.parent`.
   Reply with an explicit target origin for the embedded game frame (never `'*'`):
   ```ts
   iframe.contentWindow.postMessage({
     type: 'kga:host-init',
     payload: {
       apiBaseUrl: 'https://yoursite.com/api/kga',
       shareOrigin: 'https://yoursite.com/games/gary',
       user: { id: 'usr_123', handle: 'Cazter', token: 'jwt-or-session-token' },
     },
   }, 'https://yoursite.com');
   ```
2. **Same-origin host object** (recommended when embedded directly on your multi-game site):
   ```html
   <script>
     window.__KGA_HOST__ = {
       apiBaseUrl: '/api/kga',
       shareOrigin: 'https://yoursite.com/games/gary',
       user: { id: 'usr_123', handle: 'Cazter', token: 'jwt-or-session-token' },
     };
   </script>
   ```
3. **Build-time env variable** (standalone Cloudflare Pages deploy):
   ```env
   VITE_COMMUNITY_API_URL=/api/kga
   ```

Every request sends:
- `X-KGA-Device: <persistent-device-id>` (anonymous fallback identity for likes & ownership)
- `Authorization: Bearer <token>` (only when `user.token` is provided by your portal)

---

## 2. Endpoints

All endpoints return JSON (`application/json`). Error responses return `{ "error": "Human-readable message" }` with HTTP `400`, `401`, `403`, `404`, `429`, or `500`.

### `GET /levels`
Query params:
- `tab`: `featured` | `trending` | `top` | `recent` | `mine`
- `q`: optional search string (matches `short_code`, `title`, `author`, `description`)
- `theme`: optional `sunny` | `autumn-storm` | `glacier-aurora` | `volcanic-jungle` | `desert-mirage` | `celestial`
- `difficulty`: optional `unrated` | `breezy` | `dicey` | `brutal` | `nightmare`
- `cursor`: optional opaque pagination cursor
- `limit`: `1..40` (default `6`)

Response `200`:
```json
{
  "items": [
    {
      "id": "crs_abc123",
      "shortCode": "1042",
      "title": "Magma Bounce",
      "author": "Cazter",
      "authorId": "usr_123",
      "description": "Chain 3 Nimbus pads over lava.",
      "theme": "volcanic-jungle",
      "loadout": ["gust", "nimbus", "tether"],
      "lockedLoadout": true,
      "lengthPx": 5200,
      "itemCount": 24,
      "allowRemix": true,
      "featured": false,
      "plays": 42,
      "clears": 11,
      "likes": 9,
      "creatorClearMs": 38400,
      "physicsVersion": 1,
      "codecVersion": 2,
      "createdAt": 1798300000000,
      "updatedAt": 1798300000000,
      "likedByMe": false,
      "clearedByMe": false,
      "myBestTimeMs": null
    }
  ],
  "nextCursor": null,
  "total": 1
}
```
Note: omit `code` (`KGA2_...`) from `GET /levels` list responses to keep browsing fast and cheap.

### `GET /levels/:idOrShortCode`
Response `200`: Same object as above, plus:
```json
{
  "code": "KGA2_...",
  "topClears": [
    { "rank": 1, "handle": "GustGuru", "timeMs": 34200, "deaths": 0, "achievedAt": 1798305000000 }
  ]
}
```

### `POST /levels`
Create a new published course (or update an existing course if `existingId` belongs to the caller).

Request body:
```json
{
  "existingId": "optional-course-id",
  "title": "Magma Bounce",
  "author": "Cazter",
  "description": "Chain 3 Nimbus pads over lava.",
  "code": "KGA2_...",
  "theme": "volcanic-jungle",
  "loadout": ["gust", "nimbus", "tether"],
  "lockedLoadout": true,
  "lengthPx": 5200,
  "itemCount": 24,
  "allowRemix": true,
  "creatorClearMs": 38400,
  "physicsVersion": 1,
  "codecVersion": 2
}
```
Response `200` / `201`: full `CommunityCourseDetail` (including generated `id` and `shortCode`).

### `DELETE /levels/:id`
Deletes the caller's own course. Returns `204 No Content`.

### `POST /levels/:id/attempt`
Increments `plays` by 1. Returns `204 No Content`.

### `POST /levels/:id/clear`
Body: `{ "timeMs": 34200, "deaths": 0, "loadout": ["gust", "nimbus", "tether"] }`

Response `200`:
```json
{ "plays": 43, "clears": 12, "bestTimeMs": 34200, "newPersonalBest": true }
```

### `POST /levels/:id/like`
Toggles the caller's like on the course.

Response `200`:
```json
{ "liked": true, "likes": 10 }
```

### `POST /levels/:id/report`
Body: `{ "reason": "impossible" | "offensive" | "broken" | "spam", "note": "optional" }`

Returns `204 No Content`.

---

## 2b. Official Sunset Sprint Leaderboard Endpoints

These endpoints back `HttpSprintLeaderboardService` (`src/community/sprint-leaderboard-http.ts`).
Requests use the same `X-KGA-Device` and optional `Authorization: Bearer <token>` headers described above.
Until an API URL is configured, the game automatically uses `LocalSprintLeaderboardService` (`kga:sprint:leaderboard:v1` in `localStorage`) with Heaven HR medal benchmark rows derived from each mountain's Sprint targets.

### `GET /sprints/:levelId/leaderboard`
Query params:
- `rev`: course revision (matches `courseRevision(levelId)` on the client)
- `limit`: `1..100` (default `25`)

Response `200`:
```json
{
  "levelId": "tutorial",
  "courseRevision": 2,
  "mode": "remote",
  "entries": [
    {
      "rank": 1,
      "handle": "Heaven HR · Deity",
      "actorId": "heaven-hr:deity",
      "timeMs": 18000,
      "loadout": [],
      "medal": "deity",
      "achievedAt": 0,
      "isBenchmark": true,
      "isMine": false,
      "verified": true
    },
    {
      "rank": 4,
      "handle": "GustGuru",
      "actorId": "usr_123",
      "timeMs": 41250,
      "loadout": ["gust", "earth", "boulder"],
      "medal": "silver",
      "achievedAt": 1798305000000,
      "isMine": true,
      "verified": true
    }
  ],
  "myEntry": {
    "rank": 4,
    "handle": "GustGuru",
    "actorId": "usr_123",
    "timeMs": 41250,
    "loadout": ["gust", "earth", "boulder"],
    "medal": "silver",
    "achievedAt": 1798305000000,
    "isMine": true,
    "verified": true
  },
  "totalEntries": 15
}
```
`myEntry` is the caller's ranked Official Sprint PB (even if outside the requested `limit`), or `null` when they have not set a time.

### `POST /sprints/:levelId/submit`
Submits an Official Sprint finish. Body:
```json
{
  "courseRevision": 2,
  "timeMs": 41250,
  "loadout": ["gust", "earth", "boulder"],
  "handle": "GustGuru",
  "replay": {
    "version": 1,
    "levelId": "tutorial",
    "courseRevision": 2,
    "seed": 1001,
    "loadout": ["gust", "earth", "boulder"],
    "totalTicks": 2475,
    "timeMs": 41250,
    "inputs": [
      { "tick": 42, "kind": "gust", "x": 180.4, "y": 2900.2, "dx": 162.1, "dy": -48.3 },
      { "tick": 1380, "kind": "earth", "x": 3520.1, "y": 2710.5 }
    ]
  }
}
```
- `replay` is optional for backwards-compatible callers, but Official verified boards should require it. Input coordinates/deltas are rounded to 1 decimal place and capped at 4000 inputs; `version` is `1`.
- `replay.inputs` accepts power inputs (`gust`, `earth`, `boulder`, `nimbus`, `tether`, `chrono`) and the `worldAction` variant for world-rule toggles such as Night Shift's Gravity Tide:
  ```json
  { "tick": 900, "kind": "worldAction", "action": { "type": "toggleTide" } }
  ```
  `worldAction` inputs may contain only `tick`, `kind`, and `action`; currently the only valid action is exactly `{ "type": "toggleTide" }` (no extra keys). During verification it is dispatched through `sim.dispatchWorldAction(action)`.
- `replay.loadout` (and the submission `loadout`) must be a non-empty normalized loadout: a valid power list whose normalized form matches it exactly. Gust stays first, followed by up to two unique spot powers allowed by the level (for campaign sprints normally `["gust", ...two spot powers]`). Duplicates, unknown powers, missing Gust, or non-canonical ordering are rejected.
- Server-side verification uses the pure headless `verifySprintReplay(payload)` from `src/sim/sprint-replay.ts` (zero DOM/Three.js imports, safe inside a Cloudflare Worker): it validates `levelId`, canonical `seed`, normalized non-empty `loadout`, replays the inputs on their exact 60 Hz ticks, and confirms Gary reaches `won` with zero deaths at a finish time within 50 ms of `timeMs`.
- Reject replays that fail verification with HTTP `400` / `422` and store only verified best times (one row per `(level_id, course_revision, actor_id)` in `sprint_records`).

Response `200`:
```json
{
  "accepted": true,
  "newPersonalBest": true,
  "rank": 4,
  "totalEntries": 15,
  "previousBestMs": 43800,
  "mode": "remote"
}
```

---

## 3. Server Validation & Anti-Abuse Checklist

- Reject `code` unless it starts with `KGA1_` or `KGA2_` and `code.length <= 32768`.
- Enforce `title.length` in `2..42`, `author.length` in `2..24`, `description.length <= 140`, `itemCount <= 140` (soft warning above 90; `CUSTOM_LIMITS.maxItems = 140`, `softMaxItems = 90`), `creatorClearMs > 0`.
- Validate Sprint submissions: positive integer `courseRevision`, positive `timeMs`, a non-empty normalized `loadout` (Gust first + up to two allowed unique spot powers), `handle` length `2..24`, and optional replay fields (`version === 1`, `inputs.length <= 4000`, monotonic ticks, finite 1-decimal coordinates; `worldAction` inputs limited to `{ tick, kind: 'worldAction', action: { type: 'toggleTide' } }`).
- Rate-limit `POST /levels` (e.g. 5/hour per user/IP) and `attempt`/`clear`/`like`/`report`/Sprint `submit` using Cloudflare Rate Limiting or KV.
- Auto-hide courses (`hidden = 1`) once distinct reporters reach a threshold (e.g. 3–5) until you review them.
- Optional **Phase 2 anti-cheat**: send the creator's input log on `POST /levels` and re-simulate it headless in a Cloudflare Worker using `src/sim/` (zero DOM/Three.js dependencies!) to prove the course is legitimately clearable.
- For Official Sunset Sprint, always run `verifySprintReplay(payload)` inside the Worker before writing `sprint_records`, and never trust client-supplied `rank`, `medal`, or `verified` fields.
- See `docs/cloudflare-d1-schema.sql` for the ready-to-apply D1 migration schema.
