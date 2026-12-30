# PostgreSQL migration checks

## Current deployment

Run `python schema_check.py` from `backend/api` with the intended database configuration. The command inspects table and column names in a read-only transaction. It exits with code 1 for missing schema objects and prints no account data. It does not validate types, indexes, constraints, or data backfills.

## Migration commands

From `backend/api`, use the deployment's explicitly configured PostgreSQL connection. Check the target before running any write operation.

```sh
python db_migrations.py status
python schema_check.py
```

The status command lists the legacy baseline and the tracked SQL files. A pre-ledger database may already contain some of these structures. Review the historical data and pause purchase writes before the first upgrade. After completing the preparation below, run `python db_migrations.py upgrade` in the controlled release environment. Run both checks again before opening traffic.

The runner serializes upgrades with a PostgreSQL transaction advisory lock. It registers tables, applies legacy compatibility operations once, then executes pending SQL files in filename order. The SQL and their SHA-256 checksums in `portal_schema_migrations` commit together. A failure rolls the transaction back. Changing or removing a recorded SQL file blocks the check. Add new dated files with a single outer BEGIN/COMMIT pair and no inner transaction commands. Use only transactional SQL. Keep all jobs on the same schema search path.

An empty PostgreSQL database bootstraps on startup. For a populated database the API checks mapped columns and required migrations without performing a purchase backfill. A pre-ledger installation can start if it has the historical schema. New required scripts must be applied before deployment. The legacy score cleanup stays optional and requires a separate authorized release using the explicit `--remove-legacy-scores` flag with the upgrade command. It permanently removes historical data.

## Prepare an upgrade

1. Confirm the target database and take a restorable backup. Test the restore in isolation.
2. Compare the schema report with the release requirements. Review each SQL file and its prerequisites. Never infer successful data migration solely from the presence of a table.
3. Run `python tests/portal_stack.py` with Docker available and the test dependencies installed. The runner uses disposable PostgreSQL and Redis instances. It tests a fresh database and repeats the SQL on a fixture representing an older deployment.
4. For a release, test against a restored snapshot as well. Record the scripts applied, application revision, counts before and after, and the backup reference.

## Existing SQL scripts

| File in backend/api/migrations | Release condition | Verification |
| --- | --- | --- |
| `20261007_shared_commerce.sql` | Pause purchase writes and coordinate the portal and game cutover. | Each historical request maps to one matching purchase. Check targets, cost, expiry and unchanged balances. Stop on a UUID conflict. |
| `20261229_quest_progress.sql` | Install before switching to the Quest tables. | Confirm both Quest tables exist and rank/progress reads succeed. |
| `20261229_remove_legacy_cognitive_scores.sql` | Destructive, separate cleanup only after the cutover and explicit authorization. | Confirm all consumers have switched and a recovery copy exists. Never include this in a routine startup. |

## After the change

Run the schema check, start the API and verify `GET /api/health`. A failed initialization blocks startup. A failed database connection returns 503. Neither check proves that historical balances or purchases are correct. Verify those separately before resuming writes.

On failure keep writes paused, capture the failing statement and reconcile any later writes before restoring a tested backup. Reverting application code alone cannot recover dropped data.
