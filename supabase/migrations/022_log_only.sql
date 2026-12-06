-- Log-only mode per user: just record sessions and meals — no plan, coach reviews, proposals or suggestions.
-- The app hides Plan / Coach and every target or suggestion; tr-coach skips these users (no daily or weekly review).
alter table tr_settings add column if not exists log_only boolean not null default false;
