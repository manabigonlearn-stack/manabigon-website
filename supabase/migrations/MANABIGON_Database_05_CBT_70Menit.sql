-- MANABIGON CBT 05: 50 soal, 70 menit, dan pembahasan setelah ujian selesai.
-- Jalankan sebagai postgres di Supabase SQL Editor setelah Database 01-03.
-- Berkas ini tidak berisi soal premium, pembayaran, atau kredensial.
-- Dapat dijalankan kembali. Deadline sesi yang sudah ada tidak diubah.
BEGIN;

CREATE SCHEMA IF NOT EXISTS manabigon_private;
REVOKE ALL ON SCHEMA manabigon_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA manabigon_private TO service_role;

-- Salinan soal, kunci, pembahasan, dan jawaban untuk masing-masing sesi.
-- Tidak menggunakan FK ke questions: perubahan/penghapusan naskah sumber
-- tidak mengubah soal, nilai, atau pembahasan sesi yang sudah dimulai.
CREATE TABLE IF NOT EXISTS manabigon_private.cbt_attempt_items (
  attempt_id uuid NOT NULL REFERENCES public.exam_attempts(id) ON DELETE CASCADE,
  question_id uuid NOT NULL,
  question_no integer NOT NULL CHECK (question_no > 0),
  question_ja text NOT NULL,
  options_ja jsonb NOT NULL CHECK (
    jsonb_typeof(options_ja) = 'array' AND jsonb_array_length(options_ja) = 4
  ),
  image_path text,
  correct_option smallint NOT NULL CHECK (correct_option BETWEEN 1 AND 4),
  question_id_translation text,
  options_id_translation jsonb,
  explanation_id text,
  reference_text text,
  selected_option smallint CHECK (selected_option BETWEEN 1 AND 4),
  PRIMARY KEY (attempt_id, question_id),
  UNIQUE (attempt_id, question_no)
);
ALTER TABLE manabigon_private.cbt_attempt_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE manabigon_private.cbt_attempt_items FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE manabigon_private.cbt_attempt_items TO service_role;

-- Tunggu penyimpanan sesi lama yang sedang memegang lock sebelum menyalinnya.
DO $lock_legacy$
BEGIN
  PERFORM 1 FROM public.exam_attempts e
  WHERE e.status = 'in_progress' AND e.score_percent IS NULL
  ORDER BY e.id FOR UPDATE;
END;
$lock_legacy$;

-- Sesi lama yang masih berjalan memakai naskah yang tersedia saat migrasi.
-- Nilai/deadline lama tidak ditulis ulang. Hasil lama yang sudah selesai tanpa
-- salinan soal tetap tercatat, tetapi tidak diberi pembahasan yang direkonstruksi.
INSERT INTO manabigon_private.cbt_attempt_items (
  attempt_id, question_id, question_no, question_ja, options_ja, image_path,
  correct_option, question_id_translation, options_id_translation,
  explanation_id, reference_text, selected_option
)
SELECT e.id, q.id, q.question_no, q.question_ja, q.options_ja, q.image_path,
       a.correct_option, a.question_id_translation, a.options_id_translation,
       a.explanation_id, a.reference_text, r.selected_option
FROM public.exam_attempts e
JOIN public.questions q ON q.exam_set_id = e.exam_set_id
JOIN public.answers a ON a.question_id = q.id
LEFT JOIN public.exam_responses r ON r.attempt_id = e.id AND r.question_id = q.id
WHERE e.status = 'in_progress' AND e.score_percent IS NULL
  AND NOT EXISTS (SELECT 1 FROM manabigon_private.cbt_attempt_items i WHERE i.attempt_id = e.id)
  AND NOT EXISTS (
    SELECT 1 FROM public.questions q0 LEFT JOIN public.answers a0 ON a0.question_id = q0.id
    WHERE q0.exam_set_id = e.exam_set_id AND a0.question_id IS NULL
  );

