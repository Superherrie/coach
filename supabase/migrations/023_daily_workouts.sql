-- Daily routines: library workouts to do every day (e.g. a physio programme). Shown on Today with a tick once done
-- (tr_workout_log), without taking an am/pm plan slot or going to Garmin.
alter table tr_settings add column if not exists daily_workouts text[] not null default '{}';
