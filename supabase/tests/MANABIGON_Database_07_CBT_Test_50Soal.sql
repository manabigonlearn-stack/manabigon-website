-- MANABIGON CBT: pemeriksaan sementara 50 soal / 70 menit / hasil dan pembahasan.
-- Jalankan setelah Database 05, sebagai postgres di Supabase SQL Editor.
-- Akun GANTI_DENGAN_EMAIL_AKUN_UJI harus sudah ada di Authentication > Users.
-- Semua produk, pembayaran, soal, jawaban dan hasil uji di-ROLLBACK otomatis.
-- Tidak mengaktifkan paket berbayar atau akses peserta sungguhan.

DO $test$
DECLARE
  u uuid;
  other_user uuid := gen_random_uuid();
  prod uuid := gen_random_uuid();
  exam uuid := gen_random_uuid();
  ord uuid := gen_random_uuid();
  sub uuid := gen_random_uuid();
  a1 uuid;
  a2 uuid;
  q1 uuid;
  q2 uuid;
  q3 uuid;
  q50 uuid;
  j jsonb;
  result1 jsonb;
  result2 jsonb;
  denied boolean;
  passed boolean := false;
  n integer;
BEGIN
  SELECT id INTO u FROM auth.users WHERE lower(email) = 'GANTI_DENGAN_EMAIL_AKUN_UJI' LIMIT 1;
  IF u IS NULL THEN
    RAISE EXCEPTION 'Akun GANTI_DENGAN_EMAIL_AKUN_UJI belum ada. Buat/login akun tersebut dahulu.';
  END IF;

  -- Seluruh perubahan berada dalam subtransaksi ini. MB001 = rollback sukses.
  BEGIN
    PERFORM set_config('request.jwt.claim.sub', u::text, true);
    PERFORM set_config('request.jwt.claims', jsonb_build_object('sub',u,'role','authenticated')::text, true);
    INSERT INTO public.products(id,name,kind,price_yen,access_days,is_active)
      VALUES(prod,'UJI SEMENTARA CBT 50 / 70','cbt',1,1,true);
    INSERT INTO public.exam_sets(id,product_id,title,duration_minutes,is_active)
      VALUES(exam,prod,'UJI SEMENTARA - bukan soal premium',70,true);
    INSERT INTO public.questions(id,exam_set_id,question_no,question_ja,options_ja)
      SELECT gen_random_uuid(),exam,i,'Soal uji internal ' || i,'["Opsi A","Opsi B","Opsi C","Opsi D"]'::jsonb
      FROM generate_series(1,50) i;
    INSERT INTO public.answers(question_id,correct_option,question_id_translation,options_id_translation,explanation_id,reference_text)
      SELECT id,1,'Terjemahan soal uji ' || question_no,
        '["Pilihan A","Pilihan B","Pilihan C","Pilihan D"]'::jsonb,
        'Pembahasan uji ' || question_no,'Data sintetis untuk pengujian sistem.'
      FROM public.questions WHERE exam_set_id = exam;
    SELECT id INTO q1 FROM public.questions WHERE exam_set_id=exam AND question_no=1;
    SELECT id INTO q2 FROM public.questions WHERE exam_set_id=exam AND question_no=2;
    SELECT id INTO q3 FROM public.questions WHERE exam_set_id=exam AND question_no=3;
    SELECT id INTO q50 FROM public.questions WHERE exam_set_id=exam AND question_no=50;

    denied := false;
    BEGIN PERFORM public.cbt_start_exam(exam);
    EXCEPTION WHEN SQLSTATE '42501' THEN denied := true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: akun tanpa pembayaran bisa mulai'; END IF;
    IF EXISTS (SELECT 1 FROM public.cbt_available_sets() s WHERE s.set_id=exam) THEN
      RAISE EXCEPTION 'FAIL: paket muncul sebelum akses aktif';
    END IF;

    INSERT INTO public.orders(id,user_id,product_id,amount_yen,status) VALUES(ord,u,prod,1,'paid');
    INSERT INTO public.payments(order_id,amount_yen,method,status,verified_at)
      VALUES(ord,1,'temporary-rollback-test','verified',clock_timestamp());
    INSERT INTO public.subscriptions(id,user_id,product_id,order_id,starts_at,expires_at)
      VALUES(sub,u,prod,ord,clock_timestamp()-interval '1 minute',clock_timestamp()+interval '1 day');
    IF NOT EXISTS (SELECT 1 FROM public.cbt_available_sets() s
      WHERE s.set_id=exam AND s.duration_minutes=70 AND s.question_count=50) THEN
      RAISE EXCEPTION 'FAIL: paket 50 soal / 70 menit tidak tersedia';
    END IF;

    j := public.cbt_start_exam(exam);
    a1 := (j->>'attempt_id')::uuid;
    IF jsonb_array_length(j->'questions')<>50 OR j->>'status'<>'in_progress'
      OR j->>'server_time' IS NULL OR jsonb_array_length(j->'responses')<>0 THEN
      RAISE EXCEPTION 'FAIL: bentuk awal ujian';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.exam_attempts e WHERE e.id=a1
      AND e.deadline_at-e.started_at=interval '70 minutes') THEN
      RAISE EXCEPTION 'FAIL: waktu server bukan 70 menit';
    END IF;
    IF j::text LIKE '%correct_option%' OR j::text LIKE '%explanation_id%' THEN
      RAISE EXCEPTION 'FAIL: kunci/bahasan bocor sebelum selesai';
    END IF;
    IF (public.cbt_start_exam(exam)->>'attempt_id')::uuid<>a1 THEN
      RAISE EXCEPTION 'FAIL: klik ulang membuat timer baru';
    END IF;

    denied := false;
    BEGIN PERFORM public.cbt_review_exam(a1);
    EXCEPTION WHEN SQLSTATE '55000' THEN denied := true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: pembahasan terbuka sebelum submit'; END IF;
    denied := false;
    BEGIN PERFORM public.cbt_save_answer(a1,q1,5);
    EXCEPTION WHEN SQLSTATE '22023' THEN denied := true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: opsi di luar 1-4 diterima'; END IF;
    denied := false;
    BEGIN PERFORM public.cbt_save_answer(a1,gen_random_uuid(),1);
    EXCEPTION WHEN SQLSTATE '22023' THEN denied := true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: soal di luar sesi diterima'; END IF;

    PERFORM public.cbt_save_answer(a1,q1,1);
    PERFORM public.cbt_save_answer(a1,q2,2);
    PERFORM public.cbt_save_answer(a1,q2,3);
    PERFORM public.cbt_save_answer(a1,q3,1);
    j := public.cbt_saved_answers(a1);
    IF jsonb_array_length(j->'questions')<>50 OR jsonb_array_length(j->'responses')<>3
      OR j->>'server_time' IS NULL OR j::text LIKE '%correct_option%' THEN
      RAISE EXCEPTION 'FAIL: lanjut ujian/jawaban tersimpan';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(j->'responses') r
      WHERE (r->>'question_id')::uuid=q2 AND (r->>'selected_option')::integer=3) THEN
      RAISE EXCEPTION 'FAIL: perubahan pilihan terakhir tidak disimpan';
    END IF;

    -- Pengguna lain tidak dapat membaca/menjawab/submit sesi yang bukan miliknya.
    PERFORM set_config('request.jwt.claim.sub',other_user::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',other_user,'role','authenticated')::text,true);
    denied := false;
    BEGIN PERFORM public.cbt_saved_answers(a1);
    EXCEPTION WHEN SQLSTATE '42501' THEN denied := true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: akun lain membaca sesi'; END IF;
    denied := false;
    BEGIN PERFORM public.cbt_save_answer(a1,q1,4);
    EXCEPTION WHEN SQLSTATE '42501' THEN denied := true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: akun lain mengubah jawaban'; END IF;
    denied := false;
    BEGIN PERFORM public.cbt_finish_exam(a1);
    EXCEPTION WHEN SQLSTATE '42501' THEN denied := true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: akun lain mengumpulkan ujian'; END IF;
    PERFORM set_config('request.jwt.claim.sub',u::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);

    -- Perubahan sumber tidak mengubah naskah atau kunci sesi yang sudah dimulai.
    UPDATE public.questions SET question_ja='NASKAH SUMBER SUDAH DIUBAH' WHERE id=q1;
    UPDATE public.answers SET correct_option=4,explanation_id='PEMBAHASAN SUMBER SUDAH DIUBAH' WHERE question_id=q1;
    DELETE FROM public.questions WHERE id=q50;
    j := public.cbt_saved_answers(a1);
    IF jsonb_array_length(j->'questions')<>50 OR j#>>'{questions,0,question_ja}'<>'Soal uji internal 1' THEN
      RAISE EXCEPTION 'FAIL: snapshot naskah berubah';
    END IF;
    result1 := public.cbt_finish_exam(a1);
    IF (result1->>'score_percent')::numeric<>4 OR (result1->>'correct')::integer<>2
      OR (result1->>'answered')::integer<>3 OR (result1->>'total_questions')::integer<>50
      OR result1->>'status'<>'submitted' THEN
      RAISE EXCEPTION 'FAIL: nilai harus 4%%; dua benar, tiga dijawab, 50 soal';
    END IF;
    result2 := public.cbt_finish_exam(a1);
    IF result1<>result2 THEN RAISE EXCEPTION 'FAIL: submit ulang mengubah hasil'; END IF;
    j := public.cbt_review_exam(a1);
    IF jsonb_array_length(j->'questions')<>50
      OR j#>>'{questions,0,correct_option}'<>'1'
      OR j#>>'{questions,0,explanation_id}'<>'Pembahasan uji 1'
      OR j#>>'{questions,49,explanation_id}'<>'Pembahasan uji 50' THEN
      RAISE EXCEPTION 'FAIL: hasil/bahasan tidak memakai snapshot lengkap';
    END IF;
    PERFORM set_config('request.jwt.claim.sub',other_user::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',other_user,'role','authenticated')::text,true);
    denied := false;
    BEGIN PERFORM public.cbt_review_exam(a1);
    EXCEPTION WHEN SQLSTATE '42501' THEN denied := true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: akun lain membuka pembahasan'; END IF;
    IF EXISTS (SELECT 1 FROM public.cbt_my_attempts() h WHERE h.attempt_id=a1) THEN
      RAISE EXCEPTION 'FAIL: hasil akun lain masuk riwayat';
    END IF;
    PERFORM set_config('request.jwt.claim.sub',u::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
    denied := false;
    BEGIN PERFORM public.cbt_save_answer(a1,q1,4);
    EXCEPTION WHEN SQLSTATE '55000' THEN denied := true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: jawaban setelah selesai bisa diubah'; END IF;

    UPDATE public.subscriptions SET revoked_at=clock_timestamp() WHERE id=sub;
    denied := false;
    BEGIN PERFORM public.cbt_review_exam(a1);
    EXCEPTION WHEN SQLSTATE '42501' THEN denied := true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: akses dicabut masih membuka pembahasan'; END IF;
    UPDATE public.subscriptions SET revoked_at=NULL WHERE id=sub;

    denied := false;
    BEGIN PERFORM public.cbt_start_exam(exam);
    EXCEPTION WHEN SQLSTATE '55000' THEN denied := true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: sesi baru menerima 49 soal'; END IF;
    SELECT count(*) INTO n FROM public.exam_attempts WHERE exam_set_id=exam;
    IF n<>1 THEN RAISE EXCEPTION 'FAIL: percobaan tidak valid meninggalkan sesi kosong'; END IF;
    INSERT INTO public.questions(id,exam_set_id,question_no,question_ja,options_ja)
      VALUES(q50,exam,50,'Soal uji internal 50','["Opsi A","Opsi B","Opsi C","Opsi D"]');
    INSERT INTO public.answers(question_id,correct_option,explanation_id) VALUES(q50,1,'');
    denied := false;
    BEGIN PERFORM public.cbt_start_exam(exam);
    EXCEPTION WHEN SQLSTATE '55000' THEN denied := true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: pembahasan kosong diterima'; END IF;
    UPDATE public.answers SET explanation_id='Pembahasan uji 50' WHERE question_id=q50;

    a2 := (public.cbt_start_exam(exam)->>'attempt_id')::uuid;
    IF a2=a1 THEN RAISE EXCEPTION 'FAIL: ujian baru memakai sesi selesai'; END IF;
    PERFORM public.cbt_save_answer(a2,q1,4);
    -- Simulasi waktu habis tanpa menunggu 70 menit; hanya fixture sementara.
    UPDATE public.exam_attempts SET started_at=clock_timestamp()-interval '71 minutes',
      deadline_at=clock_timestamp()-interval '1 second' WHERE id=a2;
    denied := false;
    BEGIN PERFORM public.cbt_save_answer(a2,q2,1);
    EXCEPTION WHEN SQLSTATE '55000' THEN denied := true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: jawaban setelah deadline diterima'; END IF;
    j := public.cbt_saved_answers(a2);
    IF j->>'status'<>'expired' OR jsonb_array_length(j->'questions')<>50 THEN
      RAISE EXCEPTION 'FAIL: sesi kedaluwarsa tidak ditutup saat dilanjutkan';
    END IF;
    j := public.cbt_review_exam(a2);
    IF (j->>'score_percent')::numeric<>2 OR (j->>'answered')::integer<>1
      OR j#>>'{questions,0,correct_option}'<>'4' THEN
      RAISE EXCEPTION 'FAIL: hasil otomatis waktu habis';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.cbt_my_attempts() h WHERE h.attempt_id=a2 AND h.status='expired' AND h.review_available) THEN
      RAISE EXCEPTION 'FAIL: riwayat hasil tidak tersedia';
    END IF;

    -- Uji izin role sungguhan: bukan hanya memeriksa GUC sub pengguna.
    denied := false;
    BEGIN
      EXECUTE 'SET LOCAL ROLE authenticated';
      EXECUTE 'SELECT correct_option FROM manabigon_private.cbt_attempt_items LIMIT 1';
    EXCEPTION WHEN insufficient_privilege THEN denied := true;
    END;
    EXECUTE 'RESET ROLE';
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: member membaca tabel kunci langsung'; END IF;
    denied := false;
    BEGIN
      EXECUTE 'SET LOCAL ROLE anon';
      PERFORM public.cbt_start_exam(exam);
    EXCEPTION WHEN insufficient_privilege THEN denied := true;
    END;
    EXECUTE 'RESET ROLE';
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: anon memiliki izin RPC premium'; END IF;

    IF has_schema_privilege('authenticated','manabigon_private','USAGE')
       OR has_table_privilege('authenticated','public.answers','SELECT')
       OR has_function_privilege('authenticated','manabigon_private.cbt_finalize(uuid)','EXECUTE') THEN
      RAISE EXCEPTION 'FAIL: hak akses internal terlalu luas';
    END IF;
    passed := true;
    RAISE EXCEPTION 'Rollback fixture pengujian sukses' USING ERRCODE='MB001';
  EXCEPTION WHEN SQLSTATE 'MB001' THEN
    NULL;
  END;

  IF NOT passed OR EXISTS (SELECT 1 FROM public.products WHERE id=prod)
    OR EXISTS (SELECT 1 FROM public.exam_attempts WHERE exam_set_id=exam)
    OR EXISTS (SELECT 1 FROM manabigon_private.cbt_attempt_items WHERE attempt_id IN (a1,a2)) THEN
    RAISE EXCEPTION 'FAIL: fixture pengujian tidak bersih';
  END IF;
  RAISE NOTICE 'PASS: 50 soal / 70 menit; izin akses, autosave, resume, deadline, nilai, pembahasan, snapshot, dan rollback.';
END;
$test$;

SELECT 'PASS' AS status, '50 soal / 70 menit' AS pengaturan,
       'Nilai 4% untuk 2 benar dari 50; hasil waktu habis 2%' AS hasil_uji,
       'Semua data uji dibatalkan; tidak ada transaksi/akses palsu tersimpan' AS pembersihan;
