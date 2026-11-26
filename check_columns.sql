-- check_invoice_columns.sql
-- Diagnose the actual column names on invoices and related tables

SELECT table_name, column_name, data_type
FROM information_schema.columns
WHERE table_name IN ('invoices', 'invoice_items', 'payments', 'services', 'visit_charges', 'drugs')
ORDER BY table_name, ordinal_position;
