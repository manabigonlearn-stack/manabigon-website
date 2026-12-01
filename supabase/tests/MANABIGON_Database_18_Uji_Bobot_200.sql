-- MANABIGON 18: rollback test for weighted OTAFF scoring.
-- Run as postgres after cbt_admin_multidevice. No owner email is needed.
-- Uses isolated synthetic Auth users/sessions, catalog, attempts, and a participant payment fixture.
-- All fixtures are rolled back. No real participant, session, or device is edited.

DO $test$
DECLARE
  u uuid:=gen_random_uuid();
  other_u uuid:=gen_random_uuid();
  sess uuid:=gen_random_uuid();
  second_admin_session uuid:=gen_random_uuid();
  other_sess uuid:=gen_random_uuid();
  prod uuid:=gen_random_uuid();
  exam uuid:=gen_random_uuid();
  a uuid;
  a_expired uuid;
  a_legacy uuid;
  a_completed uuid;
  q1 uuid;
  q2 uuid;
  q15 uuid;
  q50 uuid;
  q_archive uuid;
  v_q record;
  j jsonb;
  result1 jsonb;
  before_deadline timestamptz;
  before_completed jsonb;
  expected integer;
  expected_correct integer;
  denied boolean;
  passed_test boolean:=false;
  baseline jsonb:='{}'::jsonb;
  relation_name text;
  n bigint;
  query_text text;
  queries text[];
  tables text[]:=ARRAY['auth.users','auth.sessions','public.profiles','public.products',
    'public.exam_sets','public.questions','public.answers','public.orders','public.payments',
    'public.subscriptions','public.exam_attempts','manabigon_private.cbt_attempt_items',
    'manabigon_private.cbt_devices','manabigon_private.cbt_device_audit',
    'manabigon_private.cbt_admins','manabigon_private.cbt_admin_events'];
