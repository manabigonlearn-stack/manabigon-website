-- MANABIGON: akses uji CBT untuk admin aktif tanpa transaksi buatan.
-- Dibuat melalui Supabase CLI 3.4.0: migration new cbt_admin_test_access.
-- Prasyarat: harga/perangkat 08, panel admin, dan koreksi tipe email admin.
-- Hanya entitlement ujian/perangkat berubah. Helper langganan berbayar dan
-- seluruh RPC panel admin tetap memakai data pembayaran yang sebenarnya.
-- Tidak membuat admin, order, pembayaran, langganan, atau perangkat.

CREATE OR REPLACE FUNCTION manabigon_private.cbt_effective_access(p_user uuid)
RETURNS TABLE (product_id uuid,expires_at timestamptz,access_type text)
LANGUAGE plpgsql VOLATILE SET search_path='' AS $fn$
DECLARE v_user uuid := manabigon_private.cbt_assert_session();
BEGIN
  -- Hak uji admin hanya untuk akun dari sesi Auth yang sedang memanggil RPC.
  IF p_user IS DISTINCT FROM v_user THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM manabigon_private.cbt_admins a
      WHERE a.user_id=v_user AND a.is_active) THEN
    RETURN QUERY SELECT p.id,NULL::timestamptz,'admin'::text
      FROM public.products p WHERE p.kind='cbt' AND p.is_active;
  ELSE
    RETURN QUERY SELECT s.product_id,s.expires_at,'paid'::text
      FROM manabigon_private.cbt_eligible_subscriptions(v_user) s;
  END IF;
END;
$fn$;


CREATE OR REPLACE FUNCTION manabigon_private.cbt_has_access(p_user uuid,p_set uuid)
RETURNS boolean LANGUAGE sql VOLATILE SET search_path='' AS $fn$
  SELECT p_user IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.exam_sets e
    JOIN manabigon_private.cbt_effective_access(p_user) s ON s.product_id=e.product_id
    WHERE e.id=p_set AND e.is_active
  );
$fn$;

CREATE OR REPLACE FUNCTION manabigon_private.cbt_assert_device()
RETURNS void LANGUAGE plpgsql VOLATILE SET search_path='' AS $fn$
DECLARE
  v_user uuid := manabigon_private.cbt_assert_session();
  v_hash bytea := manabigon_private.cbt_device_hash();
  v_active bytea;
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock_shared(pg_catalog.hashtextextended('manabigon:device:'||v_user::text,0));
  PERFORM manabigon_private.cbt_assert_session();
  IF NOT EXISTS (SELECT 1 FROM manabigon_private.cbt_effective_access(v_user)) THEN
    RAISE EXCEPTION 'Akses CBT tidak aktif atau sudah berakhir.' USING ERRCODE='MBD05';
  END IF;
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
$fn$;

CREATE OR REPLACE FUNCTION public.cbt_device_status()
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE
  v_user uuid := manabigon_private.cbt_assert_session();
  v_hash bytea;
  v_device manabigon_private.cbt_devices%ROWTYPE;
  v_expires timestamptz;
  v_state text;
  v_access_type text;
  v_count integer;
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock_shared(pg_catalog.hashtextextended('manabigon:device:'||v_user::text,0));
  PERFORM manabigon_private.cbt_assert_session();
  SELECT count(*)::integer,
    CASE WHEN bool_or(s.access_type='admin') THEN 'admin' ELSE 'paid' END,
    CASE WHEN count(*) FILTER (WHERE s.expires_at IS NULL)>0 THEN NULL ELSE max(s.expires_at) END
  INTO v_count,v_access_type,v_expires FROM manabigon_private.cbt_effective_access(v_user) s;
  IF v_count=0 THEN
    RETURN jsonb_build_object('state','no_access','eligible',false,'registration_required',false,
      'device_label',NULL,'registered_at',NULL,'access_expires_at',NULL,'access_type','none');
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
$fn$;

CREATE OR REPLACE FUNCTION public.cbt_register_device(p_label text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE
  v_user uuid := manabigon_private.cbt_assert_session();
  v_hash bytea := manabigon_private.cbt_device_hash();
  v_active bytea;
  v_label text := coalesce(nullif(btrim(p_label),''),'Browser terdaftar');
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('manabigon:device:'||v_user::text,0));
  PERFORM manabigon_private.cbt_assert_session();
  IF NOT EXISTS (SELECT 1 FROM manabigon_private.cbt_effective_access(v_user)) THEN
    RAISE EXCEPTION 'Akses CBT tidak aktif atau sudah berakhir.' USING ERRCODE='MBD05';
  END IF;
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
$fn$;

-- Entitlement efektif tidak dapat dibaca/dipanggil langsung oleh browser.
REVOKE ALL ON FUNCTION manabigon_private.cbt_effective_access(uuid),
  manabigon_private.cbt_has_access(uuid,uuid),manabigon_private.cbt_assert_device()
  FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.cbt_device_status(),public.cbt_register_device(text)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.cbt_device_status(),public.cbt_register_device(text)
  TO authenticated;

NOTIFY pgrst, 'reload schema';
