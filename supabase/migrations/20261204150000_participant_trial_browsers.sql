-- Complimentary participant access for PM and Restaurant shares three browser slots.
create table manabigon_private.cbt_participant_trials (
  user_id uuid primary key references auth.users(id) on delete cascade,
  pm_product_id uuid not null references public.products(id)
);
create table manabigon_private.cbt_trial_browsers (
  user_id uuid not null references manabigon_private.cbt_participant_trials(user_id) on delete cascade,
  slot smallint not null check (slot between 1 and 3),
  token_hash bytea not null,
  label text not null,
  registered_at timestamptz not null default now(),
  primary key (user_id,slot),
  unique (user_id,token_hash)
);
revoke all on manabigon_private.cbt_participant_trials, manabigon_private.cbt_trial_browsers from public,anon,authenticated;

create function manabigon_private.cbt_trial_browser(enroll boolean default false, browser_label text default null)
returns jsonb language plpgsql volatile set search_path='' as $$
declare
  u uuid := auth.uid();
  fingerprint bytea;
  browser manabigon_private.cbt_trial_browsers;
  free_slot smallint;
  state text;
begin
  if not exists(select 1 from manabigon_private.cbt_participant_trials where user_id=u) then return null; end if;
  perform manabigon_private.cbt_assert_session();
  fingerprint := manabigon_private.cbt_device_hash();
  if enroll then
    perform 1 from manabigon_private.cbt_participant_trials where user_id=u for update;
    if not found then return null; end if;
  end if;
  select * into browser from manabigon_private.cbt_trial_browsers where user_id=u and token_hash=fingerprint;
  if not found then
    select min(i) into free_slot from generate_series(1,3) i
      where not exists(select 1 from manabigon_private.cbt_trial_browsers b where b.user_id=u and b.slot=i);
    if enroll and free_slot is not null then
      insert into manabigon_private.cbt_trial_browsers(user_id,slot,token_hash,label)
      values(u,free_slot,fingerprint,left(coalesce(nullif(trim(browser_label),''),'Browser CBT'),80))
      returning * into browser;
    end if;
  end if;
  state := case when browser.slot is not null then 'current' when free_slot is null then 'other' else 'unregistered' end;
  return jsonb_build_object('state',state,'eligible',true,'access_type','trial','registration_required',state='unregistered',
    'device_label',browser.label,'registered_at',browser.registered_at,'access_expires_at',null);
end;
$$;
revoke all on function manabigon_private.cbt_trial_browser(boolean,text) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION manabigon_private.cbt_effective_access(p_user uuid)
 RETURNS TABLE(product_id uuid, expires_at timestamp with time zone, access_type text)
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE v_user uuid := manabigon_private.cbt_assert_session();
BEGIN
  -- Hak uji admin hanya untuk akun dari sesi Auth yang sedang memanggil RPC.
  IF p_user IS DISTINCT FROM v_user THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM manabigon_private.cbt_admins a
      WHERE a.user_id=v_user AND a.is_active) THEN
    RETURN QUERY SELECT p.id,NULL::timestamptz,'admin'::text
      FROM public.products p WHERE p.kind='cbt' AND p.is_active;
  ELSIF EXISTS (select 1 from manabigon_private.cbt_participant_trials where user_id=v_user) THEN
    RETURN QUERY SELECT p.id,NULL::timestamptz,'trial'::text
      FROM manabigon_private.cbt_participant_trials t JOIN public.products p ON p.id=t.pm_product_id
      WHERE t.user_id=v_user AND p.kind='cbt' AND p.is_active;
  ELSE
    RETURN QUERY SELECT s.product_id,s.expires_at,'paid'::text
      FROM manabigon_private.cbt_eligible_subscriptions(v_user) s;
  END IF;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.cbt_device_status()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_user uuid := manabigon_private.cbt_assert_session();
  v_hash bytea;
  v_device manabigon_private.cbt_devices%ROWTYPE;
  v_expires timestamptz;
  v_state text;
  v_access_type text;
  v_count integer;
  trial jsonb;
