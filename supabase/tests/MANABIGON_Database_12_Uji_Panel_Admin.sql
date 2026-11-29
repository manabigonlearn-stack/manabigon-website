-- MANABIGON 12: uji panel admin. Jalankan sebagai postgres setelah migrasi panel.
-- Set parameter manabigon.test_email ke satu akun uji yang SUDAH terdaftar,
-- dalam transaksi yang sama. Tidak ada email/UUID pemilik di berkas generik ini.
-- Contoh pembungkus (ganti alamat contoh; jalankan seluruhnya dalam satu query):
-- BEGIN;
-- SELECT set_config('manabigon.test_email','akun-uji@example.invalid',true);
-- [isi berkas ini]
-- COMMIT;
-- Semua perubahan uji dibatalkan melalui subtransaksi, termasuk akun peserta
-- sintetis, sesi Auth, allowlist sementara, pembayaran, binding, dan audit.

DO $test$
DECLARE
  test_email text := nullif(current_setting('manabigon.test_email',true),'');
  admin_id uuid;
  target_id uuid := gen_random_uuid();
  target_email text;
  admin_session uuid := gen_random_uuid();
  admin_session2 uuid := gen_random_uuid();
  target_session uuid := gen_random_uuid();
  allow_before jsonb;
  receipt1 text := 'ROLLBACK-ADMIN-JPY-'||gen_random_uuid()::text;
  receipt2 text := 'ROLLBACK-ADMIN-IDR-'||gen_random_uuid()::text;
  j jsonb;
  paid jsonb;
  second_paid jsonb;
  old_binding timestamptz;
  new_binding timestamptz;
  denied boolean;
  passed boolean := false;
  n integer;
  base_orders integer;
  base_payments integer;
  base_subscriptions integer;
  base_devices integer;
  base_events integer;
  base_admins integer;
