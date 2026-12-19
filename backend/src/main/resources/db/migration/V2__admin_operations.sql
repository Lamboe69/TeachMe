-- Admin console v2: suspensions, tutor verification/featuring, review moderation,
-- announcements, an audit trail, runtime platform settings and wallet adjustments.
-- Written to run unchanged on PostgreSQL and on H2 in PostgreSQL mode.

-- ── users: suspension ────────────────────────────────────────────────────────
alter table users add column suspended boolean default false not null;
alter table users add column suspended_reason varchar(500);
alter table users add column suspended_at timestamp(6) with time zone;

-- ── tutor_profiles: trust badges ─────────────────────────────────────────────
alter table tutor_profiles add column verified boolean default false not null;
alter table tutor_profiles add column featured boolean default false not null;

-- ── reviews: moderation ──────────────────────────────────────────────────────
alter table reviews add column hidden boolean default false not null;
alter table reviews add column hidden_reason varchar(500);

-- ── sessions: admin cancellations carry a free-text reason (up to 500 chars) ─
alter table sessions alter column cancellation_reason set data type varchar(500);

-- ── wallet_transactions: allow the ADJUSTMENT type ───────────────────────────
-- The baseline check constraint is unnamed (PostgreSQL and H2 generate
-- different names), so the column is rebuilt: dropping a column drops its
-- single-column check on both databases. The new constraint is named.
alter table wallet_transactions add column txn_type varchar(30);
update wallet_transactions set txn_type = type;
alter table wallet_transactions drop column type;
alter table wallet_transactions rename column txn_type to type;
alter table wallet_transactions alter column type set not null;
alter table wallet_transactions add constraint ck_wallet_transactions_type check (type in (
    'TOP_UP','WITHDRAWAL','SESSION_PAYMENT','SESSION_EARNING','REFUND','CANCELLATION_PENALTY',
    'CANCELLATION_COMPENSATION','PENALTY_DEBT','PLATFORM_FEE','ADJUSTMENT'));

-- ── admin audit log ──────────────────────────────────────────────────────────
-- No foreign keys on purpose: the trail must outlive whatever it describes.
create table admin_audit_log (
    id varchar(255) not null,
    action varchar(40) not null,
    admin_id varchar(255) not null,
    admin_name varchar(255) not null,
    target_type varchar(20) not null,
    target_id varchar(255),
    target_label varchar(255),
    details varchar(1000),
    created_at timestamp(6) with time zone not null,
    primary key (id)
);
create index idx_admin_audit_log_created on admin_audit_log (created_at);

-- ── announcements ────────────────────────────────────────────────────────────
create table announcements (
    id varchar(255) not null,
    title varchar(120) not null,
    body varchar(1000) not null,
    audience varchar(20) not null check (audience in ('ALL','STUDENTS','TUTORS')),
    tone varchar(20) not null check (tone in ('INFO','SUCCESS','WARNING')),
    active boolean not null,
    created_at timestamp(6) with time zone not null,
    expires_at timestamp(6) with time zone,
    created_by_id varchar(255),
    created_by_name varchar(255),
    primary key (id)
);
create index idx_announcements_active_created on announcements (active, created_at);

-- ── platform settings (key/value) ────────────────────────────────────────────
create table platform_settings (
    setting_key varchar(100) not null,
    setting_value varchar(255) not null,
    updated_at timestamp(6) with time zone not null,
    updated_by varchar(255),
    primary key (setting_key)
);
