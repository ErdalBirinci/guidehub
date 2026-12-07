-- The partial exclusion constraint covers ACCEPTED/CONFIRMED/IN_PROGRESS but not
-- COMPLETED, because two legacy COMPLETED rows already overlap. This trigger
-- closes the gap: a new or updated busy assignment may not overlap ANY busy
-- assignment, including a COMPLETED one, without rewriting historical rows.
CREATE OR REPLACE FUNCTION "assignment_overlap_guard"() RETURNS trigger AS $$
BEGIN
  IF NEW."status" IN ('ACCEPTED', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED') THEN
    IF EXISTS (
      SELECT 1
      FROM "Assignment" other
      WHERE other."guideProfileId" = NEW."guideProfileId"
        AND other."id" <> NEW."id"
        AND other."status" IN ('ACCEPTED', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED')
        AND daterange(other."startDate", other."endDate", '[]')
            && daterange(NEW."startDate", NEW."endDate", '[]')
    ) THEN
      RAISE EXCEPTION 'assignment_overlap: guide % already has a busy assignment in this range', NEW."guideProfileId"
        USING ERRCODE = '23P01';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS "assignment_overlap_guard" ON "Assignment";
CREATE TRIGGER "assignment_overlap_guard"
BEFORE INSERT OR UPDATE OF "guideProfileId", "startDate", "endDate", "status"
ON "Assignment"
FOR EACH ROW
EXECUTE FUNCTION "assignment_overlap_guard"();
