
-- Add credit system columns to bot_users
ALTER TABLE public.bot_users
  ADD COLUMN IF NOT EXISTS credits integer NOT NULL DEFAULT 20,
  ADD COLUMN IF NOT EXISTS is_admin boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS daily_ai_uses integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_ai_reset timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS referral_code text UNIQUE,
  ADD COLUMN IF NOT EXISTS website_limit integer NOT NULL DEFAULT 2;

-- Create referrals table
CREATE TABLE public.referrals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id uuid REFERENCES public.bot_users(id) ON DELETE CASCADE NOT NULL,
  referred_id uuid REFERENCES public.bot_users(id) ON DELETE CASCADE NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(referred_id)
);

-- RLS for referrals
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;

-- Create deep_ai_sessions table for tracking multi-step AI conversations
CREATE TABLE public.deep_ai_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bot_user_id uuid REFERENCES public.bot_users(id) ON DELETE CASCADE NOT NULL,
  website_id uuid REFERENCES public.websites(id) ON DELETE CASCADE,
  step text NOT NULL DEFAULT 'purpose',
  answers jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.deep_ai_sessions ENABLE ROW LEVEL SECURITY;

-- Trigger for updated_at on deep_ai_sessions
CREATE TRIGGER update_deep_ai_sessions_updated_at
  BEFORE UPDATE ON public.deep_ai_sessions
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
