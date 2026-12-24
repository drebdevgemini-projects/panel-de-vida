-- Spec 003 · Estudio bíblico
-- Protección de contenido a nivel de base de datos: los enlaces guardados en
-- temas y secciones deben ser URLs http(s) de dominios oficiales de jw.org.

begin;

create function public.study_links_are_official(p_links jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_link jsonb;
  v_url text;
  v_label text;
begin
  if p_links is null or jsonb_typeof(p_links) <> 'array' then
    return false;
  end if;

  if jsonb_array_length(p_links) > 8 then
    return false;
  end if;

  for v_link in
    select elem from jsonb_array_elements(p_links) as t(elem)
  loop
    if jsonb_typeof(v_link) <> 'object' then
      return false;
    end if;

    v_url := btrim(coalesce(v_link->>'url', ''));
    v_label := coalesce(v_link->>'label', '');

    if char_length(v_url) = 0 or char_length(v_url) > 2048 then
      return false;
    end if;

    if v_url !~* '^https?://([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)*jw\.org(:[0-9]+)?([/?#].*)?$' then
      return false;
    end if;

    if char_length(v_label) > 80 then
      return false;
    end if;
  end loop;

  return true;
end;
$$;

alter table public.study_topics
  add constraint study_topics_links_official
  check (public.study_links_are_official(links));

alter table public.study_session_sections
  add constraint study_session_sections_links_official
  check (public.study_links_are_official(links));

commit;
