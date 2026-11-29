-- MANABIGON 09: uji harga, akses 12 bulan kalender, dan pengikatan perangkat.
-- Jalankan setelah migrasi 08, sebagai postgres. Akun uji berikut harus sudah
-- terdaftar, belum memiliki paket aktif, dan belum mempunyai perangkat terikat.
-- Semua sesi Auth, transaksi, langganan, perangkat, dan hasil uji dibatalkan.
-- Tidak mengubah password akun dan tidak menghapus sesi masuk aslinya.
-- Database 07 adalah uji sebelum kebijakan perangkat 08; gunakan 09 sesudah 08.

DO $test$
DECLARE
  test_email text := 'GANTI_DENGAN_EMAIL_AKUN_UJI';
  u uuid;
  other_user uuid := gen_random_uuid();
  s1 uuid := gen_random_uuid();
  s2 uuid := gen_random_uuid();
  s3 uuid := gen_random_uuid();
  sx uuid := gen_random_uuid();
  a1 uuid;
  q1 uuid;
  product uuid := 'b386f2d7-4bdd-5818-92f0-72f503fe160f';
  exam uuid := '1970e380-fb6a-5fe4-a3f8-62ab04691806';
  receipt_jpy text := 'ROLLBACK-JPY-'||gen_random_uuid()::text;
  receipt_idr text := 'ROLLBACK-IDR-'||gen_random_uuid()::text;
  jpy jsonb;
  idr jsonb;
  j jsonb;
  before_registration timestamptz;
  denied boolean;
  passed boolean := false;
  query_text text;
  old_order uuid;
  baseline_orders integer;
  baseline_payments integer;
  baseline_subscriptions integer;
  baseline_attempts integer;
