-- ============================================================================
-- Dhriti 2027 - Event Check-In & Role Profiles Schema
-- Run this entire script in Supabase Dashboard -> SQL Editor
-- ============================================================================

-- 1. Profiles Table (stores Attendees, Volunteers, and Admins)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL DEFAULT 'attendee' CHECK (role IN ('attendee', 'volunteer', 'admin')),
  full_name text NOT NULL,
  age integer NOT NULL CHECK (age > 0 AND age < 120),
  blood_group text NOT NULL,
  medical_condition text NOT NULL DEFAULT 'None',
  -- Volunteer-specific
  emergency_contact text,
  photo_url text,
  -- Attendee-specific
  college text,
  why_attend text,
  -- QR Check-in
  qr_token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  checked_in boolean NOT NULL DEFAULT false,
  checked_in_at timestamptz,
  checked_in_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Enable Row-Level Security
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- 2. Helper function to check if current user is an admin (avoids RLS recursion)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

-- 3. RLS Policies
DROP POLICY IF EXISTS "Users can view own profile or admins view all" ON public.profiles;
CREATE POLICY "Users can view own profile or admins view all"
  ON public.profiles
  FOR SELECT
  USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "Users can insert own non-admin profile" ON public.profiles;
CREATE POLICY "Users can insert own non-admin profile"
  ON public.profiles
  FOR INSERT
  WITH CHECK (
    auth.uid() = id
    AND role IN ('attendee', 'volunteer')
  );

DROP POLICY IF EXISTS "Admins can update any profile" ON public.profiles;
CREATE POLICY "Admins can update any profile"
  ON public.profiles
  FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 4. Auto-create profile on auth.users signup (works even with email confirmation ON)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  requested_role text;
BEGIN
  requested_role := COALESCE(new.raw_user_meta_data->>'role', 'attendee');
  -- Never allow self-registration as admin
  IF requested_role NOT IN ('attendee', 'volunteer') THEN
    requested_role := 'attendee';
  END IF;

  INSERT INTO public.profiles (
    id,
    email,
    role,
    full_name,
    age,
    blood_group,
    medical_condition,
    emergency_contact,
    college,
    why_attend
  )
  VALUES (
    new.id,
    COALESCE(new.email, ''),
    requested_role,
    COALESCE(new.raw_user_meta_data->>'full_name', 'Participant'),
    COALESCE(NULLIF(new.raw_user_meta_data->>'age', '')::integer, 18),
    COALESCE(new.raw_user_meta_data->>'blood_group', 'Unknown'),
    COALESCE(NULLIF(new.raw_user_meta_data->>'medical_condition', ''), 'None'),
    NULLIF(new.raw_user_meta_data->>'emergency_contact', ''),
    NULLIF(new.raw_user_meta_data->>'college', ''),
    NULLIF(new.raw_user_meta_data->>'why_attend', '')
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 5. Atomic QR Check-In RPC (Admin only)
CREATE OR REPLACE FUNCTION public.mark_attendance_by_qr(token_input uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_profile public.profiles%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN
    RETURN jsonb_build_object(
      'status', 'unauthorized',
      'message', 'Only admins can mark attendance.'
    );
  END IF;

  SELECT * INTO target_profile
  FROM public.profiles
  WHERE qr_token = token_input;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'status', 'not_found',
      'message', 'Invalid QR code. No matching participant found.'
    );
  END IF;

  IF target_profile.checked_in THEN
    RETURN jsonb_build_object(
      'status', 'already_checked_in',
      'message', target_profile.full_name || ' was already checked in.',
      'profile', to_jsonb(target_profile)
    );
  END IF;

  UPDATE public.profiles
  SET
    checked_in = true,
    checked_in_at = now(),
    checked_in_by = auth.uid()
  WHERE id = target_profile.id
  RETURNING * INTO target_profile;

  RETURN jsonb_build_object(
    'status', 'checked_in',
    'message', target_profile.full_name || ' checked in successfully!',
    'profile', to_jsonb(target_profile)
  );
END;
$$;

-- ============================================================================
-- 6. Volunteer Photo Column (safe migration if table already exists)
-- ============================================================================
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS photo_url text;

-- Safe RPC so volunteers can update ONLY their own photo_url (never role/check-in)
CREATE OR REPLACE FUNCTION public.update_my_photo(photo_url_input text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.profiles
  SET photo_url = photo_url_input
  WHERE id = auth.uid();
END;
$$;

-- ============================================================================
-- 7. Supabase Storage Bucket & Policies for Volunteer Photos
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('volunteer-photos', 'volunteer-photos', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read volunteer photos" ON storage.objects;
CREATE POLICY "Public read volunteer photos"
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'volunteer-photos');

DROP POLICY IF EXISTS "Volunteers upload own photo" ON storage.objects;
CREATE POLICY "Volunteers upload own photo"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'volunteer-photos'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Volunteers update own photo" ON storage.objects;
CREATE POLICY "Volunteers update own photo"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'volunteer-photos'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- ============================================================================
-- TO PROMOTE YOUR ADMIN ACCOUNT:
-- 1. Sign up normally on the website first.
-- 2. Run this line (replace with your email):
--    UPDATE public.profiles SET role = 'admin' WHERE email = 'your-admin@email.com';
-- ============================================================================
