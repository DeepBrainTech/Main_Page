# Achievement notifications

Use this workflow when a game should notify a linked player in Main_Page after an achievement unlocks. The game backend owns verified gameplay results. Main_Page owns notification storage and display. Any asset award uses the [reward contract](commerce.md).

## Existing Main_Page contract

Send `POST /api/games/{api_slug}/achievements/events` from the game backend. Put the event claims in the signed JWT sent as `Authorization: Bearer <JWT>`. The endpoint takes no JSON body.

- `iss` is `{api_slug}-game` and `aud` is `{api_slug}-achievements`.
- `exp` is required. Generate a short-lived token for each delivery attempt.
- `user_id` is the linked Main_Page account ID as an ASCII decimal string in the range 1–2147483647. Resolve it from the verified game-side account mapping.
- The existing adapters use the matching game's `<PREFIX>_REWARD_SECRET`, falling back to `<PREFIX>_JWT_SECRET`. They use `<PREFIX>_JWT_ALG`, defaulting to `HS256`. The prefixes are `CHESSMATER` and `TOURMASTER`. Keep credentials on the two backends.

The event claims depend on the adapter:

- **Freefall Chess (`chessmater`)** sends `purpose: "achievement-unlocks"` and `achievements`, an array of 1–20 items with `group`, zero-based `tier`, `target`, and `rule_version`. The portal validates them against its configured tiers and versions. For example, `{"group":"levels","tier":0,"target":10,"rule_version":1}` identifies the first levels achievement. Specify the rule version explicitly when sending an event.
- **Knightours Chess (`chess-tourmaster`)** sends `purpose: "achievement-progress"`, `mode` (`classic` or `math_tour`), integer totals `clears` and `three_stars`, and booleans `new_clear` and `new_three_stars`. At least one flag must be true. The portal produces an unlock when the corresponding increased total equals a configured threshold.

Success returns `data.game_key` and `data.accepted` in the portal response envelope. The accepted list contains `{group, tier}` pairs, including valid replays. A valid progress event below a threshold can return an empty list. Invalid credentials or claims return 401. An unsupported slug or unknown/inactive recipient returns 404 when applicable. Missing signing configuration returns 503.

## Add a game

1. Define the game's slug, eligible achievements, thresholds, and rule versions. Agree whether the game sends verified unlocks or progress the portal evaluates. Specify the claims and signing configuration on both sides.
2. In the game backend, persist the pending delivery with the verified result and send it after commit. Use a stable event identity across retries. Preserve the event fields used for deduplication when refreshing the JWT. Keep pending deliveries across restarts, retry transient failures with backoff, and acknowledge a successful response according to the adapter's contract.
3. In Main_Page, add an explicit verifier and event adapter for the new slug in `backend/api/services/game_achievements.py`. Reuse the existing notification writer for normalized unlocks. It stores `game_achievement` notifications and derives `source_event_id` from the game slug, rule version, portal user ID, group, and tier. Preserve those identifiers across replays and historical sync. If the feature includes reading or backfilling achievements, implement the game's progress adapter and use the same identities for both paths.
4. Verify the new game's entry in `frontend/main_page/config/game-achievements.ts` and the notification rendering in `frontend/main_page/lib/notifications.ts`. Add the required game labels and achievement copy through the English and Chinese locale files so the notification resolves to the intended game, title, and icon.

The current implementation is in `backend/api/routes/game_achievement_routes.py`, `backend/api/services/game_achievements.py`, and `backend/api/tests/test_game_achievements.py` in Main_Page. Use the target game's source for its rules and delivery state.

## Acceptance

- Trigger a real unlock from a linked local test account. Verify the notification appears once in the correct account's portal notification panel with the expected labels.
- Replay the same event, including concurrent retries and a retry after a simulated timeout following portal commit. Verify one stored notification. Restart the game backend with a pending delivery and verify recovery.
- Reject malformed claims, invalid or expired signatures, the wrong issuer or audience, and credentials from another game. Verify a qualifying event for an inactive or unknown portal account creates no notification.
- For a progress adapter, verify a valid below-threshold update returns no unlock. If historical sync is implemented, verify it and event delivery deduplicate the same unlock.
