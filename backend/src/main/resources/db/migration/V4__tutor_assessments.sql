-- Tutor assessments: uploaded lecture notes, a timed quiz written from them, the marks, and the units each tutor has passed.
-- Written to run unchanged on PostgreSQL and on H2 in PostgreSQL mode.
create table assessments (
    id varchar(255) not null,
    tutor_id varchar(255) not null,
    unit varchar(120) not null,
    status varchar(20) not null check (status in
        ('PREPARING','READY','IN_PROGRESS','SUBMITTED','PASSED','FAILED','DISCARDED')),
    created_at timestamp(6) with time zone not null,
    started_at timestamp(6) with time zone,
    expires_at timestamp(6) with time zone,
    finished_at timestamp(6) with time zone,
    marking_started_at timestamp(6) with time zone,
    score integer,
    tab_switches integer not null,
    pastes integer not null,
    simulated boolean not null,
    quiz_json varchar(30000),
    answers_json varchar(30000),
    marks_json varchar(30000),
    primary key (id),
    constraint fk_assessments_tutor foreign key (tutor_id) references users
);
create index idx_assessments_tutor_created on assessments (tutor_id, created_at);

-- The lecture notes each quiz was written from.
create table assessment_documents (
    id varchar(255) not null,
    assessment_id varchar(255) not null,
    file_name varchar(255) not null,
    content_type varchar(100) not null,
    size_bytes bigint not null,
    primary key (id),
    constraint fk_assessment_documents_assessment foreign key (assessment_id) references assessments
);
create index idx_assessment_documents_assessment on assessment_documents (assessment_id);

-- Files are stored in pieces because H2 limits a binary column to 1 MB.
create table assessment_document_chunks (
    document_id varchar(255) not null,
    chunk_order integer not null,
    data bytea not null,
    primary key (document_id, chunk_order),
    constraint fk_assessment_document_chunks_document foreign key (document_id) references assessment_documents
);

-- Units a tutor has passed. Students see a unit only once an admin approved it.
create table tutor_assessed_units (
    tutor_id varchar(255) not null,
    unit varchar(120) not null,
    score integer not null,
    passed_at timestamp(6) with time zone not null,
    approved boolean not null,
    primary key (tutor_id, unit),
    constraint fk_tutor_assessed_units_tutor foreign key (tutor_id) references tutor_profiles
);
