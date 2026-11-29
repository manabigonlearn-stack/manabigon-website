-- MANABIGON 15: uji akses CBT admin tanpa pembayaran, setelah migrasi akses uji.
-- Jalankan seluruh berkas sebagai postgres. Tidak membutuhkan email pemilik.
-- Akun/sesi admin dan anggota sintetis hanya berada dalam subtransaksi rollback.
-- Ujian memakai 50 soal Set 1 yang telah diimpor; isi soal tidak ditampilkan.
-- Fase pertama membuktikan ujian admin tidak membuat order/pembayaran/langganan.
-- Fase kedua menguji fallback pembayaran dengan SATU fixture yang ikut dibatalkan.

DO $test$
DECLARE
  admin_id uuid := gen_random_uuid();
  member_id uuid := gen_random_uuid();
  admin_email text;
  member_email text;
  session_a uuid := gen_random_uuid();
  session_b uuid := gen_random_uuid();
  session_m uuid := gen_random_uuid();
  exam uuid := '1970e380-fb6a-5fe4-a3f8-62ab04691806';
  test_attempt uuid;
  expired_attempt uuid;
  q1 uuid;
  q2 uuid;
  key1 integer;
  wrong2 integer;
  j jsonb;
  result1 jsonb;
  payment_fixture jsonb;
  baseline jsonb := '{}'::jsonb;
  relation_name text;
  query_text text;
  queries text[];
  n bigint;
  denied boolean;
  passed boolean := false;
  tables text[] := ARRAY[
    'auth.users','auth.sessions','public.profiles','public.orders','public.payments',
    'public.subscriptions','public.exam_attempts','manabigon_private.cbt_attempt_items',
    'manabigon_private.cbt_devices','manabigon_private.cbt_device_audit',
    'manabigon_private.cbt_payment_confirmations','manabigon_private.cbt_admins',
    'manabigon_private.cbt_admin_events'
  ];
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.exam_sets e WHERE e.id=exam AND e.is_active)
    OR NOT manabigon_private.cbt_set_ready(exam) THEN
    RAISE EXCEPTION 'Impor 50 soal Set 1 lengkap sebelum menjalankan pengujian.';
  END IF;
  FOREACH relation_name IN ARRAY tables LOOP
    EXECUTE format('SELECT count(*) FROM %s',relation_name) INTO n;
    baseline:=baseline||jsonb_build_object(relation_name,n);
  END LOOP;
  admin_email:='cbt-access-admin-'||admin_id::text||'@example.invalid';
  member_email:='cbt-access-member-'||member_id::text||'@example.invalid';

  BEGIN
    INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES
      (admin_id,admin_email,clock_timestamp(),'{}'::jsonb),
      (member_id,member_email,clock_timestamp(),'{"role":"admin","is_admin":true}'::jsonb);
    INSERT INTO auth.sessions(id,user_id,created_at,not_after) VALUES
      (session_a,admin_id,clock_timestamp(),NULL),
      (session_b,admin_id,clock_timestamp(),NULL),
      (session_m,member_id,clock_timestamp(),NULL);
    INSERT INTO manabigon_private.cbt_admins(user_id,is_active,note)
      VALUES(admin_id,true,'Fixture akses uji admin; rollback otomatis');

    -- Metadata dan email klaim palsu tidak menjadi entitlement ujian.
    PERFORM set_config('request.jwt.claim.sub',member_id::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object(
      'sub',member_id,'role','authenticated','session_id',session_m,'email',admin_email,
      'user_metadata',jsonb_build_object('role','admin','is_admin',true)
    )::text,true);
    PERFORM set_config('request.headers',jsonb_build_object('x-manabigon-device',repeat('a',64))::text,true);
    EXECUTE 'SET LOCAL ROLE authenticated';
    j:=public.cbt_device_status();
    EXECUTE 'RESET ROLE';
    IF j->>'state'<>'no_access' OR j->>'access_type'<>'none' OR (j->>'eligible')::boolean
      OR (public.cbt_admin_status()->>'is_admin')::boolean THEN
      RAISE EXCEPTION 'FAIL: anggota tanpa bayar atau metadata palsu memperoleh akses';
    END IF;
    denied:=false;
    BEGIN PERFORM public.cbt_register_device('Anggota belum memiliki akses');
    EXCEPTION WHEN SQLSTATE 'MBD05' THEN denied:=true; END;
    IF NOT denied OR EXISTS (SELECT 1 FROM manabigon_private.cbt_devices WHERE user_id=member_id) THEN
      RAISE EXCEPTION 'FAIL: anggota tanpa akses dapat mendaftarkan perangkat';
    END IF;
    denied:=false;
    BEGIN EXECUTE 'SET LOCAL ROLE authenticated';
      PERFORM manabigon_private.cbt_effective_access(member_id);
    EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
    EXECUTE 'RESET ROLE';
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: helper entitlement terbuka ke browser'; END IF;
    denied:=false;
    BEGIN EXECUTE 'SET LOCAL ROLE anon'; PERFORM public.cbt_device_status();
    EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
    EXECUTE 'RESET ROLE';
    IF NOT denied OR has_table_privilege('authenticated','public.questions','SELECT')
      OR has_table_privilege('authenticated','public.answers','SELECT')
      OR has_table_privilege('authenticated','manabigon_private.cbt_attempt_items','SELECT') THEN
      RAISE EXCEPTION 'FAIL: akses anon atau tabel premium terbuka';
    END IF;

    PERFORM set_config('request.jwt.claim.sub',admin_id::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',admin_id,'role','authenticated','session_id',session_a)::text,true);
    IF EXISTS (SELECT 1 FROM manabigon_private.cbt_eligible_subscriptions(admin_id))
      OR EXISTS (SELECT 1 FROM manabigon_private.cbt_effective_access(member_id)) THEN
      RAISE EXCEPTION 'FAIL: hak admin mengubah langganan atau berlaku untuk akun lain';
    END IF;
    j:=public.cbt_admin_find_user(admin_email);
    IF (j->>'access_active')::boolean OR j->>'access_expires_at' IS NOT NULL THEN
      RAISE EXCEPTION 'FAIL: pencarian peserta mengaku admin sudah membayar';
    END IF;
    j:=public.cbt_device_status();
    IF j->>'state'<>'unregistered' OR j->>'access_type'<>'admin'
      OR NOT (j->>'eligible')::boolean OR NOT (j->>'registration_required')::boolean
      OR j->>'access_expires_at' IS NOT NULL
      OR EXISTS (SELECT 1 FROM manabigon_private.cbt_devices WHERE user_id=admin_id) THEN
      RAISE EXCEPTION 'FAIL: status akses admin atau registrasi eksplisit';
    END IF;
    denied:=false;
    BEGIN PERFORM public.cbt_start_exam(exam);
    EXCEPTION WHEN SQLSTATE 'MBD01' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: admin mulai tanpa mendaftarkan browser'; END IF;
    EXECUTE 'SET LOCAL ROLE authenticated';
    j:=public.cbt_register_device('Browser uji admin');
    EXECUTE 'RESET ROLE';
    IF j->>'state'<>'current' OR j->>'access_type'<>'admin' OR j->>'access_expires_at' IS NOT NULL THEN
      RAISE EXCEPTION 'FAIL: admin tidak dapat mendaftarkan satu browser';
    END IF;
    PERFORM public.cbt_register_device('Klik daftar ulang');
    IF (SELECT count(*) FROM manabigon_private.cbt_devices WHERE user_id=admin_id AND revoked_at IS NULL)<>1
      OR (SELECT count(*) FROM manabigon_private.cbt_device_audit WHERE user_id=admin_id)<>1 THEN
      RAISE EXCEPTION 'FAIL: registrasi ulang membuat binding atau audit berulang';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.cbt_available_sets() e
      WHERE e.set_id=exam AND e.duration_minutes=70 AND e.question_count=50) THEN
      RAISE EXCEPTION 'FAIL: admin tidak memperoleh Set 1 dengan 50 soal dan 70 menit';
    END IF;
    EXECUTE 'SET LOCAL ROLE authenticated';
    j:=public.cbt_start_exam(exam);
    EXECUTE 'RESET ROLE';
    test_attempt:=(j->>'attempt_id')::uuid;
    IF jsonb_array_length(j->'questions')<>50 OR j->>'status'<>'in_progress'
      OR j->>'server_time' IS NULL OR EXISTS (
        SELECT 1 FROM jsonb_array_elements(j->'questions') x
        WHERE x ? 'correct_option' OR x ? 'explanation_id'
      ) OR NOT EXISTS (SELECT 1 FROM public.exam_attempts e WHERE e.id=test_attempt
        AND e.deadline_at-e.started_at=interval '70 minutes') THEN
      RAISE EXCEPTION 'FAIL: durasi, jumlah soal, atau kunci sebelum selesai';
    END IF;
    IF (public.cbt_start_exam(exam)->>'attempt_id')::uuid<>test_attempt THEN
      RAISE EXCEPTION 'FAIL: mulai ulang mereset timer admin';
    END IF;
    SELECT i.question_id,i.correct_option INTO q1,key1
      FROM manabigon_private.cbt_attempt_items i WHERE i.attempt_id=test_attempt AND i.question_no=1;
    SELECT i.question_id,(i.correct_option%4)+1 INTO q2,wrong2
      FROM manabigon_private.cbt_attempt_items i WHERE i.attempt_id=test_attempt AND i.question_no=2;
    PERFORM public.cbt_save_answer(test_attempt,q1,key1);
    PERFORM public.cbt_save_answer(test_attempt,q2,wrong2);
    j:=public.cbt_saved_answers(test_attempt);
    IF jsonb_array_length(j->'responses')<>2 OR jsonb_array_length(j->'questions')<>50 THEN
      RAISE EXCEPTION 'FAIL: jawaban admin tidak tersimpan';
    END IF;
    denied:=false;
    BEGIN PERFORM public.cbt_review_exam(test_attempt);
    EXCEPTION WHEN SQLSTATE '55000' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: admin melihat pembahasan sebelum selesai'; END IF;

    queries:=ARRAY[
      'SELECT * FROM public.cbt_available_sets()',
      format('SELECT public.cbt_start_exam(%L::uuid)',exam),
      format('SELECT public.cbt_save_answer(%L::uuid,%L::uuid,1)',test_attempt,q1),
      format('SELECT public.cbt_saved_answers(%L::uuid)',test_attempt),
      format('SELECT public.cbt_finish_exam(%L::uuid)',test_attempt),
      format('SELECT public.cbt_review_exam(%L::uuid)',test_attempt),
      'SELECT * FROM public.cbt_my_attempts()'
    ];
    PERFORM set_config('request.headers',jsonb_build_object('x-manabigon-device',repeat('b',64))::text,true);
    IF public.cbt_device_status()->>'state'<>'other' THEN RAISE EXCEPTION 'FAIL: browser lain dianggap terdaftar'; END IF;
    FOREACH query_text IN ARRAY queries LOOP
      denied:=false;
      BEGIN EXECUTE query_text;
      EXCEPTION WHEN SQLSTATE 'MBD02' THEN denied:=true; END;
      IF NOT denied THEN RAISE EXCEPTION 'FAIL: browser kedua melewati penjagaan CBT'; END IF;
    END LOOP;
    denied:=false;
    BEGIN PERFORM public.cbt_register_device('Browser kedua');
    EXCEPTION WHEN SQLSTATE 'MBD02' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: admin mendaftarkan dua browser'; END IF;
    PERFORM set_config('request.headers',jsonb_build_object('x-manabigon-device',repeat('a',64))::text,true);

    UPDATE manabigon_private.cbt_admins SET is_active=false WHERE user_id=admin_id;
    j:=public.cbt_device_status();
    IF j->>'state'<>'no_access' OR j->>'access_type'<>'none' OR (j->>'eligible')::boolean THEN
      RAISE EXCEPTION 'FAIL: admin dicabut masih memperoleh entitlement';
    END IF;
    FOREACH query_text IN ARRAY queries LOOP
      denied:=false;
      BEGIN EXECUTE query_text;
      EXCEPTION WHEN SQLSTATE 'MBD05' THEN denied:=true; END;
      IF NOT denied THEN RAISE EXCEPTION 'FAIL: peran dicabut masih memakai RPC CBT'; END IF;
    END LOOP;
    UPDATE manabigon_private.cbt_admins SET is_active=true WHERE user_id=admin_id;
    DELETE FROM auth.sessions WHERE id=session_a;
    FOREACH query_text IN ARRAY queries LOOP
      denied:=false;
      BEGIN EXECUTE query_text;
      EXCEPTION WHEN SQLSTATE 'MBD03' THEN denied:=true; END;
      IF NOT denied THEN RAISE EXCEPTION 'FAIL: sesi dicabut masih memakai RPC CBT'; END IF;
    END LOOP;
    denied:=false;
    BEGIN PERFORM public.cbt_device_status();
    EXCEPTION WHEN SQLSTATE 'MBD03' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: status perangkat menerima sesi dicabut'; END IF;
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',admin_id,'role','authenticated','session_id',session_b)::text,true);
    j:=public.cbt_device_status();
    IF j->>'state'<>'current' OR j->>'access_type'<>'admin' THEN
      RAISE EXCEPTION 'FAIL: masuk kembali dari browser terdaftar ditolak';
    END IF;
    result1:=public.cbt_finish_exam(test_attempt);
    IF (result1->>'correct')::integer<>1 OR (result1->>'answered')::integer<>2
      OR (result1->>'total_questions')::integer<>50 OR (result1->>'score_percent')::numeric<>2
      OR result1 IS DISTINCT FROM public.cbt_finish_exam(test_attempt) THEN
      RAISE EXCEPTION 'FAIL: nilai atau submit idempoten untuk admin';
    END IF;
    j:=public.cbt_review_exam(test_attempt);
    IF jsonb_array_length(j->'questions')<>50 OR EXISTS (
      SELECT 1 FROM jsonb_array_elements(j->'questions') x WHERE
        (x->>'correct_option')::integer NOT BETWEEN 1 AND 4
        OR nullif(btrim(x->>'explanation_id'),'') IS NULL
    ) OR NOT EXISTS (SELECT 1 FROM public.cbt_my_attempts() a WHERE a.attempt_id=test_attempt AND a.review_available) THEN
      RAISE EXCEPTION 'FAIL: pembahasan atau riwayat admin setelah selesai';
    END IF;
    UPDATE manabigon_private.cbt_admins SET is_active=false WHERE user_id=admin_id;
    denied:=false;
    BEGIN PERFORM public.cbt_review_exam(test_attempt);
    EXCEPTION WHEN SQLSTATE 'MBD05' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: pembahasan selesai terbuka setelah hak dicabut'; END IF;
    UPDATE manabigon_private.cbt_admins SET is_active=true WHERE user_id=admin_id;

    expired_attempt:=(public.cbt_start_exam(exam)->>'attempt_id')::uuid;
    UPDATE public.exam_attempts SET started_at=clock_timestamp()-interval '71 minutes',
      deadline_at=clock_timestamp()-interval '1 minute' WHERE id=expired_attempt;
    denied:=false;
    BEGIN PERFORM public.cbt_save_answer(expired_attempt,q1,key1);
    EXCEPTION WHEN SQLSTATE '55000' THEN denied:=true; END;
    IF NOT denied OR public.cbt_finish_exam(expired_attempt)->>'status'<>'expired'
      OR jsonb_array_length(public.cbt_review_exam(expired_attempt)->'questions')<>50 THEN
      RAISE EXCEPTION 'FAIL: aturan waktu habis tidak berlaku untuk admin';
    END IF;
    IF EXISTS (SELECT 1 FROM manabigon_private.cbt_eligible_subscriptions(admin_id))
      OR (public.cbt_admin_find_user(admin_email)->>'access_active')::boolean
      OR EXISTS (SELECT 1 FROM public.cbt_admin_recent_activations(50) a WHERE a.user_id=admin_id) THEN
      RAISE EXCEPTION 'FAIL: ujian admin mengubah status pembayaran';
    END IF;
    FOREACH relation_name IN ARRAY ARRAY['public.orders','public.payments','public.subscriptions','manabigon_private.cbt_payment_confirmations'] LOOP
      EXECUTE format('SELECT count(*) FROM %s',relation_name) INTO n;
      IF n<>(baseline->>relation_name)::bigint THEN
        RAISE EXCEPTION 'FAIL: akses uji admin membuat transaksi pada %',relation_name;
      END IF;
    END LOOP;

    -- Fallback berbayar diuji terpisah; fixture ini dibatalkan bersama seluruh uji.
    payment_fixture:=manabigon_private.cbt_admin_confirm_payment(
      admin_email,'JPY',8000,'ROLLBACK-ADMIN-ACCESS-'||gen_random_uuid()::text
    );
    IF public.cbt_device_status()->>'access_type'<>'admin' THEN
      RAISE EXCEPTION 'FAIL: prioritas label admin ketika juga mempunyai pembayaran';
    END IF;
    UPDATE manabigon_private.cbt_admins SET is_active=false WHERE user_id=admin_id;
    j:=public.cbt_device_status();
    IF j->>'access_type'<>'paid' OR j->>'state'<>'current'
      OR (j->>'access_expires_at')::timestamptz IS DISTINCT FROM (payment_fixture->>'expires_at')::timestamptz
      OR NOT EXISTS (SELECT 1 FROM public.cbt_available_sets() e WHERE e.set_id=exam)
      OR jsonb_array_length(public.cbt_review_exam(test_attempt)->'questions')<>50 THEN
      RAISE EXCEPTION 'FAIL: pembayaran sah kehilangan akses ketika peran admin dicabut';
    END IF;
    UPDATE manabigon_private.cbt_admins SET is_active=true WHERE user_id=admin_id;
    IF NOT (public.cbt_admin_find_user(admin_email)->>'access_active')::boolean
      OR NOT EXISTS (SELECT 1 FROM public.cbt_admin_recent_activations(50) a
        WHERE a.order_id=(payment_fixture->>'order_id')::uuid AND a.access_active) THEN
      RAISE EXCEPTION 'FAIL: panel tidak mencerminkan pembayaran fixture yang benar';
    END IF;
    UPDATE manabigon_private.cbt_admins SET is_active=false WHERE user_id=admin_id;
    UPDATE public.payments SET status='pending' WHERE order_id=(payment_fixture->>'order_id')::uuid;
    IF public.cbt_device_status()->>'access_type'<>'none' THEN
      RAISE EXCEPTION 'FAIL: pembayaran belum diverifikasi memperoleh fallback';
    END IF;

    passed:=true;
    RAISE EXCEPTION 'Rollback akses uji admin selesai' USING ERRCODE='MBT15';
  EXCEPTION WHEN SQLSTATE 'MBT15' THEN NULL;
  END;

  IF NOT passed OR EXISTS (SELECT 1 FROM auth.users WHERE id IN(admin_id,member_id))
    OR EXISTS (SELECT 1 FROM auth.sessions WHERE id IN(session_a,session_b,session_m)) THEN
    RAISE EXCEPTION 'FAIL: akun/sesi fixture belum dibatalkan';
  END IF;
  FOREACH relation_name IN ARRAY tables LOOP
    EXECUTE format('SELECT count(*) FROM %s',relation_name) INTO n;
    IF n<>(baseline->>relation_name)::bigint THEN
      RAISE EXCEPTION 'FAIL: data uji tersisa pada %',relation_name;
    END IF;
  END LOOP;
END;
$test$;

SELECT 'PASS' AS status,
  'Admin aktif, sesi valid, satu browser, 50 soal / 70 menit, pembahasan setelah selesai' AS akses_uji,
  'Hak/sesi dicabut langsung ditolak; pembayaran sah tetap independen' AS otorisasi,
  'Admin tidak membuat transaksi; seluruh akun/sesi/ujian/fixture pembayaran dibatalkan' AS pembersihan;
