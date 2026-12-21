-- Harden approve_issuance_batch: lock search_path and restrict execution strictly to service_role
ALTER FUNCTION public.approve_issuance_batch(TEXT, UUID, UUID, TEXT, TEXT, TEXT)
  SET search_path = public, pg_temp;

REVOKE ALL ON FUNCTION public.approve_issuance_batch(TEXT, UUID, UUID, TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.approve_issuance_batch(TEXT, UUID, UUID, TEXT, TEXT, TEXT) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.approve_issuance_batch(TEXT, UUID, UUID, TEXT, TEXT, TEXT) TO service_role;
