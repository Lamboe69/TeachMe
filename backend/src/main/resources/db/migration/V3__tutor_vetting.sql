-- Tutor vetting: the last "changes requested" note an admin sent a tutor.
-- Written to run unchanged on PostgreSQL and on H2 in PostgreSQL mode.
alter table tutor_profiles add column vetting_note varchar(500);
alter table tutor_profiles add column vetting_note_at timestamp(6) with time zone;