BEGIN
  trial := manabigon_private.cbt_trial_browser();
  IF trial IS NOT NULL THEN
    RETURN trial;
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock_shared(pg_catalog.hashtextextended('manabigon:device:'||v_user::text,0));
  PERFORM manabigon_private.cbt_assert_session();
  SELECT count(*)::integer,
    CASE WHEN bool_or(s.access_type='admin') THEN 'admin' ELSE 'paid' END,
    CASE WHEN count(*) FILTER (WHERE s.expires_at IS NULL)>0 THEN NULL ELSE max(s.expires_at) END
  INTO v_count,v_access_type,v_expires FROM manabigon_private.cbt_effective_access(v_user) s;
  IF v_count=0 THEN
    RETURN jsonb_build_object('state','no_access','eligible',false,'registration_required',false,
      'device_label',NULL,'registered_at',NULL,'access_expires_at',NULL,'access_type','none');
  ELSIF v_access_type='admin' THEN
    RETURN jsonb_build_object('state','current','eligible',true,'registration_required',false,
      'device_label',NULL,'registered_at',NULL,'access_expires_at',NULL,'access_type','admin');
  END IF;
  v_hash:=manabigon_private.cbt_device_hash();
  SELECT * INTO v_device FROM manabigon_private.cbt_devices d
    WHERE d.user_id=v_user AND d.token_hash=v_hash AND d.revoked_at IS NOT NULL;
  IF FOUND THEN v_state:='revoked';
  ELSE
    SELECT * INTO v_device FROM manabigon_private.cbt_devices d
      WHERE d.user_id=v_user AND d.revoked_at IS NULL;
    IF NOT FOUND THEN v_state:='unregistered';
    ELSIF v_device.token_hash=v_hash THEN v_state:='current';
    ELSE v_state:='other'; END IF;
  END IF;
  RETURN jsonb_build_object('state',v_state,'eligible',true,
    'registration_required',v_state='unregistered','device_label',v_device.label,
    'registered_at',v_device.registered_at,'access_expires_at',v_expires,'access_type',v_access_type);
END;
$function$
;