UPDATE public.exam_sets e SET duration_minutes = 70
FROM public.products p
WHERE p.id = e.product_id AND p.kind = 'cbt' AND e.duration_minutes <> 70;

CREATE OR REPLACE FUNCTION manabigon_private.cbt_has_access(p_user uuid, p_set uuid)
RETURNS boolean LANGUAGE sql VOLATILE SET search_path = '' AS $fn$
  SELECT p_user IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.exam_sets e
    JOIN public.products pr ON pr.id = e.product_id
    JOIN public.subscriptions s ON s.product_id = e.product_id AND s.user_id = p_user
    JOIN public.orders o ON o.id = s.order_id AND o.user_id = s.user_id AND o.product_id = s.product_id
    WHERE e.id = p_set AND e.is_active AND pr.is_active AND pr.kind = 'cbt'
      AND s.revoked_at IS NULL AND s.starts_at <= clock_timestamp()
      AND (s.expires_at IS NULL OR s.expires_at > clock_timestamp())
      AND o.status = 'paid' AND o.amount_yen > 0
      AND EXISTS (
        SELECT 1 FROM public.payments pay
        WHERE pay.order_id = o.id AND pay.status = 'verified' AND pay.amount_yen = o.amount_yen
      )
  );
$fn$;

CREATE OR REPLACE FUNCTION manabigon_private.cbt_set_ready(p_set uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $fn$
  SELECT count(*) = 50 AND min(q.question_no) = 1 AND max(q.question_no) = 50
    AND count(*) FILTER (
      WHERE a.question_id IS NOT NULL AND btrim(coalesce(a.explanation_id, '')) <> ''
        AND btrim(q.question_ja) <> ''
        AND NOT EXISTS (
          SELECT 1 FROM jsonb_array_elements(q.options_ja) opt
          WHERE jsonb_typeof(opt) <> 'string' OR btrim(opt #>> '{}') = ''
        )
    ) = 50
  FROM public.questions q LEFT JOIN public.answers a ON a.question_id = q.id
  WHERE q.exam_set_id = p_set;
$fn$;

CREATE OR REPLACE FUNCTION manabigon_private.cbt_questions(p_attempt uuid)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = '' AS $fn$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'question_id', i.question_id, 'question_no', i.question_no,
    'question_ja', i.question_ja, 'options_ja', i.options_ja, 'image_path', i.image_path
  ) ORDER BY i.question_no), '[]'::jsonb)
  FROM manabigon_private.cbt_attempt_items i WHERE i.attempt_id = p_attempt;
$fn$;

CREATE OR REPLACE FUNCTION manabigon_private.cbt_responses(p_attempt uuid)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = '' AS $fn$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'question_id', i.question_id, 'selected_option', i.selected_option
  ) ORDER BY i.question_no) FILTER (WHERE i.selected_option IS NOT NULL), '[]'::jsonb)
  FROM manabigon_private.cbt_attempt_items i WHERE i.attempt_id = p_attempt;
$fn$;

CREATE OR REPLACE FUNCTION manabigon_private.cbt_summary(p_attempt uuid)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = '' AS $fn$
  SELECT jsonb_build_object(
    'attempt_id', e.id, 'status', e.status, 'score_percent', e.score_percent,
    'total_questions', count(i.question_id), 'answered', count(i.selected_option),
    'correct', count(*) FILTER (WHERE i.selected_option = i.correct_option),
    'submitted_at', e.submitted_at, 'deadline_at', e.deadline_at,
    'review_available', count(i.question_id) > 0 AND e.score_percent IS NOT NULL
  )
  FROM public.exam_attempts e
  LEFT JOIN manabigon_private.cbt_attempt_items i ON i.attempt_id = e.id
  WHERE e.id = p_attempt GROUP BY e.id;
$fn$;

-- Hanya dipanggil dari RPC setelah autentikasi dan pemeriksaan akses.
CREATE OR REPLACE FUNCTION manabigon_private.cbt_finalize(p_attempt uuid)
RETURNS jsonb LANGUAGE plpgsql SET search_path = '' AS $fn$
DECLARE
  v_attempt public.exam_attempts%ROWTYPE;
  v_total integer;
  v_correct integer;
  v_now timestamptz;
