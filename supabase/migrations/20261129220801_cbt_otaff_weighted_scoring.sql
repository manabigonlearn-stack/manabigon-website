-- MANABIGON: OTAFF weighted CBT, 50 questions / 200 points / pass at 130.
-- Created with Supabase CLI 3.4.0: migration new cbt_otaff_weighted_scoring.
-- Prerequisites: snapshot CBT, paid/device guards, admin test access.
-- Additive only: existing attempts retain their original scores and deadlines.
-- Existing attempts are tagged legacy_count_v1; new attempts use otaff_200_v1.
-- No content, administrator, payment, subscription, or device is seeded here.

ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS is_selected boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS scoring_group text,
  ADD COLUMN IF NOT EXISTS topic_code text,
  ADD COLUMN IF NOT EXISTS source_document text,
  ADD COLUMN IF NOT EXISTS source_page integer,
  ADD COLUMN IF NOT EXISTS classification_note text;

ALTER TABLE manabigon_private.cbt_attempt_items
  ADD COLUMN IF NOT EXISTS scoring_group text,
  ADD COLUMN IF NOT EXISTS topic_code text,
  ADD COLUMN IF NOT EXISTS points_possible smallint,
  ADD COLUMN IF NOT EXISTS source_document text,
  ADD COLUMN IF NOT EXISTS source_page integer,
  ADD COLUMN IF NOT EXISTS classification_note text;

ALTER TABLE public.exam_attempts
  ADD COLUMN IF NOT EXISTS scoring_version text NOT NULL DEFAULT 'legacy_count_v1',
  ADD COLUMN IF NOT EXISTS score_points integer,
  ADD COLUMN IF NOT EXISTS max_points integer,
  ADD COLUMN IF NOT EXISTS pass_points integer,
  ADD COLUMN IF NOT EXISTS passed boolean;

-- Weights are server constants, never accepted from a client or content import.
CREATE OR REPLACE FUNCTION manabigon_private.cbt_group_points(p_group text)
RETURNS smallint LANGUAGE sql IMMUTABLE STRICT SET search_path='' AS $fn$
  SELECT CASE p_group WHEN 'theory_a' THEN 3 WHEN 'theory_b' THEN 4
    WHEN 'practical_a' THEN 5 WHEN 'practical_b' THEN 5 END::smallint;
$fn$;

CREATE OR REPLACE FUNCTION manabigon_private.cbt_group_order(p_group text)
RETURNS integer LANGUAGE sql IMMUTABLE STRICT SET search_path='' AS $fn$
  SELECT CASE p_group WHEN 'theory_a' THEN 1 WHEN 'theory_b' THEN 2
    WHEN 'practical_a' THEN 3 WHEN 'practical_b' THEN 4 END;
$fn$;

CREATE OR REPLACE FUNCTION manabigon_private.cbt_metadata_valid(p_group text,p_topic text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path='' AS $fn$
  SELECT coalesce(
    (p_group='theory_a' AND p_topic IN ('process_basics','food_sanitation','occupational_safety'))
    OR (p_group='theory_b' AND p_topic IN ('quality_control','production_management','social_responsibility'))
    OR (p_group='practical_a' AND p_topic IN ('food_sanitation','occupational_safety'))
    OR (p_group='practical_b' AND p_topic IN ('quality_control','production_management')),false);
$fn$;

-- Normalized stem, options, and image distinguish questions; duplicate selected
-- content cannot count as separate exam slots. Catalog duplicates may be archived.
CREATE OR REPLACE FUNCTION manabigon_private.cbt_question_fingerprint(p_question text,p_options jsonb,p_image text)
RETURNS bytea LANGUAGE sql IMMUTABLE SET search_path='' AS $fn$
  SELECT pg_catalog.sha256(pg_catalog.convert_to(
    regexp_replace(lower(coalesce(p_question,'')),'[[:space:]　]+','','g')||chr(31)||
    coalesce((SELECT string_agg(v.normalized,chr(30) ORDER BY v.normalized)
      FROM (SELECT regexp_replace(lower(opt),'[[:space:]　]+','','g') AS normalized
        FROM jsonb_array_elements_text(coalesce(p_options,'[]'::jsonb)) opt) v),'')||chr(31)||
    coalesce(p_image,''),'UTF8'));
$fn$;

DO $constraints$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conrelid='public.questions'::regclass AND conname='questions_scoring_metadata_check') THEN
    ALTER TABLE public.questions ADD CONSTRAINT questions_scoring_metadata_check CHECK (
      (scoring_group IS NULL AND topic_code IS NULL)
      OR manabigon_private.cbt_metadata_valid(scoring_group,topic_code)
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conrelid='public.questions'::regclass AND conname='questions_source_page_check') THEN
    ALTER TABLE public.questions ADD CONSTRAINT questions_source_page_check CHECK (source_page>0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conrelid='manabigon_private.cbt_attempt_items'::regclass AND conname='cbt_items_scoring_metadata_check') THEN
    ALTER TABLE manabigon_private.cbt_attempt_items ADD CONSTRAINT cbt_items_scoring_metadata_check CHECK (
      (scoring_group IS NULL AND topic_code IS NULL AND points_possible IS NULL)
      OR (manabigon_private.cbt_metadata_valid(scoring_group,topic_code)
        AND points_possible IS NOT NULL
        AND points_possible=manabigon_private.cbt_group_points(scoring_group))
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conrelid='public.exam_attempts'::regclass AND conname='exam_attempts_scoring_version_check') THEN
    ALTER TABLE public.exam_attempts ADD CONSTRAINT exam_attempts_scoring_version_check CHECK (
      (scoring_version='legacy_count_v1' AND score_points IS NULL AND max_points IS NULL
        AND pass_points IS NULL AND passed IS NULL)
      OR (scoring_version='otaff_200_v1' AND max_points IS NOT NULL AND max_points=200
        AND pass_points IS NOT NULL AND pass_points=130
        AND ((score_points IS NULL AND passed IS NULL AND score_percent IS NULL)
          OR (score_points IS NOT NULL AND score_points BETWEEN 0 AND 200
            AND passed IS NOT NULL AND passed=(score_points>=pass_points)
            AND score_percent IS NOT NULL AND score_percent=round(100::numeric*score_points/max_points,2))))
    );
  END IF;