BEGIN
  SELECT id INTO admin_id FROM auth.users WHERE lower(email)=lower(test_email) LIMIT 1;
  IF admin_id IS NULL THEN
    RAISE EXCEPTION 'Set manabigon.test_email ke email akun uji terdaftar dalam transaksi yang sama.';
  END IF;
  target_email:='cbt-admin-test-'||target_id::text||'@example.invalid';
  SELECT to_jsonb(a) INTO allow_before FROM manabigon_private.cbt_admins a WHERE a.user_id=admin_id;
  SELECT count(*) INTO base_orders FROM public.orders;
  SELECT count(*) INTO base_payments FROM public.payments;
  SELECT count(*) INTO base_subscriptions FROM public.subscriptions;
  SELECT count(*) INTO base_devices FROM manabigon_private.cbt_devices;
  SELECT count(*) INTO base_events FROM manabigon_private.cbt_admin_events;
  SELECT count(*) INTO base_admins FROM manabigon_private.cbt_admins;

  BEGIN
    INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data)
    VALUES(target_id,target_email,clock_timestamp(),'{"role":"admin","is_admin":true}');
    INSERT INTO auth.sessions(id,user_id,created_at,not_after) VALUES
      (admin_session,admin_id,clock_timestamp(),NULL),
      (admin_session2,admin_id,clock_timestamp(),NULL),
      (target_session,target_id,clock_timestamp(),NULL);
    INSERT INTO manabigon_private.cbt_admins(user_id,is_active,note)
    VALUES(admin_id,false,'Fixture pengujian rollback')
    ON CONFLICT(user_id) DO UPDATE SET is_active=false;

    -- Metadata pengguna tidak boleh memberikan hak admin.
    PERFORM set_config('request.jwt.claim.sub',target_id::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object(
      'sub',target_id,'role','authenticated','session_id',target_session,
      'user_metadata',jsonb_build_object('is_admin',true,'role','admin'),'email',test_email
    )::text,true);
    PERFORM set_config('request.headers','{}',true);
    IF (public.cbt_admin_status()->>'is_admin')::boolean THEN RAISE EXCEPTION 'FAIL: metadata/email memberi hak admin'; END IF;
    denied:=false;
    BEGIN
      EXECUTE 'SET LOCAL ROLE authenticated';
      PERFORM public.cbt_admin_find_user(test_email);
    EXCEPTION WHEN SQLSTATE 'MBA01' THEN denied:=true; END;
    EXECUTE 'RESET ROLE';
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: anggota biasa mencari akun peserta'; END IF;
    denied:=false;
    BEGIN PERFORM public.cbt_admin_recent_activations(20);
    EXCEPTION WHEN SQLSTATE 'MBA01' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: anggota biasa membaca aktivasi'; END IF;
    denied:=false;
    BEGIN PERFORM public.cbt_admin_activate(target_id,target_email,'JPY',8000,receipt1);
    EXCEPTION WHEN SQLSTATE 'MBA01' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: anggota mengaktifkan pembayaran sendiri'; END IF;
    denied:=false;
    BEGIN PERFORM public.cbt_admin_reset(target_id,target_email,clock_timestamp(),'Uji');
    EXCEPTION WHEN SQLSTATE 'MBA01' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: anggota mereset perangkat sendiri'; END IF;
    denied:=false;
    BEGIN EXECUTE 'SET LOCAL ROLE anon'; PERFORM public.cbt_admin_status();
    EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
    EXECUTE 'RESET ROLE';
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: anon memiliki akses RPC admin'; END IF;
    denied:=false;
    BEGIN EXECUTE 'SET LOCAL ROLE authenticated'; EXECUTE 'SELECT * FROM manabigon_private.cbt_admins';
    EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
    EXECUTE 'RESET ROLE';
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: allowlist dapat dibaca langsung'; END IF;
    IF has_table_privilege('authenticated','manabigon_private.cbt_admins','INSERT')
      OR has_table_privilege('authenticated','manabigon_private.cbt_admin_events','SELECT') THEN
      RAISE EXCEPTION 'FAIL: tabel admin memiliki grant peserta';
    END IF;

    PERFORM set_config('request.jwt.claim.sub',admin_id::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',admin_id,'role','authenticated','session_id',admin_session)::text,true);
    IF (public.cbt_admin_status()->>'is_admin')::boolean THEN RAISE EXCEPTION 'FAIL: allowlist tidak aktif diterima'; END IF;
    UPDATE manabigon_private.cbt_admins SET is_active=true WHERE user_id=admin_id;
    IF NOT (public.cbt_admin_status()->>'is_admin')::boolean THEN RAISE EXCEPTION 'FAIL: admin aktif ditolak'; END IF;
    -- Admin panel dapat dibuka tanpa header perangkat atau langganan CBT.
    EXECUTE 'SET LOCAL ROLE authenticated';
    j:=public.cbt_admin_find_user(target_email);
    EXECUTE 'RESET ROLE';
    IF NOT (j->>'found')::boolean OR (j->>'user_id')::uuid<>target_id OR j->>'email'<>target_email
      OR NOT (j->>'email_confirmed')::boolean OR (j->>'access_active')::boolean OR (j#>>'{device,bound}')::boolean THEN
      RAISE EXCEPTION 'FAIL: hasil pencarian tepat akun';
    END IF;
    IF (public.cbt_admin_find_user('cbt-admin-test-')->>'found')::boolean THEN
      RAISE EXCEPTION 'FAIL: pencarian bukan email tepat';
    END IF;
    IF (SELECT count(*) FROM public.orders)<>base_orders THEN RAISE EXCEPTION 'FAIL: pencarian mengaktifkan pembayaran'; END IF;
    denied:=false;
    BEGIN PERFORM public.cbt_available_sets();
    EXCEPTION WHEN SQLSTATE 'MBD00' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: hak admin melewati kebijakan perangkat CBT'; END IF;

    denied:=false;
    BEGIN PERFORM public.cbt_admin_activate(gen_random_uuid(),target_email,'JPY',8000,receipt1);
    EXCEPTION WHEN SQLSTATE 'MBA03' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: UUID penerima salah diterima'; END IF;
    denied:=false;
    BEGIN PERFORM public.cbt_admin_activate(target_id,'stale@example.invalid','JPY',8000,receipt1);
    EXCEPTION WHEN SQLSTATE 'MBA03' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: email penerima usang diterima'; END IF;
    denied:=false;
    BEGIN PERFORM public.cbt_admin_activate(target_id,target_email,'IDR',8000,receipt1);
    EXCEPTION WHEN SQLSTATE 'MBP02' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: nominal mata uang salah diterima'; END IF;
    EXECUTE 'SET LOCAL ROLE authenticated';
    paid:=public.cbt_admin_activate(target_id,target_email,'JPY',8000,receipt1);
    EXECUTE 'RESET ROLE';
    IF (paid->>'already_confirmed')::boolean OR (paid->>'user_id')::uuid<>target_id
      OR paid->>'currency'<>'JPY' OR (paid->>'amount')::integer<>8000 THEN
      RAISE EXCEPTION 'FAIL: konfirmasi pembayaran JPY';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM manabigon_private.cbt_admin_events e
      WHERE e.order_id=(paid->>'order_id')::uuid AND e.actor_user_id=admin_id
        AND e.target_user_id=target_id AND e.event='payment_confirmed') THEN
      RAISE EXCEPTION 'FAIL: pelaku audit bukan auth.uid admin';
    END IF;
    j:=public.cbt_admin_activate(target_id,target_email,'JPY',8000,receipt1);
    IF NOT (j->>'already_confirmed')::boolean OR j->>'order_id'<>paid->>'order_id' THEN
      RAISE EXCEPTION 'FAIL: retry dengan referensi sama tidak idempoten';
    END IF;
    -- Retry oleh admin lain tidak boleh mengganti pelaku audit aktivasi pertama.
    INSERT INTO manabigon_private.cbt_admins(user_id,is_active,note) VALUES(target_id,true,'Admin sementara untuk uji retry');
    PERFORM set_config('request.jwt.claim.sub',target_id::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',target_id,'role','authenticated','session_id',target_session)::text,true);
    PERFORM public.cbt_admin_activate(target_id,target_email,'JPY',8000,receipt1);
    IF (SELECT count(*) FROM manabigon_private.cbt_admin_events WHERE order_id=(paid->>'order_id')::uuid)<>1
      OR NOT EXISTS (SELECT 1 FROM manabigon_private.cbt_admin_events WHERE order_id=(paid->>'order_id')::uuid AND actor_user_id=admin_id) THEN
      RAISE EXCEPTION 'FAIL: retry menulis ulang pelaku audit';
    END IF;
    UPDATE manabigon_private.cbt_admins SET is_active=false WHERE user_id=target_id;
    PERFORM set_config('request.jwt.claim.sub',admin_id::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',admin_id,'role','authenticated','session_id',admin_session)::text,true);
    denied:=false;
    BEGIN PERFORM public.cbt_admin_activate(target_id,target_email,'IDR',800000,receipt1);
    EXCEPTION WHEN SQLSTATE 'MBP03' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: referensi ganda beda mata uang diterima'; END IF;
    denied:=false;
    BEGIN PERFORM public.cbt_admin_activate(admin_id,test_email,'JPY',8000,receipt1);
    EXCEPTION WHEN SQLSTATE 'MBP03' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: referensi ganda beda penerima diterima'; END IF;
    second_paid:=public.cbt_admin_activate(target_id,target_email,'IDR',800000,receipt2);
    IF second_paid->>'currency'<>'IDR' OR (second_paid->>'amount')::integer<>800000
      OR (second_paid->>'expires_at')::timestamptz IS DISTINCT FROM
        ((((second_paid->>'starts_at')::timestamptz AT TIME ZONE 'Asia/Tokyo')+interval '12 months') AT TIME ZONE 'Asia/Tokyo') THEN
      RAISE EXCEPTION 'FAIL: IDR / masa akses kalender';
    END IF;
    SELECT count(*) INTO n FROM public.cbt_admin_recent_activations(1);
    IF n<>1 OR NOT EXISTS (SELECT 1 FROM public.cbt_admin_recent_activations(1) x
      WHERE x.order_id=(second_paid->>'order_id')::uuid AND x.user_id=target_id AND x.access_active) THEN
      RAISE EXCEPTION 'FAIL: daftar aktivasi terbatas/status';
    END IF;

    PERFORM set_config('request.jwt.claim.sub',target_id::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',target_id,'role','authenticated','session_id',target_session)::text,true);
    PERFORM set_config('request.headers',jsonb_build_object('x-manabigon-device',repeat('a',64))::text,true);
    old_binding:=(public.cbt_register_device('Browser uji pertama')->>'registered_at')::timestamptz;
    PERFORM set_config('request.jwt.claim.sub',admin_id::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',admin_id,'role','authenticated','session_id',admin_session)::text,true);
    denied:=false;
    BEGIN PERFORM public.cbt_admin_reset(target_id,target_email,old_binding-interval '1 microsecond','Uji usang');
    EXCEPTION WHEN SQLSTATE 'MBA04' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: snapshot perangkat berbeda diterima'; END IF;
    denied:=false;
    BEGIN PERFORM public.cbt_admin_reset(target_id,target_email,old_binding,'   ');
    EXCEPTION WHEN SQLSTATE '22023' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: alasan kosong diterima'; END IF;
    UPDATE auth.users SET email='renamed-'||target_email WHERE id=target_id;
    denied:=false;
    BEGIN PERFORM public.cbt_admin_reset(target_id,target_email,old_binding,'Uji email berubah');
    EXCEPTION WHEN SQLSTATE 'MBA03' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: reset email penerima berubah'; END IF;
    UPDATE auth.users SET email=target_email WHERE id=target_id;
    j:=public.cbt_admin_reset(target_id,target_email,old_binding,'Uji reset; semua data akan dibatalkan');
    IF NOT (j->>'reset')::boolean OR NOT EXISTS (SELECT 1 FROM manabigon_private.cbt_admin_events e
      WHERE e.event='device_reset' AND e.actor_user_id=admin_id AND e.target_user_id=target_id
        AND (e.details->>'registered_at')::timestamptz=old_binding) THEN
      RAISE EXCEPTION 'FAIL: reset/audit pelaku';
    END IF;
    PERFORM set_config('request.jwt.claim.sub',target_id::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',target_id,'role','authenticated','session_id',target_session)::text,true);
    PERFORM set_config('request.headers',jsonb_build_object('x-manabigon-device',repeat('b',64))::text,true);
    new_binding:=(public.cbt_register_device('Browser pengganti')->>'registered_at')::timestamptz;
    PERFORM set_config('request.jwt.claim.sub',admin_id::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',admin_id,'role','authenticated','session_id',admin_session)::text,true);
    denied:=false;
    BEGIN PERFORM public.cbt_admin_reset(target_id,target_email,old_binding,'Panel lama mencoba reset ulang');
    EXCEPTION WHEN SQLSTATE 'MBA04' THEN denied:=true; END;
    IF NOT denied OR NOT EXISTS (SELECT 1 FROM manabigon_private.cbt_devices d
      WHERE d.user_id=target_id AND d.revoked_at IS NULL AND d.registered_at=new_binding) THEN
      RAISE EXCEPTION 'FAIL: panel lama mencabut perangkat pengganti';
    END IF;

    UPDATE manabigon_private.cbt_admins SET is_active=false WHERE user_id=admin_id;
    denied:=false;
    BEGIN PERFORM public.cbt_admin_recent_activations(20);
    EXCEPTION WHEN SQLSTATE 'MBA01' THEN denied:=true; END;
    IF NOT denied OR (public.cbt_admin_status()->>'is_admin')::boolean THEN
      RAISE EXCEPTION 'FAIL: peran admin dicabut tetap berlaku';
    END IF;
    UPDATE manabigon_private.cbt_admins SET is_active=true WHERE user_id=admin_id;
    DELETE FROM auth.sessions WHERE id=admin_session;
    denied:=false;
    BEGIN PERFORM public.cbt_admin_activate(target_id,target_email,'JPY',8000,'REVOKED-'||receipt1);
    EXCEPTION WHEN SQLSTATE 'MBD03' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: sesi admin dicabut masih mengaktifkan peserta'; END IF;
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',admin_id,'role','authenticated','session_id',admin_session2)::text,true);
    IF NOT (public.cbt_admin_status()->>'is_admin')::boolean THEN RAISE EXCEPTION 'FAIL: sesi admin baru valid'; END IF;

    passed:=true;
    RAISE EXCEPTION 'Rollback panel admin selesai' USING ERRCODE='MBT12';
  EXCEPTION WHEN SQLSTATE 'MBT12' THEN NULL;
  END;

  IF NOT passed OR EXISTS (SELECT 1 FROM auth.users WHERE id=target_id)
    OR EXISTS (SELECT 1 FROM auth.sessions WHERE id IN(admin_session,admin_session2,target_session))
    OR (SELECT count(*) FROM public.orders)<>base_orders
    OR (SELECT count(*) FROM public.payments)<>base_payments
    OR (SELECT count(*) FROM public.subscriptions)<>base_subscriptions
    OR (SELECT count(*) FROM manabigon_private.cbt_devices)<>base_devices
    OR (SELECT count(*) FROM manabigon_private.cbt_admin_events)<>base_events
    OR (SELECT count(*) FROM manabigon_private.cbt_admins)<>base_admins
    OR (SELECT to_jsonb(a) FROM manabigon_private.cbt_admins a WHERE a.user_id=admin_id) IS DISTINCT FROM allow_before THEN
    RAISE EXCEPTION 'FAIL: seluruh perubahan uji harus dibatalkan';
  END IF;
END;
$test$;

SELECT 'PASS' AS status,'Allowlist server, sesi valid, tanpa kepercayaan pada metadata' AS otorisasi,
  'Penerima tetap, pembayaran idempoten, snapshot perangkat, audit auth.uid' AS mutasi,
  'Akun/sesi/admin/transaksi/perangkat/audit uji dibatalkan seluruhnya' AS pembersihan;
