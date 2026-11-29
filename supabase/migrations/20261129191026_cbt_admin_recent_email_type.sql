-- MANABIGON: koreksi tipe email pada riwayat aktivasi admin.
-- Dibuat melalui Supabase CLI 3.4.0: migration new cbt_admin_recent_email_type.
-- auth.users.email bertipe varchar(255) pada Supabase; kontrak RPC memakai text.
-- Cast eksplisit mencegah error 42804 pada RETURN QUERY tanpa mengubah kontrak.
-- Migrasi admin sebelumnya tetap utuh. Tidak mengubah data atau hak admin.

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
  SELECT c.order_id,c.user_id,u.email::text,c.receipt_reference,c.currency,c.amount,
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

REVOKE ALL ON FUNCTION public.cbt_admin_recent_activations(integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.cbt_admin_recent_activations(integer) TO authenticated;

NOTIFY pgrst, 'reload schema';