END;
$constraints$;

-- New starts require the selected catalog to satisfy the complete 15/20/7/8 plan.
-- Unselected original questions remain in the private catalog for traceability.
CREATE OR REPLACE FUNCTION manabigon_private.cbt_set_ready(p_set uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $fn$
  SELECT count(*)=50
    AND count(*) FILTER (WHERE q.scoring_group='theory_a')=15
    AND count(*) FILTER (WHERE q.scoring_group='theory_b')=20
    AND count(*) FILTER (WHERE q.scoring_group='practical_a')=7
    AND count(*) FILTER (WHERE q.scoring_group='practical_b')=8
    AND count(DISTINCT manabigon_private.cbt_question_fingerprint(q.question_ja,q.options_ja,q.image_path))=50
    AND count(*) FILTER (WHERE
      manabigon_private.cbt_metadata_valid(q.scoring_group,q.topic_code)
      AND nullif(btrim(q.source_document),'') IS NOT NULL AND q.source_page>0
      AND a.question_id IS NOT NULL AND btrim(coalesce(a.explanation_id,''))<>''
      AND btrim(q.question_ja)<>''
      AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(q.options_ja) opt
        WHERE jsonb_typeof(opt)<>'string' OR btrim(opt #>> '{}')='')
    )=50
  FROM public.questions q LEFT JOIN public.answers a ON a.question_id=q.id
  WHERE q.exam_set_id=p_set AND q.is_selected;
$fn$;

CREATE OR REPLACE FUNCTION manabigon_private.cbt_weighted_snapshot_ready(p_attempt uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $fn$
  SELECT count(*)=50 AND min(i.question_no)=1 AND max(i.question_no)=50
    AND count(*) FILTER (WHERE i.scoring_group='theory_a' AND i.points_possible=3)=15
    AND count(*) FILTER (WHERE i.scoring_group='theory_b' AND i.points_possible=4)=20
    AND count(*) FILTER (WHERE i.scoring_group='practical_a' AND i.points_possible=5)=7
    AND count(*) FILTER (WHERE i.scoring_group='practical_b' AND i.points_possible=5)=8
    AND sum(i.points_possible)=200
    AND count(DISTINCT manabigon_private.cbt_question_fingerprint(i.question_ja,i.options_ja,i.image_path))=50
    AND count(*) FILTER (WHERE
      manabigon_private.cbt_metadata_valid(i.scoring_group,i.topic_code)
      AND nullif(btrim(i.source_document),'') IS NOT NULL AND i.source_page>0
      AND btrim(coalesce(i.explanation_id,''))<>'' AND btrim(i.question_ja)<>''
      AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(i.options_ja) opt
        WHERE jsonb_typeof(opt)<>'string' OR btrim(opt #>> '{}')='')
    )=50
  FROM manabigon_private.cbt_attempt_items i WHERE i.attempt_id=p_attempt;
$fn$;

CREATE OR REPLACE FUNCTION manabigon_private.cbt_scoring_groups(p_attempt uuid)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $fn$
  SELECT CASE WHEN e.scoring_version='otaff_200_v1' THEN coalesce((
    SELECT jsonb_agg(jsonb_build_object(
      'scoring_group',g.scoring_group,'question_count',g.question_count,
      'max_points',g.max_points,'answered',g.answered,
      'score_points',CASE WHEN e.score_percent IS NOT NULL THEN g.score_points ELSE NULL END,
      'correct',CASE WHEN e.score_percent IS NOT NULL THEN g.correct ELSE NULL END
    ) ORDER BY manabigon_private.cbt_group_order(g.scoring_group))
    FROM (
      SELECT i.scoring_group,count(*)::integer AS question_count,
        sum(i.points_possible)::integer AS max_points,
        count(i.selected_option)::integer AS answered,
        sum(CASE WHEN i.selected_option=i.correct_option THEN i.points_possible ELSE 0 END)::integer AS score_points,
        count(*) FILTER (WHERE i.selected_option=i.correct_option)::integer AS correct
      FROM manabigon_private.cbt_attempt_items i WHERE i.attempt_id=e.id GROUP BY i.scoring_group
    ) g
  ),'[]'::jsonb) ELSE '[]'::jsonb END
  FROM public.exam_attempts e WHERE e.id=p_attempt;
$fn$;

CREATE OR REPLACE FUNCTION manabigon_private.cbt_questions(p_attempt uuid)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $fn$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'question_id',i.question_id,'question_no',i.question_no,'question_ja',i.question_ja,
    'options_ja',i.options_ja,'image_path',i.image_path,
    'scoring_group',CASE WHEN e.scoring_version='otaff_200_v1' THEN i.scoring_group ELSE NULL END,
    'topic_code',CASE WHEN e.scoring_version='otaff_200_v1' THEN i.topic_code ELSE NULL END,
    'points_possible',CASE WHEN e.scoring_version='otaff_200_v1' THEN i.points_possible ELSE NULL END
  ) ORDER BY i.question_no),'[]'::jsonb)
  FROM manabigon_private.cbt_attempt_items i JOIN public.exam_attempts e ON e.id=i.attempt_id
  WHERE i.attempt_id=p_attempt;
$fn$;

CREATE OR REPLACE FUNCTION manabigon_private.cbt_summary(p_attempt uuid)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $fn$
  SELECT jsonb_build_object(
    'attempt_id',e.id,'status',e.status,'score_percent',e.score_percent,
    'total_questions',count(i.question_id),'answered',count(i.selected_option),
    'correct',CASE WHEN e.score_percent IS NOT NULL THEN count(*) FILTER (WHERE i.selected_option=i.correct_option) ELSE NULL END,
    'submitted_at',e.submitted_at,'deadline_at',e.deadline_at,
    'review_available',count(i.question_id)>0 AND e.score_percent IS NOT NULL,
    'scoring_version',e.scoring_version,'score_points',e.score_points,
    'max_points',e.max_points,'pass_points',e.pass_points,'passed',e.passed,
    'scoring_groups',manabigon_private.cbt_scoring_groups(e.id)
  )
  FROM public.exam_attempts e LEFT JOIN manabigon_private.cbt_attempt_items i ON i.attempt_id=e.id
  WHERE e.id=p_attempt GROUP BY e.id;
$fn$;

CREATE OR REPLACE FUNCTION manabigon_private.cbt_finalize(p_attempt uuid)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $fn$
DECLARE
  v_attempt public.exam_attempts%ROWTYPE;
  v_total integer;
  v_correct integer;
  v_points integer;
  v_now timestamptz;
BEGIN
  SELECT * INTO v_attempt FROM public.exam_attempts WHERE id=p_attempt FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sesi ujian tidak tersedia' USING ERRCODE='42501'; END IF;
  -- Completed results are never regraded, including all pre-migration attempts.
  IF v_attempt.score_percent IS NOT NULL THEN RETURN manabigon_private.cbt_summary(v_attempt.id); END IF;
  IF v_attempt.status NOT IN ('in_progress','expired') THEN
    RAISE EXCEPTION 'Sesi ujian sudah ditutup' USING ERRCODE='55000';
  END IF;
  SELECT count(*)::integer,count(*) FILTER (WHERE selected_option=correct_option)::integer
    INTO v_total,v_correct FROM manabigon_private.cbt_attempt_items WHERE attempt_id=v_attempt.id;
  IF v_total=0 THEN RAISE EXCEPTION 'Sesi lama belum memiliki salinan soal. Hubungi admin.' USING ERRCODE='55000'; END IF;
  v_now:=clock_timestamp();
  IF v_attempt.scoring_version='otaff_200_v1' THEN
    IF NOT manabigon_private.cbt_weighted_snapshot_ready(v_attempt.id) THEN
      RAISE EXCEPTION 'Salinan soal/bobot ujian tidak lengkap. Hubungi admin.' USING ERRCODE='55000';
    END IF;
    SELECT sum(CASE WHEN selected_option=correct_option THEN points_possible ELSE 0 END)::integer
      INTO v_points FROM manabigon_private.cbt_attempt_items WHERE attempt_id=v_attempt.id;
    UPDATE public.exam_attempts SET
      status=CASE WHEN v_attempt.status='expired' OR v_now>=deadline_at THEN 'expired' ELSE 'submitted' END,
      submitted_at=v_now,score_points=v_points,score_percent=round(100::numeric*v_points/max_points,2),
      passed=(v_points>=pass_points)
    WHERE id=v_attempt.id;
  ELSE
    -- Grandfather in-progress legacy sessions: same count-based calculation as before.
    UPDATE public.exam_attempts SET
      status=CASE WHEN v_attempt.status='expired' OR v_now>=deadline_at THEN 'expired' ELSE 'submitted' END,
      submitted_at=v_now,score_percent=round(100::numeric*v_correct/v_total,2)
    WHERE id=v_attempt.id;
  END IF;
  RETURN manabigon_private.cbt_summary(v_attempt.id);
END;
$fn$;

CREATE OR REPLACE FUNCTION public.cbt_start_exam(p_set_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE
  v_user uuid:=auth.uid();
  v_attempt public.exam_attempts%ROWTYPE;
  v_now timestamptz;
BEGIN
  PERFORM manabigon_private.cbt_assert_device();
  IF v_user IS NULL OR p_set_id IS NULL THEN
    RAISE EXCEPTION 'Akses CBT tidak tersedia' USING ERRCODE='42501';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text||':'||p_set_id::text,0));
  IF NOT manabigon_private.cbt_has_access(v_user,p_set_id) THEN
    RAISE EXCEPTION 'Paket CBT belum aktif atau sudah berakhir' USING ERRCODE='42501';
  END IF;
  SELECT * INTO v_attempt FROM public.exam_attempts
    WHERE user_id=v_user AND exam_set_id=p_set_id AND status='in_progress'
    ORDER BY started_at DESC,id DESC LIMIT 1 FOR UPDATE;
  IF NOT FOUND THEN
    IF NOT manabigon_private.cbt_set_ready(p_set_id) THEN
      RAISE EXCEPTION 'Paket harus berisi 15/20/7/8 soal sesuai kelompok, dengan kunci dan pembahasan lengkap.' USING ERRCODE='55000';
    END IF;
    v_now:=clock_timestamp();
    INSERT INTO public.exam_attempts(user_id,exam_set_id,started_at,deadline_at,scoring_version,max_points,pass_points)
      VALUES(v_user,p_set_id,v_now,v_now+interval '70 minutes','otaff_200_v1',200,130)
      RETURNING * INTO v_attempt;
    -- One statement snapshots ALL selected questions with keys and metadata.
    -- LEFT JOIN fails closed if a selected question lost its answer concurrently.
    INSERT INTO manabigon_private.cbt_attempt_items(
      attempt_id,question_id,question_no,question_ja,options_ja,image_path,
      correct_option,question_id_translation,options_id_translation,explanation_id,reference_text,
      scoring_group,topic_code,points_possible,source_document,source_page,classification_note
    )
    SELECT v_attempt.id,q.id,
      row_number() OVER (ORDER BY manabigon_private.cbt_group_order(q.scoring_group),q.question_no,q.id)::integer,
      q.question_ja,q.options_ja,q.image_path,a.correct_option,a.question_id_translation,
      a.options_id_translation,a.explanation_id,a.reference_text,
      q.scoring_group,q.topic_code,manabigon_private.cbt_group_points(q.scoring_group),
      q.source_document,q.source_page,q.classification_note
    FROM public.questions q LEFT JOIN public.answers a ON a.question_id=q.id
    WHERE q.exam_set_id=p_set_id AND q.is_selected;
    IF NOT manabigon_private.cbt_weighted_snapshot_ready(v_attempt.id) THEN
      RAISE EXCEPTION 'Salinan ujian harus tepat 50 soal unik, 15/20/7/8, dan 200 poin.' USING ERRCODE='55000';
    END IF;
  END IF;
  -- Existing legacy/weighted attempts resume their own snapshot even after catalog changes.
  IF NOT EXISTS (SELECT 1 FROM manabigon_private.cbt_attempt_items WHERE attempt_id=v_attempt.id) THEN
    RAISE EXCEPTION 'Sesi lama belum memiliki salinan soal. Hubungi admin.' USING ERRCODE='55000';
  END IF;
  IF v_attempt.deadline_at<=clock_timestamp() THEN
    PERFORM manabigon_private.cbt_finalize(v_attempt.id);
    SELECT * INTO v_attempt FROM public.exam_attempts WHERE id=v_attempt.id;
  END IF;
  RETURN manabigon_private.cbt_summary(v_attempt.id)||jsonb_build_object(
    'attempt_id',v_attempt.id,'set_id',v_attempt.exam_set_id,'status',v_attempt.status,
    'deadline_at',v_attempt.deadline_at,'server_time',clock_timestamp(),
    'questions',manabigon_private.cbt_questions(v_attempt.id),
    'responses',manabigon_private.cbt_responses(v_attempt.id)
  );
