-- Roda isso no SQL Editor do Supabase antes de tudo

create extension if not exists vector;

create table if not exists documentos (
  id bigserial primary key,
  fonte text not null,          -- ex: "Ata 2026-03", "Regulamento Interno"
  conteudo text not null,       -- o chunk de texto
  embedding vector(1024),       -- embedding do chunk (Voyage AI voyage-3)
  criado_em timestamp default now()
);

-- índice pra busca por similaridade rápida
create index if not exists documentos_embedding_idx
  on documentos using ivfflat (embedding vector_cosine_ops)
  with (lists = 100);

-- função de busca por similaridade (usada pelo webhook)
create or replace function match_documentos (
  query_embedding vector(1024),
  match_count int default 5
)
returns table (
  id bigint,
  fonte text,
  conteudo text,
  similarity float
)
language sql stable
as $$
  select
    id,
    fonte,
    conteudo,
    1 - (embedding <=> query_embedding) as similarity
  from documentos
  order by embedding <=> query_embedding
  limit match_count;
$$;
