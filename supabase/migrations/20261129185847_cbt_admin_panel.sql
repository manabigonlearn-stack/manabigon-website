-- MANABIGON: panel admin untuk konfirmasi pembayaran dan penggantian perangkat.
-- Dibuat melalui Supabase CLI 3.4.0: migration new cbt_admin_panel.
-- Prasyarat: migrasi harga/perangkat 08. Migration runner mengelola transaksi.
-- Tidak memasukkan akun admin, email pemilik, pembayaran, atau data peserta.
-- Provisioning cbt_admins hanya melalui koneksi database tepercaya.

CREATE TABLE IF NOT EXISTS manabigon_private.cbt_admins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  note text
);
ALTER TABLE manabigon_private.cbt_admins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE manabigon_private.cbt_admins FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE manabigon_private.cbt_admins TO service_role;

-- UUID pelaku dan penerima dipertahankan sebagai catatan kejadian, termasuk
-- jika akun tersebut kemudian dihapus. Tidak menyimpan token/session_id.
CREATE TABLE IF NOT EXISTS manabigon_private.cbt_admin_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid NOT NULL,
  target_user_id uuid NOT NULL,
  event text NOT NULL CHECK (event IN ('payment_confirmed','device_reset')),
  order_id uuid,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE UNIQUE INDEX IF NOT EXISTS cbt_admin_payment_event_once
  ON manabigon_private.cbt_admin_events(order_id) WHERE event='payment_confirmed';
CREATE INDEX IF NOT EXISTS cbt_admin_events_target_time
  ON manabigon_private.cbt_admin_events(target_user_id,created_at DESC);
ALTER TABLE manabigon_private.cbt_admin_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE manabigon_private.cbt_admin_events FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE manabigon_private.cbt_admin_events TO service_role;

CREATE OR REPLACE FUNCTION manabigon_private.cbt_assert_admin()
RETURNS uuid LANGUAGE plpgsql VOLATILE SET search_path='' AS $fn$
DECLARE v_user uuid := manabigon_private.cbt_assert_session();
BEGIN
  IF NOT EXISTS (SELECT 1 FROM manabigon_private.cbt_admins a WHERE a.user_id=v_user AND a.is_active) THEN
    RAISE EXCEPTION 'Akses admin tidak tersedia untuk akun ini.' USING ERRCODE='MBA01';
  END IF;
  RETURN v_user;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.cbt_admin_status()
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE v_user uuid := manabigon_private.cbt_assert_session();
BEGIN
  RETURN jsonb_build_object('is_admin',EXISTS (
    SELECT 1 FROM manabigon_private.cbt_admins a WHERE a.user_id=v_user AND a.is_active
  ));
END;
$fn$;

