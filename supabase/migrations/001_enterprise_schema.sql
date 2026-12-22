-- =============================================================================
-- Pen & Paper & Card Arcade (v4.0 Enterprise Schema)
-- PostgreSQL / Supabase Production Migration with Strict Row-Level Security
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Player Profiles (Zero-Login Anonymous Auth -> Optional Google/Apple Upgrade)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  guest_code text NOT NULL UNIQUE,
  display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 24),
  avatar_initial text NOT NULL DEFAULT '★' CHECK (char_length(avatar_initial) <= 2),
  avatar_color text NOT NULL DEFAULT '#1D4ED8',
  is_anonymous boolean NOT NULL DEFAULT true,
  badges text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Per-Game ELO / Glicko-2 Ratings (6 Games)
CREATE TABLE IF NOT EXISTS public.player_ratings (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  game_type text NOT NULL CHECK (game_type IN ('dots', 'xo', 'chess', 'snakes', 'uno', 'rummy51')),
  elo integer NOT NULL DEFAULT 1200 CHECK (elo >= 600),
  games_played integer NOT NULL DEFAULT 0 CHECK (games_played >= 0),
  wins integer NOT NULL DEFAULT 0 CHECK (wins >= 0),
  draws integer NOT NULL DEFAULT 0 CHECK (draws >= 0),
  losses integer NOT NULL DEFAULT 0 CHECK (losses >= 0),
  current_streak integer NOT NULL DEFAULT 0,
  best_streak integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, game_type)
);

-- Fast O(log n) Global Leaderboard index per game
CREATE INDEX IF NOT EXISTS idx_player_ratings_leaderboard
  ON public.player_ratings (game_type, elo DESC, wins DESC);

-- 3. Authoritative Finished Matches Archive
CREATE TABLE IF NOT EXISTS public.matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code text NOT NULL,
  game_type text NOT NULL CHECK (game_type IN ('dots', 'xo', 'chess', 'snakes', 'uno', 'rummy51')),
  mode text NOT NULL DEFAULT 'online' CHECK (mode IN ('online', 'ranked', 'tournament')),
  winner_ids uuid[] NOT NULL DEFAULT '{}',
  duration_sec integer NOT NULL DEFAULT 0 CHECK (duration_sec >= 0),
  round_number smallint NOT NULL DEFAULT 1,
  summary_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  finished_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_matches_game_finished
  ON public.matches (game_type, finished_at DESC);

-- 4. Match Participants (Per-Player Match History & ELO Deltas)
CREATE TABLE IF NOT EXISTS public.match_players (
  match_id uuid NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  score integer NOT NULL DEFAULT 0,
  elo_before integer NOT NULL DEFAULT 1200,
  elo_delta integer NOT NULL DEFAULT 0,
  won boolean NOT NULL DEFAULT false,
  is_hand_bonus boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (match_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_match_players_user_history
  ON public.match_players (user_id, created_at DESC);

-- 5. Friendships & Social Graph
CREATE TABLE IF NOT EXISTS public.friendships (
  requester_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  addressee_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'blocked')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (requester_id, addressee_id),
  CHECK (requester_id <> addressee_id)
);

CREATE INDEX IF NOT EXISTS idx_friendships_addressee
  ON public.friendships (addressee_id, status);

-- 6. Anti-Cheat & Security Audit Log (Server-Only Write)
CREATE TABLE IF NOT EXISTS public.security_audit_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  room_code text,
  event_type text NOT NULL,
  severity text NOT NULL DEFAULT 'warn' CHECK (severity IN ('info', 'warn', 'critical')),
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_security_audit_created
  ON public.security_audit_events (created_at DESC);

-- =============================================================================
-- ROW-LEVEL SECURITY (RLS) POLICIES
-- Note: (select auth.uid()) is wrapped in a subselect for initPlan optimization.
-- =============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_audit_events ENABLE ROW LEVEL SECURITY;

-- Profiles: public read (for leaderboards/lobbies), owner-only insert/update
CREATE POLICY "profiles_public_read"
  ON public.profiles FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "profiles_owner_insert"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = id);

