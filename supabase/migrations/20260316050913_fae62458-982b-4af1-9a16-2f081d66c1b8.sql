
-- Bot projects table for bot development feature
CREATE TABLE public.bot_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bot_user_id uuid REFERENCES public.bot_users(id) ON DELETE CASCADE NOT NULL,
  bot_token text NOT NULL,
  bot_username text,
  webhook_active boolean NOT NULL DEFAULT false,
  bot_response_html text DEFAULT '',
  bot_response_css text DEFAULT '',
  bot_response_js text DEFAULT '',
  bot_mode text DEFAULT 'idle',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.bot_projects ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER update_bot_projects_updated_at
  BEFORE UPDATE ON public.bot_projects
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
