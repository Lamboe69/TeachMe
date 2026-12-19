-- Baseline schema for Tutor UG (generated from the JPA entities, PostgreSQL dialect).
-- From here on, every schema change is a new V<n>__description.sql file;
-- Hibernate only validates (spring.jpa.hibernate.ddl-auto=validate).

create table availability_slot_times (
    slot_id varchar(255) not null,
    time_value varchar(255)
);

create table availability_slots (
    enabled boolean not null,
    slot_order integer,
    end_time varchar(255),
    id varchar(255) not null,
    start_time varchar(255),
    tutor_id varchar(255),
    weekday varchar(255) not null,
    primary key (id)
);

create table escrows (
    platform_fee_percent integer not null,
    amount bigint not null,
    created_at timestamp(6) with time zone not null,
    tutor_net bigint not null,
    version bigint not null,
    status varchar(20) not null check (status in ('HELD','RELEASED','REFUNDED')),
    session_id varchar(255) not null,
    student_id varchar(255) not null,
    tutor_id varchar(255) not null,
    primary key (session_id)
);

create table reviews (
    rating integer not null,
    created_at timestamp(6) with time zone not null,
    comment varchar(2000) not null,
    id varchar(255) not null,
    session_id varchar(255),
    student_id varchar(255) not null,
    tutor_id varchar(255) not null,
    primary key (id),
    constraint uk_reviews_session unique (session_id)
);

create table session_messages (
    created_at timestamp(6) with time zone not null,
    body varchar(1000) not null,
    id varchar(255) not null,
    sender_id varchar(255) not null,
    sender_name varchar(255) not null,
    session_id varchar(255) not null,
    primary key (id)
);

create table sessions (
    duration_minutes integer,
    has_review boolean not null,
    created_at timestamp(6) with time zone not null,
    disputed_at timestamp(6) with time zone,
    fee bigint,
    mutual_cancel_requested_at timestamp(6) with time zone,
    scheduled_at timestamp(6) not null,
    student_confirmed_at timestamp(6) with time zone,
    tutor_confirmed_at timestamp(6) with time zone,
    updated_at timestamp(6) with time zone not null,
    version bigint not null,
    status varchar(20) not null check (status in ('REQUESTED','ACCEPTED','COMPLETED','CANCELLED','REJECTED','DISPUTED')),
    cancellation_reason varchar(100),
    dispute_reason varchar(1000),
    dispute_resolution varchar(1000),
    message varchar(2000),
    notes varchar(2000),
    cancelled_by varchar(255),
    disputed_by varchar(255),
    id varchar(255) not null,
    mutual_cancel_requested_by varchar(255),
    review_id varchar(255),
    student_id varchar(255) not null,
    subject varchar(255) not null,
    tutor_id varchar(255) not null,
    primary key (id)
);

create table tutor_profiles (
    rating float(53),
    review_count integer not null,
    session_count integer not null,
    years_experience integer,
    hourly_rate bigint not null,
    id varchar(255) not null,
    location varchar(255),
    primary key (id)
);

create table tutor_subjects (
    subject varchar(255) not null,
    tutor_id varchar(255) not null,
    primary key (subject, tutor_id)
);

create table users (
    created_at timestamp(6) with time zone not null,
    role varchar(20) not null check (role in ('STUDENT','TUTOR','ADMIN')),
    bio varchar(1000),
    avatar_url varchar(255),
    email varchar(255) not null unique,
    full_name varchar(255) not null,
    id varchar(255) not null,
    password_hash varchar(255) not null,
    phone varchar(255),
    primary key (id)
);

create table wallet_transactions (
    amount bigint not null,
    balance_after bigint not null,
    created_at timestamp(6) with time zone not null,
    type varchar(30) not null check (type in ('TOP_UP','WITHDRAWAL','SESSION_PAYMENT','SESSION_EARNING','REFUND','CANCELLATION_PENALTY','CANCELLATION_COMPENSATION','PENALTY_DEBT','PLATFORM_FEE')),
    idempotency_key varchar(64),
    description varchar(255) not null,
    id varchar(255) not null,
    reference varchar(255),
    session_id varchar(255),
    user_id varchar(255) not null,
    primary key (id),
    constraint uk_wallet_txn_user_idempotency unique (user_id, idempotency_key)
);

create table wallets (
    accepted_cancellation_count integer not null,
    currency varchar(3) not null,
    available_balance bigint not null,
    debt_balance bigint not null,
    escrow_balance bigint not null,
    updated_at timestamp(6) with time zone not null,
    version bigint not null,
    id varchar(255) not null,
    primary key (id)
);

create index idx_reviews_tutor_created on reviews (tutor_id, created_at);
create index idx_session_messages_session_created on session_messages (session_id, created_at);
create index idx_sessions_tutor_status_time on sessions (tutor_id, status, scheduled_at);
create index idx_sessions_student on sessions (student_id);
create index idx_sessions_status_time on sessions (status, scheduled_at);
create index idx_wallet_txn_user_created on wallet_transactions (user_id, created_at);
alter table availability_slot_times add constraint fk_availability_slot_times_slot_id foreign key (slot_id) references availability_slots;
alter table availability_slots add constraint fk_availability_slots_tutor_id foreign key (tutor_id) references tutor_profiles;
alter table reviews add constraint fk_reviews_session_id foreign key (session_id) references sessions;
alter table reviews add constraint fk_reviews_student_id foreign key (student_id) references users;
alter table reviews add constraint fk_reviews_tutor_id foreign key (tutor_id) references users;
alter table session_messages add constraint fk_session_messages_session_id foreign key (session_id) references sessions;
alter table sessions add constraint fk_sessions_student_id foreign key (student_id) references users;
alter table sessions add constraint fk_sessions_tutor_id foreign key (tutor_id) references users;
alter table tutor_profiles add constraint fk_tutor_profiles_id foreign key (id) references users;
alter table tutor_subjects add constraint fk_tutor_subjects_tutor_id foreign key (tutor_id) references tutor_profiles;
alter table wallet_transactions add constraint fk_wallet_transactions_user_id foreign key (user_id) references users;
alter table wallets add constraint fk_wallets_id foreign key (id) references users;
