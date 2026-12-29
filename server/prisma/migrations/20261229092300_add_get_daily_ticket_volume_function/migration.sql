-- Tickets created on each of the last `days` days, today included, oldest
-- first. Days are UTC dates ("2026-12-29"), the same as "createdAt", which
-- Prisma stores in UTC. Days without tickets are 0. Counts only the tickets
-- agents see, like get_ticket_stats.
CREATE OR REPLACE FUNCTION get_daily_ticket_volume(days INTEGER)
RETURNS TABLE (
  "date"    TEXT,
  "tickets" BIGINT
)
LANGUAGE sql STABLE
AS $$
  WITH day AS (
    SELECT generate_series(
      ((now() AT TIME ZONE 'UTC')::date - (days - 1))::timestamp,
      (now() AT TIME ZONE 'UTC')::date::timestamp,
      interval '1 day'
    ) AS start
  )
  SELECT
    to_char(day.start, 'YYYY-MM-DD') AS "date",
    COUNT(ticket.id)                 AS "tickets"
  FROM day
  LEFT JOIN ticket
    ON ticket."createdAt" >= day.start
   AND ticket."createdAt" <  day.start + interval '1 day'
   AND ticket.status IN ('open', 'resolved', 'closed')
  GROUP BY day.start
  ORDER BY day.start;
$$;
