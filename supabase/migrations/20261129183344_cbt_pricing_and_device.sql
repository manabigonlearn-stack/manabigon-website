-- MANABIGON 08: harga JPY/IDR, akses 12 bulan kalender, dan satu browser terdaftar.
-- Dibuat dengan Supabase CLI 3.4.0: migration new cbt_pricing_and_device.
-- Prasyarat: Database 05 + impor soal 06. Migration runner mengelola transaksi.
-- Tidak membuat order, pembayaran, langganan, atau pengikatan perangkat nyata.

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS price_idr integer CHECK (price_idr >= 0),
  ADD COLUMN IF NOT EXISTS access_months integer CHECK (access_months > 0),
  ADD COLUMN IF NOT EXISTS max_devices integer CHECK (max_devices = 1);

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'JPY',
  ADD COLUMN IF NOT EXISTS amount_idr integer,
  ALTER COLUMN amount_yen DROP NOT NULL;
ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'JPY',
  ADD COLUMN IF NOT EXISTS amount_idr integer,
  ALTER COLUMN amount_yen DROP NOT NULL;

DO $constraints$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint
      WHERE conrelid='public.orders'::regclass AND conname='orders_currency_amount_check') THEN
    ALTER TABLE public.orders ADD CONSTRAINT orders_currency_amount_check CHECK (
      (currency='JPY' AND amount_yen IS NOT NULL AND amount_yen>=0 AND amount_idr IS NULL)
      OR (currency='IDR' AND amount_idr IS NOT NULL AND amount_idr>=0 AND amount_yen IS NULL)
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint
      WHERE conrelid='public.payments'::regclass AND conname='payments_currency_amount_check') THEN
    ALTER TABLE public.payments ADD CONSTRAINT payments_currency_amount_check CHECK (
      (currency='JPY' AND amount_yen IS NOT NULL AND amount_yen>=0 AND amount_idr IS NULL)
      OR (currency='IDR' AND amount_idr IS NOT NULL AND amount_idr>=0 AND amount_yen IS NULL)
    );
  END IF;
END;
$constraints$;

DO $configure_product$
BEGIN
  UPDATE public.products
  SET price_yen=8000, price_idr=800000, access_days=NULL, access_months=12,
      max_devices=1, is_active=true
  WHERE id='b386f2d7-4bdd-5818-92f0-72f503fe160f' AND kind='cbt';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Produk CBT Paket 01 belum tersedia. Jalankan impor 06 dahulu.';
  END IF;
END;
$configure_product$;

CREATE TABLE IF NOT EXISTS manabigon_private.cbt_devices (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  token_hash bytea NOT NULL CHECK (octet_length(token_hash)=32),
  label text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 80),
  registered_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  revoked_at timestamptz,
  PRIMARY KEY (user_id,token_hash)
);
CREATE UNIQUE INDEX IF NOT EXISTS cbt_one_active_device_per_user
  ON manabigon_private.cbt_devices(user_id) WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS manabigon_private.cbt_device_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event text NOT NULL CHECK (event IN ('registered','admin_reset')),
  token_hash bytea NOT NULL CHECK (octet_length(token_hash)=32),
  reason text,
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS cbt_device_audit_user_time
  ON manabigon_private.cbt_device_audit(user_id,created_at DESC);

CREATE TABLE IF NOT EXISTS manabigon_private.cbt_payment_confirmations (
  receipt_reference text PRIMARY KEY CHECK (char_length(receipt_reference) BETWEEN 1 AND 160),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id),
  currency text NOT NULL CHECK (currency IN ('JPY','IDR')),
  amount integer NOT NULL CHECK (amount>0),
  order_id uuid NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  subscription_id uuid NOT NULL UNIQUE REFERENCES public.subscriptions(id) ON DELETE CASCADE,
  confirmed_at timestamptz NOT NULL,
  actor text NOT NULL
);