END;
$fn$;


CREATE OR REPLACE FUNCTION public.cbt_saved_answers(p_attempt_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  RETURN manabigon_private.cbt_summary(v_attempt.id) || jsonb_build_object(
    'attempt_id', v_attempt.id, 'set_id', v_attempt.exam_set_id, 'status', v_attempt.status,
    'deadline_at', v_attempt.deadline_at, 'server_time', clock_timestamp(),
    'questions', manabigon_private.cbt_questions(v_attempt.id),
    'responses', manabigon_private.cbt_responses(v_attempt.id)
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.cbt_review_exam(p_attempt_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    'explanation_id', i.explanation_id, 'reference_text', i.reference_text,
    'scoring_group',CASE WHEN v_attempt.scoring_version='otaff_200_v1' THEN i.scoring_group ELSE NULL END,
    'topic_code',CASE WHEN v_attempt.scoring_version='otaff_200_v1' THEN i.topic_code ELSE NULL END,
    'points_possible',CASE WHEN v_attempt.scoring_version='otaff_200_v1' THEN i.points_possible ELSE NULL END,
    'points_earned',CASE WHEN v_attempt.scoring_version='otaff_200_v1'
      THEN CASE WHEN i.selected_option=i.correct_option THEN i.points_possible ELSE 0 END ELSE NULL END
  ) ORDER BY i.question_no) INTO v_review
  FROM manabigon_private.cbt_attempt_items i WHERE i.attempt_id = v_attempt.id;
  IF v_review IS NULL THEN
    RAISE EXCEPTION 'Hasil sesi lama belum memiliki salinan pembahasan.' USING ERRCODE = '55000';
  END IF;
  RETURN manabigon_private.cbt_summary(v_attempt.id) || jsonb_build_object('questions', v_review);
END;
$function$;

CREATE OR REPLACE FUNCTION public.cbt_my_attempts_v2()
 RETURNS TABLE(attempt_id uuid, set_id uuid, title text, status text, score_percent numeric, started_at timestamp with time zone, deadline_at timestamp with time zone, submitted_at timestamp with time zone, review_available boolean, scoring_version text, score_points integer, max_points integer, pass_points integer, passed boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
         ), e.scoring_version,e.score_points,e.max_points,e.pass_points,e.passed
  FROM public.exam_attempts e JOIN public.exam_sets s ON s.id = e.exam_set_id
  WHERE e.user_id = v_user AND manabigon_private.cbt_has_access(v_user, e.exam_set_id)
  ORDER BY e.started_at DESC, e.id DESC LIMIT 30;
END;
$function$;

-- The old cbt_my_attempts TABLE contract remains intact for existing clients.
-- New clients use v2; no public function needs DROP/CASCADE.
REVOKE ALL ON FUNCTION manabigon_private.cbt_group_points(text),
  manabigon_private.cbt_group_order(text),manabigon_private.cbt_metadata_valid(text,text),
  manabigon_private.cbt_question_fingerprint(text,jsonb,text),
  manabigon_private.cbt_set_ready(uuid),manabigon_private.cbt_weighted_snapshot_ready(uuid),
  manabigon_private.cbt_scoring_groups(uuid),manabigon_private.cbt_questions(uuid),
  manabigon_private.cbt_summary(uuid),manabigon_private.cbt_finalize(uuid)
  FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.cbt_start_exam(uuid),public.cbt_saved_answers(uuid),
  public.cbt_review_exam(uuid),public.cbt_my_attempts_v2()
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.cbt_start_exam(uuid),public.cbt_saved_answers(uuid),
  public.cbt_review_exam(uuid),public.cbt_my_attempts_v2() TO authenticated;

NOTIFY pgrst, 'reload schema';
