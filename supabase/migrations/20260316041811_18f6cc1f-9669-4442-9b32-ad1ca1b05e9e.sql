
-- Remove overly permissive policies (service_role bypasses RLS anyway)
DROP POLICY "Service role full access on bot_users" ON public.bot_users;
DROP POLICY "Service role full access on websites" ON public.websites;
