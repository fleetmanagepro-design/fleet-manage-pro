-- 0011c_load_event_dispatcher
-- A load's history records dispatcher changes (0011d). Kept in its own migration: a new enum value can only be used
-- after the transaction that adds it commits.

alter type public.load_event_kind add value if not exists 'dispatcher_change';
