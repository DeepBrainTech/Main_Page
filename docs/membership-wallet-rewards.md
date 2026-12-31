# Membership wallet rewards

Run `python db_migrations.py upgrade` in `backend/api` before starting the updated API. Include migrations through `20270104_daily_activities.sql`. No separate worker or additional secrets are required.

| Tier | Diamonds per check-in | Coins per month | Flowers per month | Earned coin bonus |
| --- | ---: | ---: | ---: | ---: |
| Free | 0 | 0 | 0 | 0% |
| Plus | 10 | 5000 | 10 | 10% |
| Pro | 15 | 7500 | 20 | 10% |
| Premium | 20 | 10000 | 35 | 15% |
| Elite | 30 | 15000 | 50 | 25% |

The server uses `config/rewards.py`. Stripe plan resolution remains limited to the prices already supported in `config/stripe_billing.py`. Adding a reward rule does not enable a new checkout plan.

- A trial grants one full monthly wallet credit per account. The first positive paid subscription invoice and subsequent paid cycles grant their own monthly credit.
- Annual invoices schedule 12 installments in UTC. Each date uses the original day, clamped to the last day of shorter months. The API checks every minute and catches up after downtime. Terminal subscription events stop future installments. Already credited assets stay in the wallet.
- Active upgrades on a recorded paid period top up monthly coins and flowers. Diamonds require a successful check-in, including on trials. Skipped days and upgrades do not trigger extra diamond grants.
- Coin bonuses round down per earning event. Check-in milestones, tasks and first clears (including Quest) use the earning rules. For a new learning or achievement award, use `services.rewards.earned_coins` on the base amount before saving the receipt and crediting the wallet. Purchase, refund and membership credits bypass this calculation.
- Grants are committed with wallet transactions under the account lock. Inspect `membership_reward_grants` for pending rows with a due date and no grant or cancellation timestamp. Replayed historical invoices already present in the wallet ledger are skipped. Pre-deployment annual schedules are not reconstructed from guessed dates.

## Weekly task bonus

Every seven consecutive local days of completing all three daily goals automatically pays 30 diamonds and 3 flowers. Check-ins and daily coin claims are independent. A missed day resets progress. Day eight starts a new cycle.

The existing task ledger stores one automatic completion receipt per day (`daily-complete` or `weekly-complete`). The seventh receipt, wallet credit and unread notification commit together. The dashboard shows progress and the notification inbox shows the payout without a toast. Counting starts when this feature is enabled. Historical claims are unchanged.

## Daily tasks

Each goal can be claimed once per user-local day. The bonus unlocks as soon as all three activities are complete. Membership bonuses apply to each claim. The retired monthly goal and the former second game task can no longer be claimed. Their historical ledger entries remain intact.

| Task ID | Qualifying event | Base coins |
| --- | --- | ---: |
| daily-1 | [Open any game from the portal](dbt-game-integration.md#daily-game-progress) | 200 |
| daily-learning | Complete an English reading lesson | 300 |
| daily-test | Complete a Quest level, including a replay | 200 |
| daily-bonus | Complete all three goals | 100 |

## Retired course data

The old Mental Math course has been removed. Its Pro selection no longer occupies
the course slot. The optional [one-time cleanup](../backend/api/maintenance/retire_legacy_mental_math.sql)
removes legacy study data, assessments, inventory, course notices and access grants.
It preserves account balances, transaction history, daily claims and other courses.
Run it only before reusing the retired course identifiers. It runs separately from
the normal schema upgrade.

## Course access

Active Pro members can confirm one course in the unlock dialog without spending
diamonds. The selection stays fixed across renewals of the same subscription.
Premium and Elite cover all courses and preserve that choice. Switching to Plus,
ending the subscription or starting a new subscription clears the choice.
Expired membership grants no course access. Existing diamond purchases keep
their own terms, and permanently unlocked courses do not consume the Pro slot.

See [Online Chess membership passes](online-chess-membership-passes.md) for
monthly review allocations and upgrade rules.