CREATE OR REPLACE FUNCTION public.cbt_register_device(p_label text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_user uuid := manabigon_private.cbt_assert_session();
  v_hash bytea;
  v_access_type text;
  v_active bytea;
  v_label text := coalesce(nullif(btrim(p_label),''),'Browser terdaftar');
  trial jsonb;
BEGIN
  trial := manabigon_private.cbt_trial_browser(true,p_label);
  IF trial IS NOT NULL THEN
    IF trial->>'state'='other' THEN RAISE EXCEPTION 'Ketiga slot browser akun uji sudah terpakai.' USING ERRCODE='MBD02'; END IF;
    RETURN trial;
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('manabigon:device:'||v_user::text,0));
  PERFORM manabigon_private.cbt_assert_session();
  SELECT a.access_type INTO v_access_type
  FROM manabigon_private.cbt_effective_access(v_user) a LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Akses CBT tidak aktif atau sudah berakhir.' USING ERRCODE='MBD05';
  ELSIF v_access_type='admin' THEN
    RETURN public.cbt_device_status();
  END IF;
  v_hash := manabigon_private.cbt_device_hash();
  IF EXISTS (SELECT 1 FROM manabigon_private.cbt_devices d
    WHERE d.user_id=v_user AND d.token_hash=v_hash AND d.revoked_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Perangkat ini telah dicabut oleh admin.' USING ERRCODE='MBD04';
  END IF;
  SELECT d.token_hash INTO v_active FROM manabigon_private.cbt_devices d
    WHERE d.user_id=v_user AND d.revoked_at IS NULL;
  IF FOUND THEN
    IF v_active<>v_hash THEN
      RAISE EXCEPTION 'Akun CBT sudah terikat pada perangkat lain. Hubungi admin untuk mengganti perangkat.' USING ERRCODE='MBD02';
    END IF;
    RETURN public.cbt_device_status();
  END IF;
  INSERT INTO manabigon_private.cbt_devices(user_id,token_hash,label)
    VALUES(v_user,v_hash,left(v_label,80));
  INSERT INTO manabigon_private.cbt_device_audit(user_id,event,token_hash,actor)
    VALUES(v_user,'registered',v_hash,'participant');
  RETURN public.cbt_device_status();
END;
$function$
;

CREATE OR REPLACE FUNCTION manabigon_private.cbt_assert_device()
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  v_user uuid := manabigon_private.cbt_assert_session();
  v_hash bytea;
  v_access_type text;
  v_active bytea;
  trial jsonb;
BEGIN
  trial := manabigon_private.cbt_trial_browser();
  IF trial IS NOT NULL THEN
    IF trial->>'state'='unregistered' THEN RAISE EXCEPTION 'Daftarkan browser untuk akun uji.' USING ERRCODE='MBD01'; END IF;
    IF trial->>'state'<>'current' THEN RAISE EXCEPTION 'Ketiga slot browser akun uji sudah terpakai.' USING ERRCODE='MBD02'; END IF;
    RETURN;
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock_shared(pg_catalog.hashtextextended('manabigon:device:'||v_user::text,0));
  PERFORM manabigon_private.cbt_assert_session();
  SELECT a.access_type INTO v_access_type
  FROM manabigon_private.cbt_effective_access(v_user) a LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Akses CBT tidak aktif atau sudah berakhir.' USING ERRCODE='MBD05';
  ELSIF v_access_type='admin' THEN
    RETURN;
  END IF;
  v_hash := manabigon_private.cbt_device_hash();
  IF EXISTS (SELECT 1 FROM manabigon_private.cbt_devices d
    WHERE d.user_id=v_user AND d.token_hash=v_hash AND d.revoked_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Perangkat ini telah dicabut oleh admin.' USING ERRCODE='MBD04';
  END IF;
  SELECT d.token_hash INTO v_active FROM manabigon_private.cbt_devices d
  WHERE d.user_id=v_user AND d.revoked_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Daftarkan perangkat ini sebelum membuka CBT.' USING ERRCODE='MBD01';
  END IF;
  IF v_active<>v_hash THEN
    RAISE EXCEPTION 'Akun CBT sudah terikat pada perangkat lain. Hubungi admin untuk mengganti perangkat.' USING ERRCODE='MBD02';
  END IF;
END;
$function$
;

create or replace function public.restaurant_access() returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare trial jsonb;
begin
  trial := manabigon_private.cbt_trial_browser(true,'CBT Restoran');
  if trial is not null then
    return jsonb_build_object('active',trial->>'state'='current','admin',false,'trial_state',trial->>'state');
  end if;
  return (select jsonb_build_object('active',exists(select 1 from manabigon_private.restaurant_receipts where customer=auth.uid() and expires_at>now()),'admin',exists(select 1 from manabigon_private.cbt_admins where user_id=auth.uid() and is_active)));
end;
$$;

CREATE OR REPLACE FUNCTION manabigon_private.restaurant_run(p_test boolean, p_set integer, p_action text, p_id uuid, p_no integer, p_choice integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s manabigon_private.restaurant_sessions; bank jsonb; result jsonb; content jsonb; u uuid:=auth.uid();
begin
 if p_test then
  if not exists(select 1 from manabigon_private.cbt_admins where user_id=u and is_active) then raise exception 'Uji CBT hanya untuk admin aktif' using errcode='42501'; end if;
 elsif exists(select 1 from manabigon_private.cbt_participant_trials where user_id=u) then
  if (manabigon_private.cbt_trial_browser()->>'state') is distinct from 'current' then raise exception 'Gunakan browser yang terdaftar untuk akun uji.' using errcode='MBD02'; end if;
 elsif not exists(select 1 from manabigon_private.restaurant_receipts where customer=u and expires_at>now()) then raise exception 'Akun belum memiliki paket Restoran aktif'; end if;
 if p_action='start' and p_set not between 6 and 10 then raise exception 'Silakan pilih Simulasi TG2 Restoran Paket 01–05'; end if;
 select items into strict bank from manabigon_private.restaurant_sets where id=p_set;
 if p_action='start' then
  insert into manabigon_private.restaurant_sessions(customer,set_no,admin_test) values(u,p_set,p_test)
  on conflict(customer,set_no,admin_test) where not finished do update set set_no=excluded.set_no returning * into s;
 else
  select * into strict s from manabigon_private.restaurant_sessions where id=p_id and customer=u and set_no=p_set and admin_test=p_test for update;
 end if;
 if not s.finished then
  if p_action='finish' or clock_timestamp()>=s.deadline then
   update manabigon_private.restaurant_sessions set finished=true where id=s.id returning * into s;
  elsif p_action='save' then
   if p_no is null or p_no not between 1 and 55 or p_choice is null or p_choice not between 0 and 2 then raise exception 'Jawaban tidak valid';end if;
   update manabigon_private.restaurant_sessions set picks=picks||jsonb_build_object(p_no::text,p_choice) where id=s.id returning * into s;
  elsif p_action not in ('start','read') then raise exception 'Perintah tidak valid'; end if;
 end if;
 result:=jsonb_build_object('admin_test',s.admin_test,'id',s.id,'deadline',s.deadline,'finished',s.finished,'picks',s.picks);
 if s.finished then
  return result||jsonb_build_object('items',bank,'score_points',case when p_set>=6 then (select sum(case when (s.picks->>(x->>'no'))::int=(x->>'key')::int then (x->>'points')::int else 0 end) from jsonb_array_elements(bank) x) end,'correct',(select count(*) from jsonb_array_elements(bank) x where (s.picks->>(x->>'no'))::int=(x->>'key')::int));
 end if;
 if p_action<>'save' then
  select jsonb_agg(jsonb_build_object('no',x->'no','q',x->'q','opts',x->'opts','images',x->'images') order by (x->>'no')::int) into content from jsonb_array_elements(bank) x;
  result:=result||jsonb_build_object('items',content);
 end if;
 return result;
end; $function$
;

CREATE OR REPLACE FUNCTION public.restaurant_history()
 RETURNS jsonb
 LANGUAGE sql
 VOLATILE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select coalesce(jsonb_agg(to_jsonb(v) order by deadline desc),'[]'::jsonb)
 from (select id,set_no,deadline,finished from manabigon_private.restaurant_sessions where customer=auth.uid() and admin_test=false and coalesce((manabigon_private.cbt_trial_browser()->>'state')='current', exists(select 1 from manabigon_private.restaurant_receipts where customer=auth.uid() and expires_at>now())) order by deadline desc limit 20) v;
$function$
;
