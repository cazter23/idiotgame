# Community Levels API Specification (Cloudflare Pages + D1)

This documents the exact REST contract consumed by `HttpCommunityService` (`src/community/http-service.ts`).
Until a backend URL is configured, *Keep Gary Alive* runs identically on `LocalCommunityService` (`localStorage` + 6 seeded showcase courses).

---

## 1. Connecting the Game to Your Cloudflare Pages Site

Pick **one** of these three options (highest priority first):

1. **Same-origin host object** (recommended when embedded directly on your multi-game site):
   ```html
   <script>
     window.__KGA_HOST__ = {
       apiBaseUrl: '/api/kga',
       shareOrigin: 'https://yoursite.com/games/gary',
       user: { id: 'usr_123', handle: 'Cazter', token: 'jwt-or-session-token' },
     };
   </script>
   ```
2. **Iframe `postMessage` bridge** (when embedded in an `<iframe>`):
   On boot, the game posts `{ type: 'kga:host-hello' }` to `window.parent`.
   Reply with:
   ```ts
   iframe.contentWindow.postMessage({
     type: 'kga:host-init',
     payload: {
       apiBaseUrl: 'https://yoursite.com/api/kga',
       shareOrigin: 'https://yoursite.com/games/gary',
       user: { id: 'usr_123', handle: 'Cazter', token: 'jwt-or-session-token' },
     },
   }, '*');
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
- `limit`: `1..40` (default `12`)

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

## 3. Server Validation & Anti-Abuse Checklist

- Reject `code` unless it starts with `KGA1_` or `KGA2_` and `code.length <= 32768`.
- Enforce `title.length` in `2..42`, `author.length` in `2..24`, `description.length <= 140`, `itemCount <= 75`, `creatorClearMs > 0`.
- Rate-limit `POST /levels` (e.g. 5/hour per user/IP) and `attempt`/`clear`/`like`/`report` using Cloudflare Rate Limiting or KV.
- Auto-hide courses (`hidden = 1`) once distinct reporters reach a threshold (e.g. 3–5) until you review them.
- Optional **Phase 2 anti-cheat**: send the creator's input log on `POST /levels` and re-simulate it headless in a Cloudflare Worker using `src/sim/` (zero DOM/Three.js dependencies!) to prove the course is legitimately clearable.
- See `docs/cloudflare-d1-schema.sql` for the ready-to-apply D1 migration schema.