ALTER TABLE manabigon_private.cbt_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE manabigon_private.cbt_device_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE manabigon_private.cbt_payment_confirmations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE manabigon_private.cbt_devices, manabigon_private.cbt_device_audit,
  manabigon_private.cbt_payment_confirmations FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE manabigon_private.cbt_devices,
  manabigon_private.cbt_device_audit,manabigon_private.cbt_payment_confirmations TO service_role;

-- Riwayat/nilai CBT juga wajib melalui RPC yang memeriksa perangkat.
REVOKE SELECT ON TABLE public.exam_attempts FROM PUBLIC,anon,authenticated;

-- Bootstrap akses berbayar sengaja terpisah dari pemeriksaan perangkat.
CREATE OR REPLACE FUNCTION manabigon_private.cbt_eligible_subscriptions(p_user uuid)
RETURNS TABLE (product_id uuid,expires_at timestamptz)
LANGUAGE sql VOLATILE SET search_path='' AS $fn$
  SELECT s.product_id,s.expires_at
  FROM public.subscriptions s
  JOIN public.products pr ON pr.id=s.product_id
  JOIN public.orders o ON o.id=s.order_id AND o.user_id=s.user_id AND o.product_id=s.product_id
  WHERE p_user IS NOT NULL AND s.user_id=p_user AND pr.kind='cbt' AND pr.is_active
    AND s.revoked_at IS NULL AND s.starts_at<=clock_timestamp()
    AND (s.expires_at IS NULL OR s.expires_at>clock_timestamp())
    AND o.status='paid'
    AND EXISTS (
      SELECT 1 FROM public.payments pay
      WHERE pay.order_id=o.id AND pay.status='verified' AND pay.currency=o.currency
        AND ((o.currency='JPY' AND o.amount_yen>0 AND pay.amount_yen=o.amount_yen)
          OR (o.currency='IDR' AND o.amount_idr>0 AND pay.amount_idr=o.amount_idr))
    );
$fn$;

CREATE OR REPLACE FUNCTION manabigon_private.cbt_has_access(p_user uuid,p_set uuid)
RETURNS boolean LANGUAGE sql VOLATILE SET search_path='' AS $fn$
  SELECT p_user IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.exam_sets e
    JOIN manabigon_private.cbt_eligible_subscriptions(p_user) s ON s.product_id=e.product_id
    WHERE e.id=p_set AND e.is_active
  );
$fn$;

-- Session_id diambil dari JWT yang telah diverifikasi oleh Supabase/PostgREST.
-- Keberadaan sesi diperiksa ulang agar JWT lama tidak membuka CBT setelah logout.
CREATE OR REPLACE FUNCTION manabigon_private.cbt_assert_session()
RETURNS uuid LANGUAGE plpgsql VOLATILE SET search_path='' AS $fn$
DECLARE
  v_user uuid := auth.uid();
  v_claims jsonb := auth.jwt();
  v_session_text text;
BEGIN
  v_session_text := v_claims->>'session_id';
  IF v_user IS NULL OR (v_claims->>'sub') IS DISTINCT FROM v_user::text
     OR v_session_text IS NULL
     OR v_session_text !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
    RAISE EXCEPTION 'Sesi masuk tidak aktif. Silakan masuk kembali.' USING ERRCODE='MBD03';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.sessions s WHERE s.id=v_session_text::uuid AND s.user_id=v_user
    AND (s.not_after IS NULL OR s.not_after>clock_timestamp())) THEN
    RAISE EXCEPTION 'Sesi masuk tidak aktif. Silakan masuk kembali.' USING ERRCODE='MBD03';
  END IF;
  RETURN v_user;
END;
$fn$;

