-- AlterTable
ALTER TABLE "ticket" ADD COLUMN     "resolvedAt" TIMESTAMP(3);

-- Tickets resolved before this column existed: their last change is the best
-- guess at when that happened.
UPDATE "ticket" SET "resolvedAt" = "updatedAt" WHERE status = 'resolved';

-- Keeps "resolvedAt" in step with the status, whatever changes it (an agent,
-- the AI worker, a script):
--   * becomes resolved -> the current time, unless the write sets
--     "resolvedAt" itself (the seed scripts do, to backdate sample tickets)
--   * reopened (back to new, processing or open) -> cleared
--   * resolved -> closed -> kept, so it still says when it was resolved
-- In UTC, like every timestamp Prisma writes: the column has no time zone.
CREATE OR REPLACE FUNCTION ticket_set_resolved_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status = 'resolved' THEN
    IF TG_OP = 'INSERT' THEN
      NEW."resolvedAt" := COALESCE(NEW."resolvedAt", now() AT TIME ZONE 'UTC');
    ELSIF OLD.status IS DISTINCT FROM 'resolved'
      AND NEW."resolvedAt" IS NOT DISTINCT FROM OLD."resolvedAt" THEN
      NEW."resolvedAt" := now() AT TIME ZONE 'UTC';
    END IF;
  ELSIF NEW.status IN ('new', 'processing', 'open') THEN
    NEW."resolvedAt" := NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER ticket_set_resolved_at
BEFORE INSERT OR UPDATE OF status ON "ticket"
FOR EACH ROW
EXECUTE FUNCTION ticket_set_resolved_at();

-- The dashboard's average now measures up to "resolvedAt", not the ticket's
-- last change. Otherwise the same as before.
CREATE OR REPLACE FUNCTION get_ticket_stats(ai_agent_id TEXT)
RETURNS TABLE (
  "totalTickets"      BIGINT,
  "openTickets"       BIGINT,
  "resolvedByAI"      BIGINT,
  "aiResolutionRate"  DOUBLE PRECISION,
  "avgResolutionTime" DOUBLE PRECISION
)
LANGUAGE sql STABLE
AS $$
  WITH counts AS (
    SELECT
      COUNT(*) FILTER (WHERE status IN ('open', 'resolved', 'closed'))               AS total_tickets,
      COUNT(*) FILTER (WHERE status = 'open')                                       AS open_tickets,
      COUNT(*) FILTER (WHERE status = 'resolved' AND "assignedToId" = ai_agent_id)  AS resolved_by_ai,
      COUNT(*) FILTER (WHERE status = 'resolved')                                   AS total_resolved,
      AVG(EXTRACT(EPOCH FROM ("resolvedAt" - "createdAt"))) FILTER (WHERE status = 'resolved') AS avg_resolution
    FROM ticket
  )
  SELECT
    total_tickets  AS "totalTickets",
    open_tickets   AS "openTickets",
    resolved_by_ai AS "resolvedByAI",
    CASE
      WHEN total_resolved > 0
      THEN ROUND((resolved_by_ai::DOUBLE PRECISION / total_resolved * 100)::NUMERIC, 1)::DOUBLE PRECISION
      ELSE 0
    END            AS "aiResolutionRate",
    COALESCE(ROUND(avg_resolution::NUMERIC), 0)::DOUBLE PRECISION AS "avgResolutionTime"
  FROM counts;
$$;
