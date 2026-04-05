
-- Create function for updating timestamps
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- Bot users table (Telegram users who use the bot)
CREATE TABLE public.bot_users (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  telegram_chat_id BIGINT NOT NULL UNIQUE,
  telegram_username TEXT,
  telegram_first_name TEXT,
  subdomain TEXT UNIQUE,
  current_mode TEXT DEFAULT 'idle' CHECK (current_mode IN ('idle', 'ai', 'manual', 'choosing_subdomain')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.bot_users ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role full access on bot_users"
  ON public.bot_users FOR ALL
  USING (true) WITH CHECK (true);

CREATE TRIGGER update_bot_users_updated_at
  BEFORE UPDATE ON public.bot_users
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Websites table
CREATE TABLE public.websites (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  bot_user_id UUID NOT NULL REFERENCES public.bot_users(id) ON DELETE CASCADE,
  subdomain TEXT NOT NULL UNIQUE,
  title TEXT DEFAULT 'My Website',
  html_content TEXT DEFAULT '',
  css_content TEXT DEFAULT '',
  js_content TEXT DEFAULT '',
  is_published BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.websites ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view published websites"
  ON public.websites FOR SELECT
  USING (is_published = true);

CREATE POLICY "Service role full access on websites"
  ON public.websites FOR ALL
  USING (true) WITH CHECK (true);

CREATE TRIGGER update_websites_updated_at
  BEFORE UPDATE ON public.websites
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
