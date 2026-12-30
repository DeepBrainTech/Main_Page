# Rewards, purchases, and inventory

## Ownership

Portal coins, diamonds, and flowers are authoritative in the portal asset service and ledger. Game-specific progress, unlocks, and selected game-owned inventory are authoritative in the game database. A browser-reported balance, success screen, or unverified inventory response is not backend proof of payment.

Separate three operations: earning portal assets for a verified achievement; spending assets for an authorization; and purchasing inventory that must be delivered. They have different credentials and deduplication rules.

## First-clear rewards

Use this delivery pattern for games with approved first-clear rewards. Confirm a new game's reward amount, eligible modes and official level range before configuring it. Current rules live in `backend/api/config/game_rewards.py`.

| Game key | Eligible modes | Levels | Game queue |
| --- | --- | --- | --- |
| `chessmater` | omit mode | 1–105 | `pending_level_rewards` |
| `chess-tourmaster` | `classic`, `math_tour` | 1–100 per mode | `pending_level_rewards` |
| `number-blast` | `campaign`, `word-hunt` | 1–100 per mode | `number_blast_pending_level_rewards` |

These games award exactly 200 portal coins per first clear. Replays, three-star improvements and Time Attack scores grant no assets. Keep first-entry inventory separate. Display one localized portal notification per credited clear without a separate claim dialog. Achievement progress and badges remain independent.

### Enqueue and deliver

1. Derive account, mode and level from authenticated, server-validated completion. Serialize concurrent progress updates. In the same game transaction, insert one queue row only when a level first becomes cleared. Keep permanent progress as the qualification record. A missing queue row does not establish eligibility.
2. Use a unique key on portal user, mode when applicable, and level. Store an integer `attempts` starting at zero and an indexed `retry_at` timestamp with time zone defaulting to database time. Keep the queue separate from achievement events. A failed HTTP call to either service must allow the other delivery to complete.
3. After commit, attempt immediate delivery. Also start a bounded worker on the game server. The current long-running Node services scan every 10 seconds, skip overlapping scans and handle up to 10 due items per scan. On runtimes that suspend idle processes, schedule an external worker. Recovery must work without player activity.
4. Atomically reserve a due row using a conditional update or `FOR UPDATE SKIP LOCKED`. Increment attempts and persist the next retry before HTTP. Use delays of 30, 60, 120, 300 and then 900 seconds for every later attempt. Respect this deadline on client-triggered retries too. Release database transactions before network calls. Stop the batch on transport failure to limit outage traffic.
5. Sign a fresh 60-second JWT with the game's existing JWT key for each [claim](api.md#first-clear-reward). Use a finite timeout shorter than the first retry delay. Validate success, game key, mode when applicable, level and configured reward. A matching previously credited receipt is success. Delete only the reserved version of the row after confirmation. Keep failed or ambiguous work for retry, including after process termination.
6. The portal commits asset changes, ledger, idempotency receipt and notification together. Preserve the existing user/game/mode/level identity and the historical Freefall Chess operation `first-clear-coins`. Keep the original amount for replays after configuration changes. Never rotate deduplication keys to force another payout.

### Rollout

Apply the game schema and recover outstanding work before starting workers. Migrate only verified pending records. Avoid bulk payments for historical completed levels. Check for writes by older replicas during a rolling deployment and repeat the idempotent migration after they stop if needed.

