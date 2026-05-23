-- Manual checks for Vendor Login issues
-- Copy and run these in the Supabase SQL Editor

-- 1. Check if the vendor exists in auth.users
SELECT id, email, email_confirmed_at, last_sign_in_at, raw_app_meta_data, raw_user_meta_data
FROM auth.users
WHERE email = 'vendor@playpal.demo';

-- 2. Check if a matching profile exists and has the 'vendor' role
-- NOTE: Replace 'USER_ID_FROM_ABOVE' with the ID from query #1 if you want to be specific,
-- or just run this to see the demo vendor by email:
SELECT id, full_name, email, user_role, created_at
FROM public.profiles
WHERE email = 'vendor@playpal.demo';

-- 3. Check which venues are assigned to this vendor
-- Replace with the actual ID
SELECT id, name, city, vendor_id
FROM public.venues
WHERE vendor_id = (SELECT id FROM auth.users WHERE email = 'vendor@playpal.demo');

-- 4. Check if the 'user_role' column exists in profiles (or if it's still 'role')
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'profiles' AND (column_name = 'role' OR column_name = 'user_role');
