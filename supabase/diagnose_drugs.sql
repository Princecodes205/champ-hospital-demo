-- supabase/diagnose_drugs.sql
-- Read-only diagnosis for the Stage 4 drug-pricing / stock bug.
-- Run these two queries in the Supabase SQL Editor against the live DB.

-- 1. What columns does the drugs table actually have right now?
select column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and table_name = 'drugs'
order by ordinal_position;

-- 2. What does stock_overview read from the drugs table?
--    (stock_overview is a function, so inspect its body; pg_get_viewdef is
--    kept as a fallback for databases where it was created as a view.)
select pg_get_functiondef('public.stock_overview(text,text,integer,integer)'::regprocedure) as stock_overview_body;