CREATE OR REPLACE FUNCTION manabigon_private.cbt_device_hash()
RETURNS bytea LANGUAGE plpgsql VOLATILE SET search_path='' AS $fn$
DECLARE v_token text;
BEGIN
  v_token := coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb->>'x-manabigon-device';
  IF v_token IS NULL OR v_token !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Token perangkat tidak tersedia. Aktifkan penyimpanan browser.' USING ERRCODE='MBD00';
  END IF;
  RETURN pg_catalog.sha256(pg_catalog.convert_to(v_token,'UTF8'));
END;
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
BEGIN
  IF NOT EXISTS (SELECT 1 FROM manabigon_private.cbt_eligible_subscriptions(v_user)) THEN
    RETURN jsonb_build_object('state','no_access','eligible',false,'registration_required',false,
      'device_label',NULL,'registered_at',NULL,'access_expires_at',NULL);
  END IF;
  v_hash := manabigon_private.cbt_device_hash();
  PERFORM pg_catalog.pg_advisory_xact_lock_shared(pg_catalog.hashtextextended('manabigon:device:'||v_user::text,0));
  PERFORM manabigon_private.cbt_assert_session();
  SELECT CASE WHEN count(*) FILTER (WHERE s.expires_at IS NULL)>0 THEN NULL ELSE max(s.expires_at) END
    INTO v_expires FROM manabigon_private.cbt_eligible_subscriptions(v_user) s;
  SELECT * INTO v_device FROM manabigon_private.cbt_devices d
    WHERE d.user_id=v_user AND d.token_hash=v_hash AND d.revoked_at IS NOT NULL;
  IF FOUND THEN v_state := 'revoked';
  ELSE
    SELECT * INTO v_device FROM manabigon_private.cbt_devices d
      WHERE d.user_id=v_user AND d.revoked_at IS NULL;
    IF NOT FOUND THEN v_state := 'unregistered';
    ELSIF v_device.token_hash=v_hash THEN v_state := 'current';
    ELSE v_state := 'other'; END IF;
  END IF;
  RETURN jsonb_build_object('state',v_state,'eligible',true,
    'registration_required',v_state='unregistered','device_label',v_device.label,
    'registered_at',v_device.registered_at,'access_expires_at',v_expires);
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
  IF NOT EXISTS (SELECT 1 FROM manabigon_private.cbt_eligible_subscriptions(v_user)) THEN
    RAISE EXCEPTION 'Paket CBT belum aktif atau sudah berakhir.' USING ERRCODE='MBD05';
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