BEGIN
  SELECT id INTO u FROM auth.users WHERE lower(email)=lower(test_email) LIMIT 1;
  IF u IS NULL THEN RAISE EXCEPTION 'Buat akun uji terlebih dahulu: %',test_email; END IF;
  IF EXISTS (SELECT 1 FROM manabigon_private.cbt_eligible_subscriptions(u))
    OR EXISTS (SELECT 1 FROM manabigon_private.cbt_devices WHERE user_id=u) THEN
    RAISE EXCEPTION 'Gunakan akun uji yang belum memiliki akses/perangkat. Uji tidak mengubah akses asli.';
  END IF;
  SELECT count(*) INTO baseline_orders FROM public.orders;
  SELECT count(*) INTO baseline_payments FROM public.payments;
  SELECT count(*) INTO baseline_subscriptions FROM public.subscriptions;
  SELECT count(*) INTO baseline_attempts FROM public.exam_attempts;
  IF NOT EXISTS (SELECT 1 FROM public.products p WHERE p.id=product AND p.is_active
    AND p.price_yen=8000 AND p.price_idr=800000 AND p.access_months=12 AND p.access_days IS NULL AND p.max_devices=1) THEN
    RAISE EXCEPTION 'FAIL: konfigurasi produk';
  END IF;

  BEGIN
    INSERT INTO auth.sessions(id,user_id,created_at,not_after) VALUES
      (s1,u,clock_timestamp(),clock_timestamp()+interval '1 day'),
      (s2,u,clock_timestamp(),NULL),(s3,u,clock_timestamp(),NULL),
      (sx,u,clock_timestamp()-interval '2 days',clock_timestamp()-interval '1 day');
    PERFORM set_config('request.jwt.claim.sub',u::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated','session_id',s1)::text,true);
    PERFORM set_config('request.headers',jsonb_build_object('x-manabigon-device',repeat('a',64))::text,true);
    j := public.cbt_device_status();
    IF j->>'state'<>'no_access' OR (j->>'eligible')::boolean THEN
      RAISE EXCEPTION 'FAIL: akun belum bayar memperoleh akses';
    END IF;
    denied:=false;
    BEGIN PERFORM public.cbt_register_device('Browser sebelum pembayaran');
    EXCEPTION WHEN SQLSTATE 'MBD05' THEN denied:=true; END;
    IF NOT denied OR EXISTS(SELECT 1 FROM manabigon_private.cbt_devices WHERE user_id=u) THEN
      RAISE EXCEPTION 'FAIL: login belum bayar mengonsumsi pengikatan perangkat';
    END IF;

    denied:=false;
    BEGIN PERFORM manabigon_private.cbt_admin_confirm_payment(test_email,'JPY',800000,receipt_jpy);
    EXCEPTION WHEN SQLSTATE 'MBP02' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: nominal IDR diterima sebagai JPY'; END IF;
    denied:=false;
    BEGIN PERFORM manabigon_private.cbt_admin_confirm_payment(test_email,'IDR',8000,receipt_idr);
    EXCEPTION WHEN SQLSTATE 'MBP02' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: nominal JPY diterima sebagai IDR'; END IF;
    denied:=false;
    BEGIN PERFORM manabigon_private.cbt_admin_confirm_payment(test_email,'USD',8000,receipt_jpy);
    EXCEPTION WHEN SQLSTATE 'MBP01' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: mata uang tidak didukung diterima'; END IF;

    jpy:=manabigon_private.cbt_admin_confirm_payment(test_email,'JPY',8000,receipt_jpy);
    j:=manabigon_private.cbt_admin_confirm_payment(test_email,'JPY',8000,receipt_jpy);
    IF NOT (j->>'already_confirmed')::boolean OR j->>'order_id'<>jpy->>'order_id'
      OR j->>'subscription_id'<>jpy->>'subscription_id' OR j->>'expires_at'<>jpy->>'expires_at' THEN
      RAISE EXCEPTION 'FAIL: konfirmasi ulang membuat transaksi/akses baru';
    END IF;
    denied:=false;
    BEGIN PERFORM manabigon_private.cbt_admin_confirm_payment(test_email,'IDR',800000,receipt_jpy);
    EXCEPTION WHEN SQLSTATE 'MBP03' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: referensi yang sama dipakai untuk transaksi berbeda'; END IF;
    idr:=manabigon_private.cbt_admin_confirm_payment(test_email,'IDR',800000,receipt_idr);
    IF NOT EXISTS(SELECT 1 FROM public.orders o JOIN public.payments p ON p.order_id=o.id
      WHERE o.id=(jpy->>'order_id')::uuid AND o.currency='JPY' AND p.currency='JPY'
        AND o.amount_yen=8000 AND p.amount_yen=8000 AND o.amount_idr IS NULL AND p.amount_idr IS NULL) THEN
      RAISE EXCEPTION 'FAIL: penyimpanan pembayaran JPY';
    END IF;
    IF NOT EXISTS(SELECT 1 FROM public.orders o JOIN public.payments p ON p.order_id=o.id
      WHERE o.id=(idr->>'order_id')::uuid AND o.currency='IDR' AND p.currency='IDR'
        AND o.amount_idr=800000 AND p.amount_idr=800000 AND o.amount_yen IS NULL AND p.amount_yen IS NULL) THEN
      RAISE EXCEPTION 'FAIL: penyimpanan pembayaran IDR';
    END IF;
    IF EXISTS(SELECT 1 FROM public.subscriptions s WHERE s.id IN ((jpy->>'subscription_id')::uuid,(idr->>'subscription_id')::uuid)
      AND s.expires_at IS DISTINCT FROM (((s.starts_at AT TIME ZONE 'Asia/Tokyo')+interval '12 months') AT TIME ZONE 'Asia/Tokyo')) THEN
      RAISE EXCEPTION 'FAIL: akses bukan 12 bulan kalender';
    END IF;
    -- Tahun kabisat: aturan kalender berbeda dari 365 hari tetap.
    IF ((timestamptz '2027-03-01 00:30:00+09' AT TIME ZONE 'Asia/Tokyo')+interval '12 months') AT TIME ZONE 'Asia/Tokyo'
      <> timestamptz '2028-03-01 00:30:00+09' THEN
      RAISE EXCEPTION 'FAIL: aturan kalender pada tahun kabisat';
    END IF;

    -- Legacy insert tetap JPY, tetapi tidak boleh mencampurkan kolom nominal.
    INSERT INTO public.orders(user_id,product_id,amount_yen,status) VALUES(u,product,8000,'pending') RETURNING id INTO old_order;
    IF NOT EXISTS(SELECT 1 FROM public.orders WHERE id=old_order AND currency='JPY' AND amount_idr IS NULL) THEN
      RAISE EXCEPTION 'FAIL: kompatibilitas order JPY lama';
    END IF;
    denied:=false;
    BEGIN INSERT INTO public.orders(user_id,product_id,currency,amount_yen,amount_idr) VALUES(u,product,'IDR',8000,800000);
    EXCEPTION WHEN check_violation THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: nominal ganda diterima'; END IF;

    -- Mata uang pembayaran harus sama dengan order; pembayaran pending ditolak.
    UPDATE public.subscriptions SET revoked_at=clock_timestamp() WHERE id=(idr->>'subscription_id')::uuid;
    UPDATE public.payments SET currency='IDR',amount_yen=NULL,amount_idr=800000 WHERE order_id=(jpy->>'order_id')::uuid;
    IF EXISTS(SELECT 1 FROM manabigon_private.cbt_eligible_subscriptions(u)) THEN
      RAISE EXCEPTION 'FAIL: mata uang pembayaran berbeda tetap memberi akses';
    END IF;
    UPDATE public.payments SET currency='JPY',amount_yen=8000,amount_idr=NULL,status='pending' WHERE order_id=(jpy->>'order_id')::uuid;
    IF EXISTS(SELECT 1 FROM manabigon_private.cbt_eligible_subscriptions(u)) THEN
      RAISE EXCEPTION 'FAIL: pembayaran pending memberi akses';
    END IF;
    UPDATE public.payments SET status='verified' WHERE order_id=(jpy->>'order_id')::uuid;
    UPDATE public.subscriptions SET revoked_at=NULL WHERE id=(idr->>'subscription_id')::uuid;

    j:=public.cbt_device_status();
    IF j->>'state'<>'unregistered' OR NOT (j->>'eligible')::boolean
      OR EXISTS(SELECT 1 FROM manabigon_private.cbt_devices WHERE user_id=u) THEN
      RAISE EXCEPTION 'FAIL: pembayaran otomatis mendaftarkan perangkat';
    END IF;
    denied:=false;
    BEGIN PERFORM public.cbt_available_sets();
    EXCEPTION WHEN SQLSTATE 'MBD01' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: daftar CBT terbuka sebelum registrasi'; END IF;
    j:=public.cbt_register_device('Browser uji A');
    IF j->>'state'<>'current' THEN RAISE EXCEPTION 'FAIL: registrasi perangkat A'; END IF;
    before_registration:=(j->>'registered_at')::timestamptz;
    PERFORM public.cbt_register_device('Klik registrasi berulang');
    IF (SELECT count(*) FROM manabigon_private.cbt_device_audit WHERE user_id=u AND event='registered')<>1 THEN
      RAISE EXCEPTION 'FAIL: klik registrasi berulang menggandakan pengikatan';
    END IF;
    IF NOT EXISTS(SELECT 1 FROM public.cbt_available_sets() x WHERE x.set_id=exam AND x.question_count=50 AND x.duration_minutes=70) THEN
      RAISE EXCEPTION 'FAIL: akses CBT pada perangkat sah';
    END IF;
    j:=public.cbt_start_exam(exam);
    a1:=(j->>'attempt_id')::uuid;
    q1:=(j#>>'{questions,0,question_id}')::uuid;
    PERFORM public.cbt_save_answer(a1,q1,1);
    IF jsonb_array_length(public.cbt_saved_answers(a1)->'questions')<>50 THEN
      RAISE EXCEPTION 'FAIL: lanjut CBT pada perangkat sah';
    END IF;
    denied:=false;
    BEGIN PERFORM public.cbt_review_exam(a1);
    EXCEPTION WHEN SQLSTATE '55000' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: pembahasan terbuka sebelum selesai'; END IF;
    PERFORM public.cbt_finish_exam(a1);
    IF jsonb_array_length(public.cbt_review_exam(a1)->'questions')<>50 THEN
      RAISE EXCEPTION 'FAIL: pembahasan setelah selesai';
    END IF;

    -- Browser B memakai sesi masuk yang sah dari akun sama; seluruh RPC ditolak.
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated','session_id',s2)::text,true);
    PERFORM set_config('request.headers',jsonb_build_object('x-manabigon-device',repeat('b',64))::text,true);
    IF public.cbt_device_status()->>'state'<>'other' THEN RAISE EXCEPTION 'FAIL: deteksi browser lain'; END IF;
    denied:=false;
    BEGIN PERFORM public.cbt_register_device('Browser uji B');
    EXCEPTION WHEN SQLSTATE 'MBD02' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: perangkat kedua terdaftar tanpa reset'; END IF;
    FOREACH query_text IN ARRAY ARRAY[
      'SELECT public.cbt_available_sets()',
      'SELECT public.cbt_start_exam($1)',
      'SELECT public.cbt_save_answer($1,$2,1)',
      'SELECT public.cbt_saved_answers($1)',
      'SELECT public.cbt_finish_exam($1)',
      'SELECT public.cbt_review_exam($1)',
      'SELECT public.cbt_my_attempts()'
    ] LOOP
      denied:=false;
      BEGIN EXECUTE query_text USING a1,q1;
      EXCEPTION WHEN SQLSTATE 'MBD02' THEN denied:=true; END;
      IF NOT denied THEN RAISE EXCEPTION 'FAIL: perangkat kedua melewati %',query_text; END IF;
    END LOOP;

    -- Izin tabel hasil dan dua helper admin tidak boleh dimiliki peserta.
    denied:=false;
    BEGIN EXECUTE 'SET LOCAL ROLE authenticated'; EXECUTE 'SELECT id FROM public.exam_attempts LIMIT 1';
    EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
    EXECUTE 'RESET ROLE';
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: tabel hasil membuka jalur pintas perangkat'; END IF;
    IF has_function_privilege('authenticated','manabigon_private.cbt_admin_confirm_payment(text,text,integer,text)','EXECUTE')
      OR has_function_privilege('authenticated','manabigon_private.cbt_admin_reset_device(text,text)','EXECUTE')
      OR has_schema_privilege('authenticated','manabigon_private','USAGE')
      OR has_function_privilege('anon','public.cbt_register_device(text)','EXECUTE') THEN
      RAISE EXCEPTION 'FAIL: izin admin/perangkat terlalu luas';
    END IF;

    -- Token browser A yang benar tidak cukup bila sesi Auth telah dicabut.
    PERFORM set_config('request.headers',jsonb_build_object('x-manabigon-device',repeat('a',64))::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated','session_id',s1)::text,true);
    DELETE FROM auth.sessions WHERE id=s1;
    denied:=false;
    BEGIN PERFORM public.cbt_review_exam(a1);
    EXCEPTION WHEN SQLSTATE 'MBD03' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: JWT sesi yang dihapus masih membuka hasil'; END IF;
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated','session_id',sx)::text,true);
    denied:=false;
    BEGIN PERFORM public.cbt_available_sets();
    EXCEPTION WHEN SQLSTATE 'MBD03' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: sesi not_after yang kedaluwarsa diterima'; END IF;
    PERFORM set_config('request.jwt.claim.sub',other_user::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',other_user,'role','authenticated','session_id',s3)::text,true);
    denied:=false;
    BEGIN PERFORM public.cbt_device_status();
    EXCEPTION WHEN SQLSTATE 'MBD03' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: session_id milik pengguna lain diterima'; END IF;
    PERFORM set_config('request.jwt.claim.sub',u::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated','session_id',s3)::text,true);
    j:=public.cbt_device_status();
    IF j->>'state'<>'current' OR (j->>'registered_at')::timestamptz<>before_registration THEN
      RAISE EXCEPTION 'FAIL: login ulang browser yang sama mengubah pengikatan';
    END IF;
    PERFORM public.cbt_review_exam(a1);
    PERFORM set_config('request.headers','{}',true);
    denied:=false;
    BEGIN PERFORM public.cbt_my_attempts();
    EXCEPTION WHEN SQLSTATE 'MBD00' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: header perangkat kosong diterima'; END IF;
    PERFORM set_config('request.headers',jsonb_build_object('x-manabigon-device',repeat('a',64))::text,true);

    j:=manabigon_private.cbt_admin_reset_device(test_email,'Uji penggantian perangkat; semua data akan dibatalkan.');
    IF NOT (j->>'reset')::boolean OR public.cbt_device_status()->>'state'<>'revoked' THEN
      RAISE EXCEPTION 'FAIL: reset admin tidak mencabut perangkat';
    END IF;
    denied:=false;
    BEGIN PERFORM public.cbt_register_device('Browser lama mencoba mendaftar lagi');
    EXCEPTION WHEN SQLSTATE 'MBD04' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: token lama merebut pengikatan setelah reset'; END IF;
    PERFORM set_config('request.headers',jsonb_build_object('x-manabigon-device',repeat('b',64))::text,true);
    IF public.cbt_device_status()->>'state'<>'unregistered' THEN RAISE EXCEPTION 'FAIL: perangkat baru setelah reset'; END IF;
    IF public.cbt_register_device('Browser uji B')->>'state'<>'current' THEN RAISE EXCEPTION 'FAIL: mendaftarkan pengganti'; END IF;
    IF (SELECT count(*) FROM manabigon_private.cbt_devices WHERE user_id=u AND revoked_at IS NULL)<>1
      OR (SELECT count(*) FROM manabigon_private.cbt_devices WHERE user_id=u AND revoked_at IS NOT NULL)<>1
      OR (SELECT count(*) FROM manabigon_private.cbt_device_audit WHERE user_id=u AND event='admin_reset')<>1 THEN
      RAISE EXCEPTION 'FAIL: satu perangkat aktif / audit / hash dicabut';
    END IF;

    UPDATE public.subscriptions SET starts_at=clock_timestamp()-interval '2 days',expires_at=clock_timestamp()-interval '1 day'
      WHERE id IN((jpy->>'subscription_id')::uuid,(idr->>'subscription_id')::uuid);
    IF public.cbt_device_status()->>'state'<>'no_access' THEN RAISE EXCEPTION 'FAIL: akses berakhir tetap aktif'; END IF;
    denied:=false;
    BEGIN PERFORM public.cbt_start_exam(exam);
    EXCEPTION WHEN SQLSTATE '42501' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: perangkat sah melewati langganan kedaluwarsa'; END IF;

    passed:=true;
    RAISE EXCEPTION 'Rollback pengujian berhasil' USING ERRCODE='MBT09';
  EXCEPTION WHEN SQLSTATE 'MBT09' THEN NULL;
  END;

  IF NOT passed OR EXISTS(SELECT 1 FROM auth.sessions WHERE id IN(s1,s2,s3,sx))
    OR EXISTS(SELECT 1 FROM manabigon_private.cbt_payment_confirmations WHERE receipt_reference IN(receipt_jpy,receipt_idr))
    OR EXISTS(SELECT 1 FROM manabigon_private.cbt_devices WHERE user_id=u)
    OR (SELECT count(*) FROM public.orders)<>baseline_orders
    OR (SELECT count(*) FROM public.payments)<>baseline_payments
    OR (SELECT count(*) FROM public.subscriptions)<>baseline_subscriptions
    OR (SELECT count(*) FROM public.exam_attempts)<>baseline_attempts THEN
    RAISE EXCEPTION 'FAIL: data pengujian tidak dibatalkan seluruhnya';
  END IF;
END;
$test$;

SELECT 'PASS' AS status,'JPY 8.000 / IDR 800.000; akses 12 bulan kalender' AS harga_akses,
  '1 perangkat; sesi valid; login ulang; reset admin; seluruh CBT RPC terlindungi' AS perangkat,
  'Semua sesi Auth dan transaksi pengujian dibatalkan' AS pembersihan;
