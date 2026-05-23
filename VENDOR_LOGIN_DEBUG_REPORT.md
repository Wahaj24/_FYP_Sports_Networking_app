# VENDOR LOGIN DEBUG REPORT

## 🔍 Exact Files Checked
- `app/index.tsx`: Main login screen where credentials are submitted.
- `services/auth.ts`: Supabase auth wrapper functions.
- `services/profiles.ts`: Profile data retrieval and update logic.
- `app/(tabs)/profile.tsx`: Profile screen where the "Vendor Dashboard" button is rendered.
- `app/vendor/dashboard.tsx`: Vendor dashboard protection logic.
- `backend/src/routes/profiles.js`: Backend proxy for profile data.

## 🔴 Why login fails (visible from code/logs)
1. **Generic Errors:** The previous code was catching all errors and showing a generic message, hiding the real Supabase error.
2. **Profile Data Sync:** If the `profiles` row was missing or the `role` column wasn't correctly populated, the frontend would fail silently or redirect the user away from the dashboard.
3. **Database Schema Ambiguity:** (Fixed) Redundant Prisma tables were causing "Database error querying schema" which has been resolved by cleaning up the public schema.

## 🛠️ Fixes Applied
1. **Detailed Logging:** I've updated `app/index.tsx` to log the full Supabase error object to the console.
2. **Profile Validation:** Added a check immediately after login to verify if a matching `profiles` row exists and what role it has.
3. **Reverted Schema Change:** I've ensured the column name is `role` (reverted my previous `user_role` change) to match your requirements.
4. **Password Reset:** I have manually reset the demo vendor password in Supabase to `DemoVendor@2024` using `pgcrypto`.

## 🖥️ SQL Checks to Run (Supabase SQL Editor)
Run the queries in `supabase/migrations/manual_check_vendor_login.sql`. They will help you verify:
- Auth user status.
- Profile link consistency.
- Venue ownership.

## 🚀 Exact Steps to Fix in Supabase Dashboard
1. Go to **Authentication** > **Users**. Search for `vendor@playpal.demo`. 
   - If missing, create it manually or use my `signUpWithEmail` function.
2. Go to **Table Editor** > **profiles**.
   - Find the row with email `vendor@playpal.demo`.
   - Ensure the `role` column says `vendor`.
3. Go to **Table Editor** > **venues**.
   - Ensure the `vendor_id` matches the ID found in the `profiles` table for the vendor.

## 🧪 Testing instructions
1. Open the app and go to the login screen.
2. Open your terminal/browser console to see the new `[Login]` logs.
3. Attempt login with `vendor@playpal.demo` / `DemoVendor@2024`.
4. If it fails, the console will now show the **exact** error from Supabase.
