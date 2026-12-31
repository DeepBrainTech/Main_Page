# Membership wallet rewards

Run `python db_migrations.py upgrade` in `backend/api` before starting the updated API. Include migrations through `20270103_pro_course_and_chess_passes.sql`. No separate worker or additional secrets are required.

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

## Course access

Active Pro members can confirm one course in the unlock dialog without spending
diamonds. The selection stays fixed across renewals of the same subscription.
Premium and Elite cover all courses and preserve that choice. Switching to Plus,
ending the subscription or starting a new subscription clears the choice.
Expired membership grants no course access. Existing diamond purchases keep
their own terms, and permanently unlocked courses do not consume the Pro slot.

See [Online Chess membership passes](online-chess-membership-passes.md) for
monthly review allocations and upgrade rules.
