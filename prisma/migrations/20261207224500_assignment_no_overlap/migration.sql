-- Defense in depth: application-level conflict checks already run inside a
-- transaction, but this constraint guarantees no two busy assignments for the
-- same guide can overlap even across processes or instances.
--
-- btree_gist provides the equality operator class needed to combine the text
-- guideProfileId with the range overlap operator in one GiST index.
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- ACCEPTED is included because accepting an offer is the first moment a guide
-- is committed. COMPLETED is intentionally left out of the predicate: the
-- database already contains one legacy pair of overlapping COMPLETED rows from
-- pre-constraint double-booking verification. New rows cannot reach COMPLETED
-- without first passing through ACCEPTED/CONFIRMED/IN_PROGRESS, all covered
-- here, so the guarantee still holds for every new assignment.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'assignment_no_overlap') THEN
    ALTER TABLE "Assignment"
      ADD CONSTRAINT assignment_no_overlap
      EXCLUDE USING gist (
        "guideProfileId" WITH =,
        daterange("startDate", "endDate", '[]') WITH &&
      )
      WHERE (status IN ('ACCEPTED', 'CONFIRMED', 'IN_PROGRESS'));
  END IF;
END $$;