CREATE POLICY "profiles_owner_update"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = id)
  WITH CHECK ((select auth.uid()) = id);

-- Ratings: public read for leaderboards; NO direct client write (server-authoritative only!)
CREATE POLICY "ratings_public_read"
  ON public.player_ratings FOR SELECT
  TO anon, authenticated
  USING (true);

-- Matches & Match Players: participants can view their matches; server-authoritative writes only
CREATE POLICY "matches_participant_read"
  ON public.matches FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.match_players mp
      WHERE mp.match_id = matches.id AND mp.user_id = (select auth.uid())
    )
  );

CREATE POLICY "match_players_owner_read"
  ON public.match_players FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

-- Friendships: visible & manageable only by involved users
CREATE POLICY "friendships_party_select"
  ON public.friendships FOR SELECT
  TO authenticated
  USING ((select auth.uid()) IN (requester_id, addressee_id));

CREATE POLICY "friendships_requester_insert"
  ON public.friendships FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = requester_id);

CREATE POLICY "friendships_party_update"
  ON public.friendships FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) IN (requester_id, addressee_id));

-- Security Audit Events: strictly NO client access (service_role only)

-- =============================================================================
-- AUTHORITATIVE SERVER RPC (Atomic Match Persistence + ELO Update)
-- Called ONLY by the Authoritative Game Server using service_role credentials.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.record_authoritative_match(
  p_room_code text,
  p_game_type text,
  p_winner_ids uuid[],
  p_duration_sec integer,
  p_round_number smallint,
  p_summary jsonb,
  p_participants jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_match_id uuid;
  v_item jsonb;
  v_uid uuid;
  v_won boolean;
  v_draw boolean;
  v_delta integer;
  v_score integer;
  v_hand boolean;
  v_prev_elo integer;
BEGIN
  INSERT INTO public.matches (room_code, game_type, winner_ids, duration_sec, round_number, summary_json)
  VALUES (p_room_code, p_game_type, p_winner_ids, GREATEST(0, p_duration_sec), p_round_number, p_summary)
  RETURNING id INTO v_match_id;

  v_draw := COALESCE(array_length(p_winner_ids, 1), 0) > 1;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_participants)
  LOOP
    v_uid := (v_item->>'user_id')::uuid;
    v_won := (v_item->>'won')::boolean;
    v_delta := COALESCE((v_item->>'elo_delta')::integer, 0);
    v_score := COALESCE((v_item->>'score')::integer, 0);
    v_hand := COALESCE((v_item->>'is_hand_bonus')::boolean, false);

    INSERT INTO public.player_ratings (user_id, game_type)
    VALUES (v_uid, p_game_type)
    ON CONFLICT (user_id, game_type) DO NOTHING;

    SELECT elo INTO v_prev_elo
    FROM public.player_ratings
    WHERE user_id = v_uid AND game_type = p_game_type
    FOR UPDATE;

    UPDATE public.player_ratings
    SET
      elo = GREATEST(600, elo + v_delta),
      games_played = games_played + 1,
      wins = wins + CASE WHEN v_won AND NOT v_draw THEN 1 ELSE 0 END,
      draws = draws + CASE WHEN v_draw THEN 1 ELSE 0 END,
      losses = losses + CASE WHEN NOT v_won AND NOT v_draw THEN 1 ELSE 0 END,
      current_streak = CASE WHEN v_won AND NOT v_draw THEN current_streak + 1 WHEN v_draw THEN current_streak ELSE 0 END,
      best_streak = GREATEST(best_streak, CASE WHEN v_won AND NOT v_draw THEN current_streak + 1 ELSE current_streak END),
      updated_at = now()
    WHERE user_id = v_uid AND game_type = p_game_type;

    INSERT INTO public.match_players (match_id, user_id, score, elo_before, elo_delta, won, is_hand_bonus)
    VALUES (v_match_id, v_uid, v_score, v_prev_elo, v_delta, v_won, v_hand);
  END LOOP;

  RETURN v_match_id;
END;
$$;

REVOKE ALL ON FUNCTION public.record_authoritative_match(text, text, uuid[], integer, smallint, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