-- Hanya administrator yang sudah memeriksa pembayaran boleh memanggil helper ini.
-- Tidak ada frontend yang dapat memverifikasi pembayaran atau mengaktifkan dirinya.
CREATE OR REPLACE FUNCTION manabigon_private.cbt_admin_confirm_payment(
  p_email text,p_currency text,p_amount integer,p_receipt_reference text
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE
  v_user uuid;
  v_product public.products%ROWTYPE;
  v_receipt manabigon_private.cbt_payment_confirmations%ROWTYPE;
  v_order uuid;
  v_subscription uuid;
  v_currency text := upper(btrim(p_currency));
  v_reference text := btrim(p_receipt_reference);
  v_start timestamptz;
  v_expiry timestamptz;
  v_actor text := session_user::text||'/'||coalesce(current_setting('role',true),'none');
BEGIN
  IF nullif(btrim(p_email),'') IS NULL OR v_currency NOT IN ('JPY','IDR') OR v_currency IS NULL
    OR p_amount IS NULL OR p_amount<=0 OR v_reference IS NULL OR char_length(v_reference) NOT BETWEEN 1 AND 160 THEN
    RAISE EXCEPTION 'Email, mata uang, nominal, dan referensi pembayaran wajib valid.' USING ERRCODE='MBP01';
  END IF;
  SELECT id INTO v_user FROM auth.users WHERE lower(email)=lower(btrim(p_email));
  IF NOT FOUND THEN RAISE EXCEPTION 'Akun dengan email tersebut belum terdaftar.' USING ERRCODE='MBP04'; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('manabigon:receipt:'||v_reference,0));
  SELECT * INTO v_receipt FROM manabigon_private.cbt_payment_confirmations WHERE receipt_reference=v_reference;
  IF FOUND THEN
    IF v_receipt.user_id<>v_user OR v_receipt.currency<>v_currency OR v_receipt.amount<>p_amount
      OR v_receipt.product_id<>'b386f2d7-4bdd-5818-92f0-72f503fe160f'::uuid THEN
      RAISE EXCEPTION 'Referensi pembayaran sudah digunakan untuk transaksi berbeda.' USING ERRCODE='MBP03';
    END IF;
    SELECT s.starts_at,s.expires_at INTO v_start,v_expiry FROM public.subscriptions s WHERE s.id=v_receipt.subscription_id;
    RETURN jsonb_build_object('already_confirmed',true,'order_id',v_receipt.order_id,
      'subscription_id',v_receipt.subscription_id,'currency',v_receipt.currency,'amount',v_receipt.amount,
      'starts_at',v_start,'expires_at',v_expiry);
  END IF;
  SELECT * INTO v_product FROM public.products
    WHERE id='b386f2d7-4bdd-5818-92f0-72f503fe160f' AND kind='cbt' AND is_active FOR SHARE;
  IF NOT FOUND OR v_product.access_months IS DISTINCT FROM 12 OR v_product.max_devices IS DISTINCT FROM 1 THEN
    RAISE EXCEPTION 'Konfigurasi produk CBT belum siap.' USING ERRCODE='MBP05';
  END IF;
  IF (v_currency='JPY' AND p_amount IS DISTINCT FROM v_product.price_yen)
    OR (v_currency='IDR' AND p_amount IS DISTINCT FROM v_product.price_idr) THEN
    RAISE EXCEPTION 'Nominal pembayaran tidak sesuai harga produk pada mata uang tersebut.' USING ERRCODE='MBP02';
  END IF;
  v_start := clock_timestamp();
  v_expiry := ((v_start AT TIME ZONE 'Asia/Tokyo') + interval '12 months') AT TIME ZONE 'Asia/Tokyo';
  INSERT INTO public.orders(user_id,product_id,currency,amount_yen,amount_idr,status)
    VALUES(v_user,v_product.id,v_currency,CASE WHEN v_currency='JPY' THEN p_amount END,
      CASE WHEN v_currency='IDR' THEN p_amount END,'paid') RETURNING id INTO v_order;
  INSERT INTO public.payments(order_id,currency,amount_yen,amount_idr,method,status,verified_at)
    VALUES(v_order,v_currency,CASE WHEN v_currency='JPY' THEN p_amount END,
      CASE WHEN v_currency='IDR' THEN p_amount END,'admin_verified','verified',v_start);
  INSERT INTO public.subscriptions(user_id,product_id,order_id,starts_at,expires_at)
    VALUES(v_user,v_product.id,v_order,v_start,v_expiry) RETURNING id INTO v_subscription;
  INSERT INTO manabigon_private.cbt_payment_confirmations(
    receipt_reference,user_id,product_id,currency,amount,order_id,subscription_id,confirmed_at,actor
  ) VALUES(v_reference,v_user,v_product.id,v_currency,p_amount,v_order,v_subscription,v_start,v_actor);
  RETURN jsonb_build_object('already_confirmed',false,'order_id',v_order,'subscription_id',v_subscription,
    'currency',v_currency,'amount',p_amount,'starts_at',v_start,'expires_at',v_expiry);
END;
$fn$;

