# Online Chess membership passes

The portal issues passes for the numeric portal user ID. Online Chess owns the
wallet and consumes one pass per newly unlocked game. The existing game key
and API slug are `online-chess`. Both backends use the existing `ONLINE_CHESS_JWT_*`
settings. No new secrets, origins, game schema or browser storage are required.

## Grant rules

| Plan | Trial gift | Per paid month |
| --- | ---: | ---: |
| Free | 0 | 0 |
| Plus | 2 | 2 |
| Pro | 3 | 3 |
| Premium | 5 | 5 |
| Elite | 10 | 10 |

- Syncing a recognized trial grants one gift per account. Repeated status
  checks and webhooks reuse the same gift.
- The first positive paid invoice starts a separate paid allocation. Each
  paid renewal gets its own allocation. Manual, prorated, zero-value and
  failed invoices do not issue paid passes.
- Annual invoices schedule twelve monthly releases from the invoice line's UTC
  period start. Short months use their last day and later months return to the
  original day. No background job is required.
- Upgrades during a recorded paid period add the difference for the current
  month and remaining scheduled months. Previously delivered passes count
  toward the allocation. Upgrading a trial does not repeat the signup gift.
- Unused passes carry over. Canceling renewal preserves releases until the
  subscription ends. Immediate termination blocks releases due at or after
  the cutoff, including those from delayed invoices. Earlier releases remain
  available. Refunds alone do not reverse grants.
- Existing scheduled receipts are linked by their original purchase IDs when
  needed. Historical paid invoices are not automatically backfilled.

## Delivery and rollout

Before deploying the portal API, review pending migrations with
`python db_migrations.py status` in `backend/api` and apply them with
`python db_migrations.py upgrade`. Migration
`20270103_pro_course_and_chess_passes.sql` adds invoice and cancellation fields
to `game_purchases` and records subscription cutoffs in `membership_terminations`.
Existing shop purchases remain available.

When the review wallet loads, it fetches
`GET /api/user/shop/online-chess/deliveries`. Each due pass has its own
zero-cost signed receipt for one `online_chess_analysis_access` item with
purpose `online-chess-inventory`. The game calls `/user/analysis-access/claim`
and acknowledges the receipt through the portal's existing delivery API.
Unacknowledged receipts can be signed again with the same purchase ID.
The game deduplicates by user and purchase ID. The existing endpoint returns
up to 100 receipts per request, so larger backlogs require another wallet load.

In an isolated environment, verify a Plus trial adds two passes, refreshing
does not duplicate them, and the first paid month adds two more. Verify that
another account cannot redeem the receipts and that the game can spend them
without debiting diamonds.