CREATE OR REPLACE FUNCTION public.cbt_admin_find_user(p_email text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE
  v_admin uuid := manabigon_private.cbt_assert_admin();
  v_count integer;
  v_user uuid;
  v_email text;
  v_confirmed boolean;
  v_active boolean;
  v_expiry timestamptz;
  v_label text;
  v_registered timestamptz;
BEGIN
  IF nullif(btrim(p_email),'') IS NULL OR char_length(btrim(p_email))>320 THEN
    RAISE EXCEPTION 'Masukkan email lengkap yang terdaftar.' USING ERRCODE='22023';
  END IF;
  SELECT count(*)::integer,(array_agg(u.id))[1] INTO v_count,v_user
    FROM auth.users u WHERE lower(u.email)=lower(btrim(p_email));
  IF v_count=0 THEN RETURN jsonb_build_object('found',false); END IF;
  IF v_count<>1 THEN
    RAISE EXCEPTION 'Email akun tidak cocok atau tidak unik. Periksa akun kembali.' USING ERRCODE='MBA03';
  END IF;
  SELECT u.email,u.email_confirmed_at IS NOT NULL INTO v_email,v_confirmed
    FROM auth.users u WHERE u.id=v_user;
  SELECT count(*)>0,
    CASE WHEN count(*) FILTER (WHERE s.expires_at IS NULL)>0 THEN NULL ELSE max(s.expires_at) END
    INTO v_active,v_expiry
  FROM manabigon_private.cbt_eligible_subscriptions(v_user) s
  WHERE s.product_id='b386f2d7-4bdd-5818-92f0-72f503fe160f';
  SELECT d.label,d.registered_at INTO v_label,v_registered
    FROM manabigon_private.cbt_devices d WHERE d.user_id=v_user AND d.revoked_at IS NULL;
  PERFORM manabigon_private.cbt_assert_admin();
  RETURN jsonb_build_object('found',true,'user_id',v_user,'email',v_email,
    'email_confirmed',v_confirmed,'access_active',v_active,'access_expires_at',v_expiry,
    'device',jsonb_build_object('bound',v_registered IS NOT NULL,'label',v_label,'registered_at',v_registered));
END;
$fn$;

CREATE OR REPLACE FUNCTION public.cbt_admin_recent_activations(p_limit integer DEFAULT 20)
RETURNS TABLE (
  order_id uuid,user_id uuid,email text,receipt_reference text,currency text,amount integer,
  confirmed_at timestamptz,starts_at timestamptz,expires_at timestamptz,access_active boolean,
  device_label text,device_registered_at timestamptz
)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE v_admin uuid := manabigon_private.cbt_assert_admin();
BEGIN
  RETURN QUERY
  SELECT c.order_id,c.user_id,u.email,c.receipt_reference,c.currency,c.amount,
    c.confirmed_at,s.starts_at,s.expires_at,
    pr.is_active AND o.status='paid' AND s.revoked_at IS NULL
      AND s.starts_at<=clock_timestamp() AND (s.expires_at IS NULL OR s.expires_at>clock_timestamp())
      AND EXISTS (SELECT 1 FROM public.payments pay WHERE pay.order_id=o.id
        AND pay.status='verified' AND pay.currency=o.currency
        AND ((o.currency='JPY' AND o.amount_yen>0 AND pay.amount_yen=o.amount_yen)
          OR (o.currency='IDR' AND o.amount_idr>0 AND pay.amount_idr=o.amount_idr))),
    d.label,d.registered_at
  FROM manabigon_private.cbt_payment_confirmations c
  JOIN auth.users u ON u.id=c.user_id
  JOIN public.orders o ON o.id=c.order_id
  JOIN public.subscriptions s ON s.id=c.subscription_id
  JOIN public.products pr ON pr.id=c.product_id
  LEFT JOIN manabigon_private.cbt_devices d ON d.user_id=c.user_id AND d.revoked_at IS NULL
  WHERE c.product_id='b386f2d7-4bdd-5818-92f0-72f503fe160f'
  ORDER BY c.confirmed_at DESC,c.order_id DESC LIMIT least(50,greatest(1,coalesce(p_limit,20)));
  PERFORM manabigon_private.cbt_assert_admin();
END;
$fn$;

CREATE OR REPLACE FUNCTION public.cbt_admin_activate(
  p_user_id uuid,p_expected_email text,p_currency text,p_amount integer,p_receipt_reference text
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE
  v_admin uuid := manabigon_private.cbt_assert_admin();
  v_email text;
  v_result jsonb;
  v_order uuid;
BEGIN
  -- UUID mengunci penerima; email yang sudah dikonfirmasi di layar harus tetap cocok.
  SELECT u.email INTO v_email FROM auth.users u WHERE u.id=p_user_id FOR SHARE;
  IF NOT FOUND OR nullif(btrim(p_expected_email),'') IS NULL OR v_email IS NULL
    OR lower(v_email) IS DISTINCT FROM lower(btrim(p_expected_email))
    OR EXISTS (SELECT 1 FROM auth.users u WHERE u.id<>p_user_id AND lower(u.email)=lower(v_email)) THEN
    RAISE EXCEPTION 'Akun atau email penerima telah berubah. Cari dan konfirmasi ulang.' USING ERRCODE='MBA03';
  END IF;
  PERFORM manabigon_private.cbt_assert_admin();
  v_result:=manabigon_private.cbt_admin_confirm_payment(v_email,p_currency,p_amount,p_receipt_reference);
  -- Bila pemeriksaan terblokir lock sementara, peran/sesi diperiksa lagi sebelum commit.
  PERFORM manabigon_private.cbt_assert_admin();
  v_order:=(v_result->>'order_id')::uuid;
  IF NOT EXISTS (SELECT 1 FROM public.orders o WHERE o.id=v_order AND o.user_id=p_user_id)
    OR NOT EXISTS (SELECT 1 FROM public.subscriptions s
      WHERE s.id=(v_result->>'subscription_id')::uuid AND s.user_id=p_user_id AND s.order_id=v_order) THEN
    RAISE EXCEPTION 'Penerima transaksi berubah. Seluruh perubahan dibatalkan.' USING ERRCODE='MBA03';
  END IF;
  IF NOT (v_result->>'already_confirmed')::boolean THEN
    INSERT INTO manabigon_private.cbt_admin_events(actor_user_id,target_user_id,event,order_id,details)
    VALUES(v_admin,p_user_id,'payment_confirmed',v_order,jsonb_build_object(
      'currency',v_result->>'currency','amount',(v_result->>'amount')::integer,
      'receipt_reference',btrim(p_receipt_reference),
      'subscription_id',v_result->>'subscription_id','starts_at',v_result->>'starts_at','expires_at',v_result->>'expires_at'
    ));
  END IF;
  RETURN v_result||jsonb_build_object('user_id',p_user_id,'email',v_email,'receipt_reference',btrim(p_receipt_reference));
END;
$fn$;

CREATE OR REPLACE FUNCTION public.cbt_admin_reset(
  p_user_id uuid,p_expected_email text,p_expected_registered_at timestamptz,p_reason text
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE
  v_admin uuid := manabigon_private.cbt_assert_admin();
  v_email text;
  v_registered timestamptz;
  v_label text;
  v_result jsonb;
BEGIN
  SELECT u.email INTO v_email FROM auth.users u WHERE u.id=p_user_id FOR SHARE;
  IF NOT FOUND OR nullif(btrim(p_expected_email),'') IS NULL OR v_email IS NULL
    OR lower(v_email) IS DISTINCT FROM lower(btrim(p_expected_email))
    OR EXISTS (SELECT 1 FROM auth.users u WHERE u.id<>p_user_id AND lower(u.email)=lower(v_email)) THEN
    RAISE EXCEPTION 'Akun atau email penerima telah berubah. Cari dan konfirmasi ulang.' USING ERRCODE='MBA03';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('manabigon:device:'||p_user_id::text,0));
  PERFORM manabigon_private.cbt_assert_admin();
  SELECT d.registered_at,d.label INTO v_registered,v_label FROM manabigon_private.cbt_devices d
    WHERE d.user_id=p_user_id AND d.revoked_at IS NULL FOR UPDATE;
  IF NOT FOUND OR p_expected_registered_at IS NULL OR v_registered<>p_expected_registered_at THEN
    RAISE EXCEPTION 'Perangkat terdaftar telah berubah. Muat ulang dan konfirmasi perangkat yang sekarang.' USING ERRCODE='MBA04';
  END IF;
  v_result:=manabigon_private.cbt_admin_reset_device(v_email,p_reason);
  PERFORM manabigon_private.cbt_assert_admin();
  IF NOT (v_result->>'reset')::boolean OR EXISTS (
    SELECT 1 FROM manabigon_private.cbt_devices d WHERE d.user_id=p_user_id AND d.revoked_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Perangkat penerima berubah. Seluruh perubahan dibatalkan.' USING ERRCODE='MBA04';
  END IF;
  INSERT INTO manabigon_private.cbt_admin_events(actor_user_id,target_user_id,event,details)
  VALUES(v_admin,p_user_id,'device_reset',jsonb_build_object(
    'registered_at',v_registered,'device_label',v_label,'reason',btrim(p_reason)
  ));
  RETURN jsonb_build_object('reset',true,'registration_required',true,'user_id',p_user_id,'email',v_email);
END;
$fn$;

REVOKE ALL ON SCHEMA manabigon_private FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION manabigon_private.cbt_assert_admin() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.cbt_admin_status(),public.cbt_admin_find_user(text),
  public.cbt_admin_recent_activations(integer),public.cbt_admin_activate(uuid,text,text,integer,text),
  public.cbt_admin_reset(uuid,text,timestamptz,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.cbt_admin_status(),public.cbt_admin_find_user(text),
  public.cbt_admin_recent_activations(integer),public.cbt_admin_activate(uuid,text,text,integer,text),
  public.cbt_admin_reset(uuid,text,timestamptz,text) TO authenticated;

NOTIFY pgrst, 'reload schema';
