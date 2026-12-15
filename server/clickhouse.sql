-- Apply in CLICKHOUSE_DATABASE using an administrative account.
-- Give the exporter INSERT on rk_event_log only. Analysts should read rk_events.
CREATE TABLE IF NOT EXISTS rk_event_log
(
    event_id FixedString(32),
    actor FixedString(64),
    name LowCardinality(String),
    created_ms UInt64,
    data String,
    event_date Date MATERIALIZED toDate(toDateTime(intDiv(created_ms, 1000), 'UTC'))
)
ENGINE = ReplacingMergeTree
PARTITION BY toYYYYMM(event_date)
ORDER BY (event_date, event_id)
TTL event_date + INTERVAL 120 DAY DELETE;

-- FINAL collapses identical retries immediately, even before background merges.
CREATE VIEW IF NOT EXISTS rk_events AS
SELECT event_id, actor, name, created_ms, data, event_date
FROM rk_event_log FINAL;
