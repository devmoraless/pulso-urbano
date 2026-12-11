-- Pulso Urbano — schema (hackathon: RLS abierta)
create extension if not exists pgcrypto;

create table if not exists edificios (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique,
  direccion text,
  lat double precision not null,
  lng double precision not null,
  frecuencia_base double precision,
  created_at timestamptz default now()
);

create table if not exists analisis (
  id uuid primary key default gen_random_uuid(),
  edificio_id uuid references edificios(id) on delete set null,
  frecuencia double precision not null,
  amplitud double precision,
  fps double precision,
  duracion double precision,
  lat double precision,
  lng double precision,
  video_url text,
  es_base boolean default false,
  riesgo text default 'pendiente', -- pendiente | verde | amarillo | rojo
  cambio_pct double precision,
  diagnostico text,
  autor text,
  created_at timestamptz default now()
);

alter table edificios enable row level security;
alter table analisis enable row level security;

drop policy if exists "edificios abierto" on edificios;
create policy "edificios abierto" on edificios for all using (true) with check (true);
drop policy if exists "analisis abierto" on analisis;
create policy "analisis abierto" on analisis for all using (true) with check (true);

-- Realtime
do $$ begin
  alter publication supabase_realtime add table analisis;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table edificios;
exception when duplicate_object then null; end $$;

-- Storage bucket público para videos
insert into storage.buckets (id, name, public)
values ('videos', 'videos', true)
on conflict (id) do update set public = true;

drop policy if exists "videos lectura" on storage.objects;
create policy "videos lectura" on storage.objects for select using (bucket_id = 'videos');
drop policy if exists "videos subida" on storage.objects;
create policy "videos subida" on storage.objects for insert with check (bucket_id = 'videos');

-- 4 edificios simulados en CDMX
insert into edificios (nombre, direccion, lat, lng, frecuencia_base) values
  ('Torre Álvaro Obregón 286', 'Álvaro Obregón 286, Roma Nte.', 19.4166, -99.1630, null),
  ('Multifamiliar Tlalpan', 'Calz. de Tlalpan 1250, Portales', 19.3700, -99.1420, 2.40),
  ('Edificio Medellín 176', 'Medellín 176, Roma Sur', 19.4085, -99.1640, 3.10),
  ('Utel Hub (demo)', 'Barranca del Muerto 261', 19.3640, -99.1840, null)
on conflict (nombre) do nothing;

-- Grants (proyectos nuevos ya no los dan por defecto)
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on table public.edificios, public.analisis to anon, authenticated, service_role;
