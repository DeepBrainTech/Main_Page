# 账号行锁排查

统计页的最大耗时包含执行和等待时间。单凭累计值无法还原过去的阻塞会话。
排查时先按故障时间查 API 日志，再用同一时间段的 PostgreSQL 日志或现场快照核对。

| API 日志 | 含义 |
| --- | --- |
| `Slow account lock` | 从发出锁查询到成功返回至少 500 毫秒，包含数据库往返 |
| `Account lock timeout` | 获取用户行锁超时，事务回滚，普通 API 返回 503 和 `account_busy` |
| `Slow account transaction` | 从首次取得外层账号锁到 SQLAlchemy 事务结束至少 1 秒，可能包含提交后的通知耗时 |

`route` 是后端处理函数，`pg_pid` 是该连接的 PostgreSQL 进程号。
超时记录里的是等待者。连接池会复用进程号，需按时间匹配。
账号锁使用事务级 `lock_timeout`，每次锁等待最多 3 秒，保留更短的数据库设置。
它也作用于同一事务内后续写操作的锁等待，不限制整个事务的运行时间。

## 查看当前阻塞关系

在有权限的 PostgreSQL 监控会话中运行以下只读查询。结果不含 SQL 正文、用户标识或参数。

```sql
SELECT now() AS observed_at,
       w.pid AS waiting_pid,
       w.wait_event,
       now() - w.query_start AS waiting_query_age,
       p.blocking_pid,
       b.state AS blocker_state,
       now() - b.xact_start AS blocker_transaction_age,
       now() - b.state_change AS blocker_state_age
FROM pg_stat_activity AS w
CROSS JOIN LATERAL unnest(pg_blocking_pids(w.pid)) AS p(blocking_pid)
LEFT JOIN pg_stat_activity AS b ON b.pid = p.blocking_pid
WHERE w.datname = current_database() AND w.wait_event_type = 'Lock'
ORDER BY waiting_query_age DESC;
```

若阻塞者是 `idle in transaction`，检查请求是否在提交前等待外部服务或提早返回。
若阻塞者也在等待，沿进程号继续找上一层阻塞者。查询耗时并不等于等待时长。
没有结果仅表示采样时没有匹配的阻塞。不要根据旧进程号终止会话。