CREATE OR REPLACE FUNCTION manabigon_private.cbt_admin_reset_device(p_email text,p_reason text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE
  v_user uuid;
  v_hash bytea;
  v_now timestamptz;
  v_actor text := session_user::text||'/'||coalesce(current_setting('role',true),'none');
BEGIN
  IF nullif(btrim(p_email),'') IS NULL OR nullif(btrim(p_reason),'') IS NULL OR char_length(p_reason)>500 THEN
    RAISE EXCEPTION 'Email dan alasan penggantian perangkat wajib diisi (maksimal 500 karakter).' USING ERRCODE='22023';
  END IF;
  SELECT id INTO v_user FROM auth.users WHERE lower(email)=lower(btrim(p_email));
  IF NOT FOUND THEN RAISE EXCEPTION 'Akun dengan email tersebut belum terdaftar.' USING ERRCODE='MBP04'; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('manabigon:device:'||v_user::text,0));
  v_now := clock_timestamp();
  UPDATE manabigon_private.cbt_devices SET revoked_at=v_now
    WHERE user_id=v_user AND revoked_at IS NULL RETURNING token_hash INTO v_hash;
  IF FOUND THEN
    INSERT INTO manabigon_private.cbt_device_audit(user_id,event,token_hash,reason,actor,created_at)
      VALUES(v_user,'admin_reset',v_hash,btrim(p_reason),v_actor,v_now);
  END IF;
  RETURN jsonb_build_object('reset',v_hash IS NOT NULL,'registration_required',true);
END;
$fn$;

-- CBT RPC definitions with a required device/session guard are appended below.

