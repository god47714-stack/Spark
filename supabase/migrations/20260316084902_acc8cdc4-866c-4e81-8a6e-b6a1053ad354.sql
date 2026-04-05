
CREATE TABLE public.force_join_channels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id text NOT NULL,
  channel_invite_link text NOT NULL,
  button_name text NOT NULL DEFAULT 'Join Channel',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.force_join_channels ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read force join channels" ON public.force_join_channels
  FOR SELECT TO public USING (is_active = true);