Freefall migrates outstanding legacy rows at startup and retains paid history. Knightours uses Prisma schema deployment plus a one-time transfer per legacy first-clear event in `prisma/backfill-level-bests.cjs`. Number Blast extends the existing queue through Prisma migrations. See [acceptance](acceptance.md#optional-rewards) for failure and offline tests.

## Paid backend features

Freefall Chess's primary paid-flow example is **hint inventory delivery**, described below and in [the worked reference](freefall-chess.md). It has no currently registered product in the generic `GAME_PRODUCTS` registry. This section documents a separate optional target-bound authorization capability; do not invent a Freefall Chess product to make the examples look uniform.

The portal maintainer registers a `GameProduct` in `config/game_commerce.py`, including a target validator, fixed price, purpose, and duration. The game first checks the target exists and the player can use it; portal format validation is not proof of game ownership.

The browser reads a quote, generates a request UUID once per user purchase action, and retains that request across network retries. The portal deducts assets and returns a signed grant bound to the player, game, product, purpose, target, purchase ID, issuer, audience, and expiration.

The game backend verifies all those fields against trusted session/target data. The bundled `portal_grants.py` is an upstream Python helper; pass the player's **portal ID**, not a game-local UUID. Use a fixed configured algorithm and issuer. Non-Python backends must perform equivalent checks.

For a once-only computation/action, atomically record and enforce a unique execution key such as `(portal_user_id, purchase_id)` or use it as a durable job key. JWT verification alone does not make execution single-use. For a time-bounded entitlement, repeated authorized access may instead be intended: decide this per product.

Currently QuantumGo `ai-review` costs 5 diamonds with a 24-hour grant. Its target formats are `room:<UUID>` or `local:<64 lowercase SHA256 characters>`. This is an existing product example, not the required target format for all games.

## Choose one inventory owner

Portal coins, diamonds, and flowers are authoritative in the portal asset service and ledger. The portal also owns the shop catalog, prices, charges, and purchase records. Game-specific usable items such as hints, undo credits, and power-ups belong in the corresponding game's database, where the game backend grants and consumes them. The portal does not hold authoritative game-item stock. Never mirror one item's usable quantity as authoritative in both databases.

Game-owned inventory requires a delivery integration. The game must validate signed deliveries, persist an idempotency receipt, update stock transactionally, and support retry/reconciliation. Prefer a shared delivery framework for future games over duplicating per-game endpoint logic. Until such a framework exists, do not claim that adding a catalog item alone enables game-owned delivery.

### Game-owned inventory deliveries

Freefall Chess (`chessmater`) and Knightours Chess (`chess-tourmaster`) have dedicated portal implementations. Portal catalog/charges remain central, while the game owns its inventory and consumption.

The existing redeem route returns `purchase_id`, `item_id`, `grants` (item ID to quantity), `grant_token`, `cost`, and `assets`. The signed receipt includes numeric `user_id`, `game_key`, `purpose` (`chessmater-inventory` or `chess-tourmaster-inventory`), `purchase_id`, `grants`, and standard login-configured issuer/audience/expiration. Receipts currently last 600 seconds.

The game validates the signature, fixed issuer/audience/algorithm, purpose, game, user, allowed item IDs, positive integer quantities, expiration, and UUID. It commits inventory additions and a unique per-user purchase receipt in one transaction. Duplicates return the original outcome without adding stock.

Portal-side recovery endpoints, authenticated by the browser's portal Cookie:

- `GET /api/user/shop/chessmater/deliveries`
- `POST /api/user/shop/chessmater/deliveries/{purchase_id}/ack`
- Equivalent paths with `chess-tourmaster` replacing `chessmater`.

Pending deliveries return newly signed receipts. Acknowledge only after the game database commit. A crash after game commit but before acknowledgment is recovered by repeating the same purchase ID; the game deduplicates and then the client can acknowledge. Portal acknowledgment itself trusts the authenticated caller and is not independent cryptographic proof that a game commit occurred. The client must follow the sequence faithfully.

The two `/migrate` endpoints convert their legacy portal inventory into durable deliveries; do not call them as a new-game onboarding step. Generic portal `/consume` rejects these game-owned item prefixes with 410. The generic portal inventory endpoints are legacy/separate functionality and are not the default source of game-item stock.

**A new game does not receive this delivery mechanism merely by adding a catalog item.** The current dispatcher selects these two game implementations by item prefix. To use game-owned inventory in a new game, the portal maintainer must implement/register an appropriate delivery contract, pending/reissue flow, acknowledgment, and deduplication, or generalize that mechanism first. Do not copy another game's prefix to trigger its routes. Game registration and balance quotes are independent of inventory delivery registration. A registered game can read the current user's portal asset balances without owning a catalog item or delivery rule.

## Payment recovery

Persist pending user purchase intent before sending when reload recovery is required. Reuse its UUID and parameters after timeouts. Do not automatically refund after an ambiguous game failure: delivery may already have committed. Investigate/reconcile using the recorded purchase and delivery IDs.

Recharge uses portal checkout and verified payment callbacks. Games neither implement their own platform asset ledger nor treat redirects as confirmed credits.