CREATE OR REPLACE FUNCTION public.cbt_available_sets()
RETURNS TABLE (set_id uuid,title text,duration_minutes integer,question_count integer)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $fn$
BEGIN
  PERFORM manabigon_private.cbt_assert_device();
  RETURN QUERY
  SELECT e.id,e.title,70,50 FROM public.exam_sets e
  WHERE manabigon_private.cbt_has_access(auth.uid(),e.id)
    AND manabigon_private.cbt_set_ready(e.id)
  ORDER BY e.title,e.id;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.cbt_start_exam(p_set_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE
  v_user uuid := auth.uid();
  v_attempt public.exam_attempts%ROWTYPE;
  v_now timestamptz;
  v_count integer;
BEGIN
  PERFORM manabigon_private.cbt_assert_device();
  IF v_user IS NULL OR p_set_id IS NULL THEN
    RAISE EXCEPTION 'Akses CBT tidak tersedia' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text || ':' || p_set_id::text, 0));
  IF NOT manabigon_private.cbt_has_access(v_user, p_set_id) THEN
    RAISE EXCEPTION 'Paket CBT belum aktif atau sudah berakhir' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_attempt FROM public.exam_attempts
  WHERE user_id = v_user AND exam_set_id = p_set_id AND status = 'in_progress'
  ORDER BY started_at DESC, id DESC LIMIT 1 FOR UPDATE;
  IF NOT FOUND THEN
    -- Satu pernyataan INSERT menyalin naskah beserta kunci dari snapshot DB
    -- yang sama; validasi dilakukan terhadap hasil salinan, bukan cache frontend.
    v_now := clock_timestamp();
    INSERT INTO public.exam_attempts(user_id, exam_set_id, started_at, deadline_at)
    VALUES (v_user, p_set_id, v_now, v_now + interval '70 minutes')
    RETURNING * INTO v_attempt;
    INSERT INTO manabigon_private.cbt_attempt_items (
      attempt_id, question_id, question_no, question_ja, options_ja, image_path,
      correct_option, question_id_translation, options_id_translation, explanation_id, reference_text
    )
    SELECT v_attempt.id, q.id, q.question_no, q.question_ja, q.options_ja, q.image_path,
           a.correct_option, a.question_id_translation, a.options_id_translation, a.explanation_id, a.reference_text
    FROM public.questions q JOIN public.answers a ON a.question_id = q.id
    WHERE q.exam_set_id = p_set_id;
    SELECT count(*)::integer INTO v_count
    FROM manabigon_private.cbt_attempt_items WHERE attempt_id = v_attempt.id;
    IF v_count <> 50 OR EXISTS (
      SELECT 1 FROM manabigon_private.cbt_attempt_items i
      WHERE i.attempt_id = v_attempt.id AND (
        i.question_no NOT BETWEEN 1 AND 50 OR btrim(i.question_ja) = ''
        OR btrim(coalesce(i.explanation_id, '')) = ''
        OR EXISTS (SELECT 1 FROM jsonb_array_elements(i.options_ja) opt
                   WHERE jsonb_typeof(opt) <> 'string' OR btrim(opt #>> '{}') = '')
      )
    ) OR (SELECT count(*) FROM public.questions WHERE exam_set_id = p_set_id) <> 50 THEN
      RAISE EXCEPTION 'Paket harus berisi 50 soal lengkap dengan kunci dan pembahasan.' USING ERRCODE = '55000';
    END IF;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM manabigon_private.cbt_attempt_items WHERE attempt_id = v_attempt.id) THEN
    RAISE EXCEPTION 'Sesi lama belum memiliki salinan soal. Hubungi admin.' USING ERRCODE = '55000';
  END IF;
  IF v_attempt.deadline_at <= clock_timestamp() THEN
    PERFORM manabigon_private.cbt_finalize(v_attempt.id);
    SELECT * INTO v_attempt FROM public.exam_attempts WHERE id = v_attempt.id;
  END IF;
  RETURN jsonb_build_object(
    'attempt_id', v_attempt.id, 'set_id', v_attempt.exam_set_id, 'status', v_attempt.status,
    'deadline_at', v_attempt.deadline_at, 'server_time', clock_timestamp(),
    'questions', manabigon_private.cbt_questions(v_attempt.id),
    'responses', manabigon_private.cbt_responses(v_attempt.id)
  );
END;
$fn$;

CREATE OR REPLACE FUNCTION public.cbt_save_answer(
  p_attempt_id uuid, p_question_id uuid, p_selected_option integer
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE
  v_user uuid := auth.uid();
  v_attempt public.exam_attempts%ROWTYPE;
BEGIN
  PERFORM manabigon_private.cbt_assert_device();
  IF v_user IS NULL THEN RAISE EXCEPTION 'Masuk untuk mengerjakan CBT' USING ERRCODE = '42501'; END IF;
  IF p_attempt_id IS NULL OR p_question_id IS NULL OR p_selected_option IS NULL
     OR p_selected_option NOT BETWEEN 1 AND 4 THEN
    RAISE EXCEPTION 'Permintaan jawaban tidak valid' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_attempt FROM public.exam_attempts
  WHERE id = p_attempt_id AND user_id = v_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sesi ujian tidak tersedia' USING ERRCODE = '42501'; END IF;
  IF NOT manabigon_private.cbt_has_access(v_user, v_attempt.exam_set_id) THEN
    RAISE EXCEPTION 'Paket CBT belum aktif atau sudah berakhir' USING ERRCODE = '42501';
  END IF;
  IF v_attempt.status <> 'in_progress' OR v_attempt.deadline_at <= clock_timestamp() THEN
    RAISE EXCEPTION 'Waktu ujian habis atau ujian sudah selesai' USING ERRCODE = '55000';
  END IF;
  UPDATE manabigon_private.cbt_attempt_items SET selected_option = p_selected_option::smallint
  WHERE attempt_id = v_attempt.id AND question_id = p_question_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Soal tidak termasuk sesi ini' USING ERRCODE = '22023'; END IF;
  RETURN jsonb_build_object('saved', true, 'question_id', p_question_id,
    'selected_option', p_selected_option, 'server_time', clock_timestamp());
END;
$fn$;

CREATE OR REPLACE FUNCTION public.cbt_saved_answers(p_attempt_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE
  v_user uuid := auth.uid();
  v_attempt public.exam_attempts%ROWTYPE;
BEGIN
  PERFORM manabigon_private.cbt_assert_device();
  SELECT * INTO v_attempt FROM public.exam_attempts
  WHERE id = p_attempt_id AND user_id = v_user FOR UPDATE;
  IF v_user IS NULL OR NOT FOUND THEN
    RAISE EXCEPTION 'Sesi ujian tidak tersedia' USING ERRCODE = '42501';
  END IF;
  IF NOT manabigon_private.cbt_has_access(v_user, v_attempt.exam_set_id) THEN
    RAISE EXCEPTION 'Paket CBT belum aktif atau sudah berakhir' USING ERRCODE = '42501';
  END IF;
  IF v_attempt.score_percent IS NULL AND v_attempt.deadline_at <= clock_timestamp()
     AND EXISTS (SELECT 1 FROM manabigon_private.cbt_attempt_items WHERE attempt_id = v_attempt.id) THEN
    PERFORM manabigon_private.cbt_finalize(v_attempt.id);
    SELECT * INTO v_attempt FROM public.exam_attempts WHERE id = v_attempt.id;
  END IF;
  RETURN jsonb_build_object(
    'attempt_id', v_attempt.id, 'set_id', v_attempt.exam_set_id, 'status', v_attempt.status,
    'deadline_at', v_attempt.deadline_at, 'server_time', clock_timestamp(),
    'questions', manabigon_private.cbt_questions(v_attempt.id),
    'responses', manabigon_private.cbt_responses(v_attempt.id)
  );
END;
$fn$;

CREATE OR REPLACE FUNCTION public.cbt_finish_exam(p_attempt_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE
  v_user uuid := auth.uid();
  v_attempt public.exam_attempts%ROWTYPE;
BEGIN
  PERFORM manabigon_private.cbt_assert_device();
  SELECT * INTO v_attempt FROM public.exam_attempts
  WHERE id = p_attempt_id AND user_id = v_user FOR UPDATE;
  IF v_user IS NULL OR NOT FOUND THEN
    RAISE EXCEPTION 'Sesi ujian tidak tersedia' USING ERRCODE = '42501';
  END IF;
  IF NOT manabigon_private.cbt_has_access(v_user, v_attempt.exam_set_id) THEN
    RAISE EXCEPTION 'Paket CBT belum aktif atau sudah berakhir' USING ERRCODE = '42501';
  END IF;
  RETURN manabigon_private.cbt_finalize(v_attempt.id);
END;
$fn$;

CREATE OR REPLACE FUNCTION public.cbt_review_exam(p_attempt_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE
  v_user uuid := auth.uid();
  v_attempt public.exam_attempts%ROWTYPE;
  v_review jsonb;
BEGIN
  PERFORM manabigon_private.cbt_assert_device();
  SELECT * INTO v_attempt FROM public.exam_attempts
  WHERE id = p_attempt_id AND user_id = v_user FOR UPDATE;
  IF v_user IS NULL OR NOT FOUND THEN
    RAISE EXCEPTION 'Sesi ujian tidak tersedia' USING ERRCODE = '42501';
  END IF;
  IF NOT manabigon_private.cbt_has_access(v_user, v_attempt.exam_set_id) THEN
    RAISE EXCEPTION 'Paket CBT belum aktif atau sudah berakhir' USING ERRCODE = '42501';
  END IF;
  -- Status expired saja belum cukup: nilai dan submitted_at harus tersimpan.
  IF v_attempt.status NOT IN ('submitted', 'expired') OR v_attempt.score_percent IS NULL
     OR v_attempt.submitted_at IS NULL THEN
    RAISE EXCEPTION 'Pembahasan tersedia setelah ujian dikumpulkan.' USING ERRCODE = '55000';
  END IF;
  SELECT jsonb_agg(jsonb_build_object(
    'question_id', i.question_id, 'question_no', i.question_no,
    'question_ja', i.question_ja, 'options_ja', i.options_ja, 'image_path', i.image_path,
    'selected_option', i.selected_option, 'correct_option', i.correct_option,
    'question_id_translation', i.question_id_translation, 'options_id_translation', i.options_id_translation,
    'explanation_id', i.explanation_id, 'reference_text', i.reference_text
  ) ORDER BY i.question_no) INTO v_review
  FROM manabigon_private.cbt_attempt_items i WHERE i.attempt_id = v_attempt.id;
  IF v_review IS NULL THEN
    RAISE EXCEPTION 'Hasil sesi lama belum memiliki salinan pembahasan.' USING ERRCODE = '55000';
  END IF;
  RETURN manabigon_private.cbt_summary(v_attempt.id) || jsonb_build_object('questions', v_review);
END;
$fn$;

CREATE OR REPLACE FUNCTION public.cbt_my_attempts()
RETURNS TABLE (
  attempt_id uuid, set_id uuid, title text, status text, score_percent numeric,
  started_at timestamptz, deadline_at timestamptz, submitted_at timestamptz, review_available boolean
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE
  v_user uuid := auth.uid();
  v_id uuid;
BEGIN
  PERFORM manabigon_private.cbt_assert_device();
  IF v_user IS NULL THEN RAISE EXCEPTION 'Masuk untuk melihat hasil CBT' USING ERRCODE = '42501'; END IF;
  -- Sesi yang ditutup/tab hilang saat waktu habis dinilai saat peserta kembali.
  FOR v_id IN
    SELECT e.id FROM public.exam_attempts e
    WHERE e.user_id = v_user AND e.status = 'in_progress' AND e.score_percent IS NULL
      AND e.deadline_at <= clock_timestamp()
      AND manabigon_private.cbt_has_access(v_user, e.exam_set_id)
      AND EXISTS (SELECT 1 FROM manabigon_private.cbt_attempt_items i WHERE i.attempt_id = e.id)
    ORDER BY e.id FOR UPDATE SKIP LOCKED
  LOOP
    PERFORM manabigon_private.cbt_finalize(v_id);
  END LOOP;
  RETURN QUERY
  SELECT e.id, e.exam_set_id, s.title, e.status, e.score_percent,
         e.started_at, e.deadline_at, e.submitted_at,
         e.score_percent IS NOT NULL AND EXISTS (
           SELECT 1 FROM manabigon_private.cbt_attempt_items i WHERE i.attempt_id = e.id
         )
  FROM public.exam_attempts e JOIN public.exam_sets s ON s.id = e.exam_set_id
  WHERE e.user_id = v_user AND manabigon_private.cbt_has_access(v_user, e.exam_set_id)
  ORDER BY e.started_at DESC, e.id DESC LIMIT 30;
END;
$fn$;

REVOKE ALL ON SCHEMA manabigon_private FROM PUBLIC,anon,authenticated;
GRANT USAGE ON SCHEMA manabigon_private TO service_role;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA manabigon_private FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION manabigon_private.cbt_admin_confirm_payment(text,text,integer,text),
  manabigon_private.cbt_admin_reset_device(text,text) TO service_role;

REVOKE ALL ON FUNCTION public.cbt_device_status(),public.cbt_register_device(text),
  public.cbt_available_sets(),public.cbt_start_exam(uuid),public.cbt_save_answer(uuid,uuid,integer),
  public.cbt_saved_answers(uuid),public.cbt_finish_exam(uuid),public.cbt_review_exam(uuid),public.cbt_my_attempts()
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.cbt_device_status(),public.cbt_register_device(text),
  public.cbt_available_sets(),public.cbt_start_exam(uuid),public.cbt_save_answer(uuid,uuid,integer),
  public.cbt_saved_answers(uuid),public.cbt_finish_exam(uuid),public.cbt_review_exam(uuid),public.cbt_my_attempts()
  TO authenticated;

NOTIFY pgrst, 'reload schema';
