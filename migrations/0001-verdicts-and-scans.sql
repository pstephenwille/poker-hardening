create table verdicts (
  question_fingerprint text primary key,
  judge_model text not null,
  answer jsonb not null,
  judged_at timestamptz not null default now()
);

create table scans (
  id bigint generated always as identity primary key,
  codebase text not null,
  commit_sha text,
  has_uncommitted_changes boolean,
  judge_model text not null,
  started_at timestamptz not null,
  report_path text not null,
  check ((commit_sha is null) = (has_uncommitted_changes is null))
);

create index scans_by_codebase on scans (codebase, started_at);

create table scan_results (
  scan_id bigint not null references scans (id) on delete cascade,
  fingerprint text not null,
  kind text not null,
  outcome text not null check (outcome in ('finding', 'cleared', 'unjudged')),
  severity text check (severity in ('low', 'medium', 'high', 'critical')),
  file text not null,
  line integer not null,
  is_reused boolean not null,
  primary key (scan_id, fingerprint),
  check ((outcome = 'finding') = (severity is not null))
);