BEGIN
  SELECT * INTO v_attempt FROM public.exam_attempts WHERE id = p_attempt FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sesi ujian tidak tersedia' USING ERRCODE = '42501'; END IF;
  IF v_attempt.score_percent IS NOT NULL THEN
    RETURN manabigon_private.cbt_summary(v_attempt.id);
  END IF;
  IF v_attempt.status NOT IN ('in_progress', 'expired') THEN
    RAISE EXCEPTION 'Sesi ujian sudah ditutup' USING ERRCODE = '55000';
  END IF;
  SELECT count(*)::integer,
         count(*) FILTER (WHERE selected_option = correct_option)::integer
  INTO v_total, v_correct
  FROM manabigon_private.cbt_attempt_items WHERE attempt_id = v_attempt.id;
  IF v_total = 0 THEN
    RAISE EXCEPTION 'Sesi lama belum memiliki salinan soal. Hubungi admin.' USING ERRCODE = '55000';
  END IF;
  v_now := clock_timestamp();
  UPDATE public.exam_attempts
  SET status = CASE WHEN v_attempt.status = 'expired' OR v_now >= deadline_at THEN 'expired' ELSE 'submitted' END,
      submitted_at = v_now,
      score_percent = round(100::numeric * v_correct / v_total, 2)
  WHERE id = v_attempt.id;
  RETURN manabigon_private.cbt_summary(v_attempt.id);
END;
$fn$;

-- Penambahan question_count mengubah tipe hasil fungsi lama.
-- Tanpa CASCADE: dependensi eksternal yang tidak dikenal tidak dihapus.
DROP FUNCTION IF EXISTS public.cbt_available_sets();
CREATE FUNCTION public.cbt_available_sets()
RETURNS TABLE (set_id uuid, title text, duration_minutes integer, question_count integer)
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = '' AS $fn$
  SELECT e.id, e.title, 70, 50
  FROM public.exam_sets e
  WHERE manabigon_private.cbt_has_access(auth.uid(), e.id)
    AND manabigon_private.cbt_set_ready(e.id)
  ORDER BY e.title, e.id;
$fn$;

CREATE OR REPLACE FUNCTION public.cbt_start_exam(p_set_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE
  v_user uuid := auth.uid();
  v_attempt public.exam_attempts%ROWTYPE;
  v_now timestamptz;
  v_count integer;
BEGIN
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

-- Helper tidak dapat dipanggil peserta, bahkan dengan menebak nama/schema.
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA manabigon_private FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cbt_available_sets(), public.cbt_start_exam(uuid),
  public.cbt_save_answer(uuid,uuid,integer), public.cbt_saved_answers(uuid),
  public.cbt_finish_exam(uuid), public.cbt_review_exam(uuid), public.cbt_my_attempts()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cbt_available_sets(), public.cbt_start_exam(uuid),
  public.cbt_save_answer(uuid,uuid,integer), public.cbt_saved_answers(uuid),
  public.cbt_finish_exam(uuid), public.cbt_review_exam(uuid), public.cbt_my_attempts()
  TO authenticated;

COMMIT;
NOTIFY pgrst, 'reload schema';

-- guest_access harus false; member_access harus true untuk tujuh RPC berikut.
SELECT f AS function_name,
       has_function_privilege('anon', f, 'EXECUTE') AS guest_access,
       has_function_privilege('authenticated', f, 'EXECUTE') AS member_access
FROM unnest(ARRAY[
  'public.cbt_available_sets()', 'public.cbt_start_exam(uuid)',
  'public.cbt_save_answer(uuid,uuid,integer)', 'public.cbt_saved_answers(uuid)',
  'public.cbt_finish_exam(uuid)', 'public.cbt_review_exam(uuid)', 'public.cbt_my_attempts()'
]) AS t(f);