BEGIN
  FOREACH relation_name IN ARRAY tables LOOP
    EXECUTE format('SELECT count(*) FROM %s',relation_name) INTO n;
    baseline:=baseline||jsonb_build_object(relation_name,n);
  END LOOP;
  BEGIN
    INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES
      (u,'weighted-admin-'||u::text||'@example.invalid',clock_timestamp(),'{}'),
      (other_u,'weighted-member-'||other_u::text||'@example.invalid',clock_timestamp(),'{"is_admin":true}');
    INSERT INTO auth.sessions(id,user_id,created_at,not_after) VALUES
      (sess,u,clock_timestamp(),NULL),(second_admin_session,u,clock_timestamp(),NULL),(other_sess,other_u,clock_timestamp(),NULL);
    INSERT INTO manabigon_private.cbt_admins(user_id,is_active,note) VALUES(u,true,'Weighted rollback fixture');
    INSERT INTO public.products(id,name,kind,is_active) VALUES(prod,'WEIGHTED ROLLBACK FIXTURE','cbt',true);
    INSERT INTO public.exam_sets(id,product_id,title,duration_minutes,is_active)
      VALUES(exam,prod,'WEIGHTED ROLLBACK 50/200',70,true);
    INSERT INTO public.questions(id,exam_set_id,question_no,question_ja,options_ja,
      scoring_group,topic_code,source_document,source_page,classification_note)
    SELECT gen_random_uuid(),exam,k,'Synthetic weighted question '||k,
      '["Correct","Wrong B","Wrong C","Wrong D"]'::jsonb,
      CASE WHEN k<=15 THEN 'theory_a' WHEN k<=35 THEN 'theory_b'
        WHEN k<=42 THEN 'practical_a' ELSE 'practical_b' END,
      CASE WHEN k<=15 THEN 'process_basics' WHEN k<=35 THEN 'quality_control'
        WHEN k<=42 THEN 'food_sanitation' ELSE 'production_management' END,
      'Synthetic test fixture',k,'Test metadata, not production content'
    FROM generate_series(1,50) k;
    INSERT INTO public.answers(question_id,correct_option,question_id_translation,options_id_translation,explanation_id,reference_text)
    SELECT id,1,'Synthetic translation '||question_no,'["A","B","C","D"]'::jsonb,
      'Synthetic explanation '||question_no,'Synthetic test fixture'
    FROM public.questions WHERE exam_set_id=exam;
    SELECT id INTO q1 FROM public.questions WHERE exam_set_id=exam AND question_no=1;
    SELECT id INTO q2 FROM public.questions WHERE exam_set_id=exam AND question_no=2;
    SELECT id INTO q15 FROM public.questions WHERE exam_set_id=exam AND question_no=15;
    SELECT id INTO q50 FROM public.questions WHERE exam_set_id=exam AND question_no=50;
    -- An unselected catalog copy does not become an extra exam slot.
    INSERT INTO public.questions(exam_set_id,question_no,question_ja,options_ja,is_selected,
      scoring_group,topic_code,source_document,source_page)
    SELECT exam,51,question_ja,options_ja,false,scoring_group,topic_code,source_document,source_page
      FROM public.questions WHERE id=q1 RETURNING id INTO q_archive;
    INSERT INTO public.answers(question_id,correct_option,explanation_id) VALUES(q_archive,1,'Archived duplicate');

    PERFORM set_config('request.jwt.claim.sub',other_u::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',other_u,'session_id',other_sess,
      'role','authenticated','user_metadata',jsonb_build_object('is_admin',true))::text,true);
    PERFORM set_config('request.headers',jsonb_build_object('x-manabigon-device',repeat('a',64))::text,true);
    denied:=false;
    BEGIN EXECUTE 'SET LOCAL ROLE authenticated'; PERFORM public.cbt_my_attempts_v2();
    EXCEPTION WHEN SQLSTATE 'MBD05' THEN denied:=true; END;
    EXECUTE 'RESET ROLE';
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: forged metadata/unpaid user opens new history'; END IF;
    denied:=false;
    BEGIN EXECUTE 'SET LOCAL ROLE anon'; PERFORM public.cbt_my_attempts_v2();
    EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
    EXECUTE 'RESET ROLE';
    IF NOT denied OR has_function_privilege('authenticated','manabigon_private.cbt_finalize(uuid)','EXECUTE')
      OR has_function_privilege('authenticated','manabigon_private.cbt_scoring_groups(uuid)','EXECUTE')
      OR has_column_privilege('authenticated','public.questions','scoring_group','SELECT')
      OR has_table_privilege('authenticated','manabigon_private.cbt_attempt_items','UPDATE') THEN
      RAISE EXCEPTION 'FAIL: new metadata or scoring helpers are publicly accessible';
    END IF;

    PERFORM set_config('request.jwt.claim.sub',u::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',u,'session_id',sess,'role','authenticated')::text,true);
    PERFORM public.cbt_register_device('Weighted fixture browser');
    IF NOT manabigon_private.cbt_set_ready(exam) THEN RAISE EXCEPTION 'FAIL: valid15/20/7/8 not ready'; END IF;

    -- Strict selection: 51 slots, wrong group counts, or duplicated content fail closed.
    UPDATE public.questions SET is_selected=true WHERE id=q_archive;
    denied:=false;
    BEGIN PERFORM public.cbt_start_exam(exam);
    EXCEPTION WHEN SQLSTATE '55000' THEN denied:=true; END;
    IF NOT denied OR manabigon_private.cbt_set_ready(exam) THEN RAISE EXCEPTION 'FAIL: more than50 selected accepted'; END IF;
    UPDATE public.questions SET is_selected=false WHERE id=q_archive;
    UPDATE public.questions SET scoring_group='theory_b',topic_code='quality_control' WHERE id=q15;
    denied:=false;
    BEGIN PERFORM public.cbt_start_exam(exam);
    EXCEPTION WHEN SQLSTATE '55000' THEN denied:=true; END;
    IF NOT denied OR manabigon_private.cbt_set_ready(exam) THEN RAISE EXCEPTION 'FAIL:14/21/7/8 accepted'; END IF;
    UPDATE public.questions SET scoring_group='theory_a',topic_code='process_basics' WHERE id=q15;
    UPDATE public.questions SET question_ja=' Synthetic   weighted question 1 ',
      options_ja='["Wrong D","Wrong C","Wrong B","Correct"]'::jsonb WHERE id=q2;
    denied:=false;
    BEGIN PERFORM public.cbt_start_exam(exam);
    EXCEPTION WHEN SQLSTATE '55000' THEN denied:=true; END;
    IF NOT denied OR manabigon_private.cbt_set_ready(exam) THEN RAISE EXCEPTION 'FAIL: normalized duplicate accepted'; END IF;
    UPDATE public.questions SET question_ja='Synthetic weighted question 2',
      options_ja='["Correct","Wrong B","Wrong C","Wrong D"]'::jsonb WHERE id=q2;
    denied:=false;
    BEGIN UPDATE public.questions SET scoring_group='practical_a',topic_code='social_responsibility' WHERE id=q1;
    EXCEPTION WHEN check_violation THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: incompatible topic/group accepted'; END IF;
    IF EXISTS (SELECT 1 FROM public.exam_attempts WHERE exam_set_id=exam) THEN
      RAISE EXCEPTION 'FAIL: rejected starts left an attempt';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.cbt_available_sets() e WHERE e.set_id=exam AND e.duration_minutes=70 AND e.question_count=50) THEN
      RAISE EXCEPTION 'FAIL: weighted set absent after repairs';
    END IF;

    FOREACH expected IN ARRAY ARRAY[0,129,130,200] LOOP
      EXECUTE 'SET LOCAL ROLE authenticated';
      j:=public.cbt_start_exam(exam);
      EXECUTE 'RESET ROLE';
      a:=(j->>'attempt_id')::uuid;
      before_deadline:=(j->>'deadline_at')::timestamptz;
      IF j->>'scoring_version'<>'otaff_200_v1' OR (j->>'max_points')::integer<>200
        OR (j->>'pass_points')::integer<>130 OR j->>'score_points' IS NOT NULL OR j->>'passed' IS NOT NULL
        OR j->>'correct' IS NOT NULL OR jsonb_array_length(j->'questions')<>50
        OR (SELECT sum((g->>'max_points')::integer) FROM jsonb_array_elements(j->'scoring_groups') g)<>200
        OR EXISTS (SELECT 1 FROM jsonb_array_elements(j->'scoring_groups') g
          WHERE g->>'score_points' IS NOT NULL OR g->>'correct' IS NOT NULL)
        OR EXISTS (SELECT 1 FROM jsonb_array_elements(j->'questions') x
          WHERE x ? 'correct_option' OR x ? 'explanation_id' OR x ? 'points_earned'
            OR (x->>'points_possible')::integer NOT IN(3,4,5))
        OR NOT EXISTS (SELECT 1 FROM public.exam_attempts e WHERE e.id=a
          AND e.deadline_at-e.started_at=interval '70 minutes') THEN
        RAISE EXCEPTION 'FAIL: weighted start contract, timer, or early answer leakage';
      END IF;
      IF (public.cbt_start_exam(exam)->>'attempt_id')::uuid<>a THEN RAISE EXCEPTION 'FAIL: repeatedstart resets attempt'; END IF;
      denied:=false;
      BEGIN PERFORM public.cbt_review_exam(a);
      EXCEPTION WHEN SQLSTATE '55000' THEN denied:=true; END;
      IF NOT denied THEN RAISE EXCEPTION 'FAIL: review before submission'; END IF;
      denied:=false;
      BEGIN EXECUTE format('SELECT public.cbt_save_answer(p_attempt_id=>%L::uuid,p_question_id=>%L::uuid,p_selected_option=>1,p_score_points=>200)',a,q1);
      EXCEPTION WHEN undefined_function THEN denied:=true; END;
      IF NOT denied THEN RAISE EXCEPTION 'FAIL: save accepts client-supplied points'; END IF;
      denied:=false;
      BEGIN EXECUTE 'SET LOCAL ROLE authenticated';
        UPDATE public.exam_attempts SET score_points=200,score_percent=100,passed=true WHERE id=a;
      EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
      EXECUTE 'RESET ROLE';
      IF NOT denied THEN RAISE EXCEPTION 'FAIL: client writes score directly'; END IF;

      IF expected=0 THEN
        PERFORM public.cbt_save_answer(a,q1,2); -- One wrong; other49 unanswered.
        expected_correct:=0;
      ELSE
        expected_correct:=0;
        FOR v_q IN SELECT i.question_id,i.question_no,i.scoring_group
          FROM manabigon_private.cbt_attempt_items i WHERE i.attempt_id=a ORDER BY i.question_no LOOP
          IF expected=200
            OR (expected=129 AND ((v_q.scoring_group='theory_a' AND v_q.question_no<=13)
              OR v_q.scoring_group='theory_b' OR (v_q.scoring_group='practical_a' AND v_q.question_no<=37)))
            OR (expected=130 AND (v_q.scoring_group IN ('theory_a','theory_b') OR v_q.question_no=36)) THEN
            PERFORM public.cbt_save_answer(a,v_q.question_id,1);
            expected_correct:=expected_correct+1;
          END IF;
        END LOOP;
      END IF;
      j:=public.cbt_saved_answers(a);
      IF j->>'correct' IS NOT NULL OR j->>'score_points' IS NOT NULL
        OR EXISTS (SELECT 1 FROM jsonb_array_elements(j->'scoring_groups') g WHERE g->>'correct' IS NOT NULL OR g->>'score_points' IS NOT NULL) THEN
        RAISE EXCEPTION 'FAIL: saved response reveals correctness before finish';
      END IF;
      IF expected=129 THEN
        -- Edit source group/weight/key/explanation after start; the snapshot must win.
        UPDATE public.questions SET scoring_group='theory_b',topic_code='quality_control',
          question_ja='Changed source question',source_page=999 WHERE id=q1;
        UPDATE public.answers SET correct_option=2,explanation_id='Changed source explanation' WHERE question_id=q1;
        UPDATE public.questions SET is_selected=false WHERE id=q50;
        IF manabigon_private.cbt_set_ready(exam) THEN RAISE EXCEPTION 'FAIL: changed incompletecatalog ready'; END IF;
        j:=public.cbt_saved_answers(a);
        IF j#>>'{questions,0,scoring_group}'<>'theory_a' OR (j#>>'{questions,0,points_possible}')::integer<>3
          OR j#>>'{questions,0,question_ja}'<>'Synthetic weighted question 1'
          OR (j->>'deadline_at')::timestamptz<>before_deadline
          OR (public.cbt_start_exam(exam)->>'attempt_id')::uuid<>a THEN
          RAISE EXCEPTION 'FAIL: source edit changed active snapshot/timer or blocked resume';
        END IF;
      END IF;
      result1:=public.cbt_finish_exam(a);
      IF (result1->>'score_points')::integer<>expected OR (result1->>'max_points')::integer<>200
        OR (result1->>'pass_points')::integer<>130 OR (result1->>'passed')::boolean<>(expected>=130)
        OR (result1->>'correct')::integer<>expected_correct
        OR (result1->>'score_percent')::numeric<>round(expected::numeric/2,2)
        OR (SELECT sum((g->>'score_points')::integer) FROM jsonb_array_elements(result1->'scoring_groups') g)<>expected
        OR result1 IS DISTINCT FROM public.cbt_finish_exam(a) THEN
        RAISE EXCEPTION 'FAIL: boundary %, weighted sum, pass threshold, or idempotence',expected;
      END IF;
      j:=public.cbt_review_exam(a);
      IF (SELECT sum((x->>'points_earned')::integer) FROM jsonb_array_elements(j->'questions') x)<>expected
        OR jsonb_array_length(j->'questions')<>50
        OR EXISTS (SELECT 1 FROM jsonb_array_elements(j->'questions') x
          WHERE x->>'correct_option' IS NULL OR nullif(btrim(x->>'explanation_id'),'') IS NULL)
        OR NOT EXISTS (SELECT 1 FROM public.cbt_my_attempts_v2() h WHERE h.attempt_id=a
          AND h.scoring_version='otaff_200_v1' AND h.score_points=expected AND h.max_points=200
          AND h.pass_points=130 AND h.passed=(expected>=130) AND h.review_available) THEN
        RAISE EXCEPTION 'FAIL: review or history weighted metadata';
      END IF;
      IF expected=129 THEN
        IF (j#>>'{questions,0,correct_option}')::integer<>1 OR j#>>'{questions,0,explanation_id}'<>'Synthetic explanation 1' THEN
          RAISE EXCEPTION 'FAIL: sourcekey edit changed completed review';
        END IF;
        UPDATE public.questions SET scoring_group='theory_a',topic_code='process_basics',
          question_ja='Synthetic weighted question 1',source_page=1 WHERE id=q1;
        UPDATE public.answers SET correct_option=1,explanation_id='Synthetic explanation 1' WHERE question_id=q1;
        UPDATE public.questions SET is_selected=true WHERE id=q50;
      END IF;
    END LOOP;

    -- Completed legacy results are frozen; in-progress legacy sessions retain count grading.
    INSERT INTO public.exam_attempts(user_id,exam_set_id,started_at,deadline_at,submitted_at,status,score_percent)
    VALUES(u,exam,clock_timestamp()-interval '2 hours',clock_timestamp()-interval '50 minutes',
      clock_timestamp()-interval '1 hour','submitted',64) RETURNING id INTO a_completed;
    INSERT INTO public.exam_attempts(user_id,exam_set_id,started_at,deadline_at)
    VALUES(u,exam,clock_timestamp(),clock_timestamp()+interval '40 minutes') RETURNING id INTO a_legacy;
    INSERT INTO manabigon_private.cbt_attempt_items(attempt_id,question_id,question_no,question_ja,options_ja,
      correct_option,explanation_id,selected_option)
    SELECT a_id,q.id,q.question_no,q.question_ja,q.options_ja,1,'Legacy snapshot explanation',
      CASE WHEN a_id=a_completed AND q.question_no<=32 THEN 1 WHEN a_id=a_legacy AND q.question_no<=3 THEN 1 ELSE NULL END
    FROM public.questions q CROSS JOIN unnest(ARRAY[a_completed,a_legacy]) a_id
    WHERE q.exam_set_id=exam AND q.is_selected;
    SELECT to_jsonb(e) INTO before_completed FROM public.exam_attempts e WHERE e.id=a_completed;
    SELECT deadline_at INTO before_deadline FROM public.exam_attempts WHERE id=a_legacy;
    UPDATE public.questions SET is_selected=false WHERE id=q50;
    j:=public.cbt_start_exam(exam);
    IF (j->>'attempt_id')::uuid<>a_legacy OR j->>'scoring_version'<>'legacy_count_v1'
      OR j->>'max_points' IS NOT NULL OR j->>'pass_points' IS NOT NULL OR j->>'score_points' IS NOT NULL OR j->>'passed' IS NOT NULL
      OR j->'scoring_groups'<>'[]'::jsonb OR (j->>'deadline_at')::timestamptz<>before_deadline
      OR jsonb_array_length(j->'questions')<>50
      OR EXISTS (SELECT 1 FROM jsonb_array_elements(j->'questions') x WHERE x->>'points_possible' IS NOT NULL) THEN
      RAISE EXCEPTION 'FAIL: legacyactive lost snapshot/deadline/scoring while catalogchanged';
    END IF;
    PERFORM public.cbt_save_answer(a_legacy,q15,1);
    j:=public.cbt_finish_exam(a_legacy);
    IF (j->>'score_percent')::numeric<>8 OR (j->>'correct')::integer<>4 OR j->>'score_points' IS NOT NULL
      OR j->>'passed' IS NOT NULL OR j->>'scoring_version'<>'legacy_count_v1' THEN
      RAISE EXCEPTION 'FAIL: grandfathered active attempt no longer uses count grading';
    END IF;
    j:=public.cbt_finish_exam(a_completed);
    IF (j->>'score_percent')::numeric<>64 OR j->>'score_points' IS NOT NULL OR j->>'passed' IS NOT NULL
      OR (SELECT to_jsonb(e) FROM public.exam_attempts e WHERE e.id=a_completed) IS DISTINCT FROM before_completed
      OR EXISTS (SELECT 1 FROM jsonb_array_elements(public.cbt_review_exam(a_completed)->'questions') x
        WHERE x->>'points_earned' IS NOT NULL OR x->>'points_possible' IS NOT NULL)
      OR NOT EXISTS (SELECT 1 FROM public.cbt_my_attempts_v2() h WHERE h.attempt_id=a_completed
        AND h.scoring_version='legacy_count_v1' AND h.score_points IS NULL AND h.passed IS NULL) THEN
      RAISE EXCEPTION 'FAIL: legacy completed score changed or retroactive pass assigned';
    END IF;
    UPDATE public.questions SET is_selected=true WHERE id=q50;

    -- Expiry still blocks saving; history finalizes using the snapshot weights.
    a_expired:=(public.cbt_start_exam(exam)->>'attempt_id')::uuid;
    PERFORM public.cbt_save_answer(a_expired,q50,1);
    UPDATE public.exam_attempts SET started_at=clock_timestamp()-interval '71 minutes',
      deadline_at=clock_timestamp()-interval '1 minute' WHERE id=a_expired;
    denied:=false;
    BEGIN PERFORM public.cbt_save_answer(a_expired,q1,1);
    EXCEPTION WHEN SQLSTATE '55000' THEN denied:=true; END;
    IF NOT denied OR NOT EXISTS (SELECT 1 FROM public.cbt_my_attempts_v2() h
      WHERE h.attempt_id=a_expired AND h.status='expired' AND h.score_points=5 AND NOT h.passed) THEN
      RAISE EXCEPTION 'FAIL: expiry/save guard or timed weighted grading';
    END IF;
    j:=public.cbt_review_exam(a_expired);
    IF (j->>'score_points')::integer<>5 OR jsonb_array_length(j->'questions')<>50 THEN
      RAISE EXCEPTION 'FAIL: expired weighted review';
    END IF;

    -- A second authorized account still cannot see another account's attempt.
    INSERT INTO manabigon_private.cbt_admins(user_id,is_active,note) VALUES(other_u,true,'Owner-isolation fixture');
    PERFORM set_config('request.jwt.claim.sub',other_u::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',other_u,'session_id',other_sess,'role','authenticated')::text,true);
    PERFORM set_config('request.headers',jsonb_build_object('x-manabigon-device',repeat('b',64))::text,true);
    PERFORM public.cbt_register_device('Other fixture browser');
    denied:=false;
    BEGIN PERFORM public.cbt_review_exam(a_expired);
    EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
    IF NOT denied OR EXISTS (SELECT 1 FROM public.cbt_my_attempts_v2() h WHERE h.attempt_id=a_expired) THEN
      RAISE EXCEPTION 'FAIL: cross-account history/review leak';
    END IF;
    PERFORM set_config('request.jwt.claim.sub',u::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',u,'session_id',sess,'role','authenticated')::text,true);
    queries:=ARRAY['SELECT * FROM public.cbt_available_sets()',
      format('SELECT public.cbt_start_exam(%L::uuid)',exam),
      format('SELECT public.cbt_save_answer(%L::uuid,%L::uuid,1)',a_expired,q1),
      format('SELECT public.cbt_saved_answers(%L::uuid)',a_expired),
      format('SELECT public.cbt_finish_exam(%L::uuid)',a_expired),
      format('SELECT public.cbt_review_exam(%L::uuid)',a_expired),
      'SELECT * FROM public.cbt_my_attempts()','SELECT * FROM public.cbt_my_attempts_v2()'];
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',u,'session_id',second_admin_session,'role','authenticated')::text,true);
    EXECUTE 'SET LOCAL ROLE authenticated';
    j:=public.cbt_device_status();
    IF j->>'state' IS DISTINCT FROM 'current' OR j->>'access_type' IS DISTINCT FROM 'admin'
      OR j->>'registration_required' IS DISTINCT FROM 'false' THEN
      RAISE EXCEPTION 'FAIL: second admin browser requires registration';
    END IF;
    PERFORM set_config('request.headers','{}',true);
    IF public.cbt_register_device('No device token')->>'state' IS DISTINCT FROM 'current'
      OR jsonb_array_length(public.cbt_review_exam(a_expired)->'questions')<>50 THEN
      RAISE EXCEPTION 'FAIL: authenticated admin in a fresh browser cannot open own CBT';
    END IF;
    EXECUTE 'RESET ROLE';
    IF EXISTS (SELECT 1 FROM manabigon_private.cbt_devices WHERE user_id=u) THEN
      RAISE EXCEPTION 'FAIL: admin registration created a device binding';
    END IF;
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',u,'session_id',sess,'role','authenticated')::text,true);
    PERFORM set_config('request.headers',jsonb_build_object('x-manabigon-device',repeat('a',64))::text,true);
    UPDATE manabigon_private.cbt_admins SET is_active=false WHERE user_id=u;
    FOREACH query_text IN ARRAY queries LOOP
      denied:=false;
      BEGIN EXECUTE query_text;
      EXCEPTION WHEN SQLSTATE 'MBD05' THEN denied:=true; END;
      IF NOT denied THEN RAISE EXCEPTION 'FAIL: revoked access still opens weighted RPC'; END IF;
    END LOOP;
    UPDATE manabigon_private.cbt_admins SET is_active=true WHERE user_id=u;
    DELETE FROM auth.sessions WHERE id=sess;
    FOREACH query_text IN ARRAY queries LOOP
      denied:=false;
      BEGIN EXECUTE query_text;
      EXCEPTION WHEN SQLSTATE 'MBD03' THEN denied:=true; END;
      IF NOT denied THEN RAISE EXCEPTION 'FAIL: revoked session still opens weighted RPC'; END IF;
    END LOOP;

    -- After losing admin access, a paid account follows the participant rules.
    UPDATE manabigon_private.cbt_admins SET is_active=false WHERE user_id=u;
    PERFORM manabigon_private.cbt_admin_confirm_payment('weighted-admin-'||u::text||'@example.invalid',
      'JPY',8000,'TEST-DEVICE-'||u::text);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',u,'session_id',second_admin_session,'role','authenticated')::text,true);
    EXECUTE 'SET LOCAL ROLE authenticated';
    IF public.cbt_device_status()->>'state' IS DISTINCT FROM 'unregistered'
      OR public.cbt_register_device('Participant browser')->>'access_type' IS DISTINCT FROM 'paid' THEN
      RAISE EXCEPTION 'FAIL: paid account device registration';
    END IF;
    PERFORM set_config('request.headers',jsonb_build_object('x-manabigon-device',repeat('b',64))::text,true);
    IF public.cbt_device_status()->>'state' IS DISTINCT FROM 'other' THEN
      RAISE EXCEPTION 'FAIL: second participant browser accepted';
    END IF;
    denied:=false;
    BEGIN PERFORM public.cbt_my_attempts_v2();
    EXCEPTION WHEN SQLSTATE 'MBD02' THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'FAIL: second participant browser opened CBT'; END IF;
    EXECUTE 'RESET ROLE';

    passed_test:=true;
    RAISE EXCEPTION 'Rollback weighted scoring test passed' USING ERRCODE='MBT18';
  EXCEPTION WHEN SQLSTATE 'MBT18' THEN NULL;
  END;
  IF NOT passed_test OR EXISTS (SELECT 1 FROM auth.users WHERE id IN(u,other_u)) THEN
    RAISE EXCEPTION 'FAIL: weighted fixture users not rolled back';
  END IF;
  FOREACH relation_name IN ARRAY tables LOOP
    EXECUTE format('SELECT count(*) FROM %s',relation_name) INTO n;
    IF n<>(baseline->>relation_name)::bigint THEN RAISE EXCEPTION 'FAIL: fixture rows remain in %',relation_name; END IF;
  END LOOP;
END;
$test$;

SELECT 'PASS' AS status,
  '15/20/7/8; weights3/4/5/5; boundaries0/129/130/200; pass>=130' AS scoring,
  'Snapshots immutable; legacy scores/timers retained; no early keys or forged points' AS integrity,
  'Owner/device/session/access guards retained; all synthetic fixtures rolled back' AS security;
