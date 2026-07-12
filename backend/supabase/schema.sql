create extension if not exists pgcrypto;

create table if not exists users (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    email text unique not null,
    password_hash text not null,
    role text not null default 'user',
    is_active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint users_role_check check (role in ('user', 'admin'))
);

create table if not exists company_files (
    id uuid primary key default gen_random_uuid(),
    original_filename text not null,
    stored_filename text,
    file_path text not null,
    file_type text not null,
    mime_type text,
    size_bytes bigint not null default 0,
    uploaded_by uuid references users(id) on delete set null,
    extracted_text text,
    status text not null default 'uploaded',
    is_loaded boolean not null default false,
    token_count integer not null default 0,
    character_count integer not null default 0,
    checksum text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint company_files_status_check check (status in ('uploaded','processing','processed','loaded','error')),
    constraint company_files_type_check check (file_type in ('pdf','txt','md','docx','json','csv','code'))
);

create table if not exists chat_sessions (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    title text not null default 'New Chat',
    status text not null default 'active',
    total_input_tokens integer not null default 0,
    total_output_tokens integer not null default 0,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    last_active_at timestamptz not null default now(),
    constraint chat_sessions_status_check check (status in ('active','archived','deleted'))
);

create table if not exists password_reset_tokens (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    token_hash text unique not null,
    expires_at timestamptz not null,
    used_at timestamptz,
    created_at timestamptz not null default now()
);

create table if not exists chat_messages (
    id uuid primary key default gen_random_uuid(),
    session_id uuid not null references chat_sessions(id) on delete cascade,
    role text not null,
    content text not null,
    input_tokens integer not null default 0,
    output_tokens integer not null default 0,
    total_tokens integer not null default 0,
    latency_ms integer,
    model_name text default 'Qwen2.5-7B-Instruct',
    created_at timestamptz not null default now(),
    constraint chat_messages_role_check check (role in ('user','assistant','system'))
);

create table if not exists session_context_files (
    id uuid primary key default gen_random_uuid(),
    session_id uuid not null references chat_sessions(id) on delete cascade,
    file_id uuid not null references company_files(id) on delete cascade,
    is_selected boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique(session_id, file_id)
);

create table if not exists system_metrics (
    id uuid primary key default gen_random_uuid(),
    gpu_name text,
    total_vram_gb numeric(8, 2),
    used_vram_gb numeric(8, 2),
    free_vram_gb numeric(8, 2),
    model_memory_gb numeric(8, 2),
    kv_cache_memory_gb numeric(8, 2),
    active_sessions integer not null default 0,
    loaded_files_count integer not null default 0,
    loaded_context_tokens integer not null default 0,
    max_context_tokens integer not null default 131072,
    prefix_cache_hit_rate numeric(5, 2),
    tokens_per_second numeric(8, 2),
    average_latency_ms integer,
    requests_per_minute integer default 0,
    created_at timestamptz not null default now()
);

create index if not exists idx_chat_sessions_user_updated on chat_sessions(user_id, updated_at desc);
create index if not exists idx_chat_messages_session_created on chat_messages(session_id, created_at);
create index if not exists idx_session_context_files_session on session_context_files(session_id);
create index if not exists idx_session_context_files_file_selected on session_context_files(file_id, is_selected);
create index if not exists idx_company_files_loaded on company_files(is_loaded);
create index if not exists idx_password_reset_tokens_hash on password_reset_tokens(token_hash);

create or replace view company_file_usage as
select
    f.id,
    f.original_filename,
    f.is_loaded,
    f.token_count,
    count(scf.id) filter (where scf.is_selected = true) as usage_count
from company_files f
left join session_context_files scf on f.id = scf.file_id
group by f.id, f.original_filename, f.is_loaded, f.token_count;

-- Local demo credentials after running backend/scripts/create_demo_user.py:
-- email: user@company.com
-- password: demo
