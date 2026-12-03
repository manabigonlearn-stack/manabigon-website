-- Localized content for completed CBT reviews. The original review RPC remains the
-- authority for access to an attempt, including the device and admin-role checks.
CREATE TABLE manabigon_private.cbt_review_locale (
  lang text NOT NULL CHECK (lang IN ('en','ja','my','th')),
  source text NOT NULL CHECK (length(btrim(source)) > 0),
  source_digest text GENERATED ALWAYS AS (md5(source)) STORED,
  translation text NOT NULL CHECK (length(btrim(translation)) > 0),
  PRIMARY KEY (lang, source_digest)
);
ALTER TABLE manabigon_private.cbt_review_locale ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE manabigon_private.cbt_review_locale FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.cbt_review_translations(
  p_attempt_id uuid,
  p_field text,
  p_lang text,
  p_set integer DEFAULT NULL,
  p_admin_test boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  review jsonb;
  translations jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Masuk untuk melihat hasil CBT.' USING ERRCODE='42501';
  END IF;
  IF p_lang IS NULL OR p_lang NOT IN ('en','ja','my','th') THEN
    RAISE EXCEPTION 'Bahasa tidak tersedia.' USING ERRCODE='22023';
  END IF;
  IF p_field = 'pm' THEN
    review := public.cbt_review_exam(p_attempt_id);
  ELSIF p_field = 'restoran' AND p_set IS NOT NULL THEN
    IF p_admin_test IS TRUE THEN
      review := public.restaurant_admin_exam(p_set,'read',p_attempt_id);
    ELSE
      review := public.restaurant_exam(p_set,'read',p_attempt_id);
    END IF;
    IF (review->>'finished')::boolean IS DISTINCT FROM TRUE THEN
      RAISE EXCEPTION 'Pembahasan tersedia setelah ujian selesai.' USING ERRCODE='55000';
    END IF;
  ELSE
    RAISE EXCEPTION 'Bidang CBT tidak tersedia.' USING ERRCODE='22023';
  END IF;

  WITH
    pm AS (SELECT value AS item FROM jsonb_array_elements(review->'questions')),
    restoran AS (SELECT value AS item FROM jsonb_array_elements(review->'items')),
    review_texts(s) AS (
      SELECT item->>'question_id_translation' FROM pm UNION ALL
      SELECT item->>'explanation_id' FROM pm UNION ALL
      SELECT item->>'reference_text' FROM pm UNION ALL
      SELECT opt FROM pm CROSS JOIN LATERAL
        jsonb_array_elements_text(CASE WHEN jsonb_typeof(item->'options_id_translation')='array'
          THEN item->'options_id_translation' ELSE '[]'::jsonb END) opt UNION ALL
      SELECT item->>'why' FROM restoran UNION ALL
      SELECT item->>'translation' FROM restoran UNION ALL
      SELECT regexp_replace(part, '^\s+|\s+$', '', 'g')
        FROM restoran CROSS JOIN LATERAL regexp_split_to_table(item->>'translation',
          '(?n)^[[:blank:]]*[ABC][.．、)][[:blank:]]*') part
    ),
    unique_texts AS (SELECT DISTINCT s FROM review_texts WHERE s IS NOT NULL AND s<>'')
  SELECT coalesce(jsonb_object_agg(t.s, l.translation),'{}'::jsonb) INTO translations
  FROM unique_texts t JOIN manabigon_private.cbt_review_locale l
    ON l.lang=p_lang AND l.source_digest=md5(t.s) AND l.source=t.s;
  RETURN translations;
END;
$function$;

REVOKE ALL ON FUNCTION public.cbt_review_translations(uuid,text,text,integer,boolean)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cbt_review_translations(uuid,text,text,integer,boolean)
  TO authenticated;
