# OAuth Setup Guide (Google & Facebook)

This guide explains how to set up Google and Facebook OAuth authentication for SportsMatch.

## Features Implemented

✅ **Google Sign-In** - Users can sign in using their Google account  
✅ **Facebook Sign-In** - Users can sign in using their Facebook account  
✅ **Automatic Profile Creation** - User profiles are created/linked automatically  
✅ **Deep Link Support** - OAuth redirects work seamlessly on mobile

---

## Prerequisites

1. **Supabase Account** - Project already created
2. **Google Cloud Console Access** - For Google OAuth credentials
3. **Facebook Developer Account** - For Facebook OAuth credentials

---

## Step 1: Setup Google OAuth

### 1.1 Create Google OAuth Credentials

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project (or select existing)
3. Enable the Google+ API:
   - Search for "Google+ API"
   - Click "Enable"
4. Go to **Credentials** → **Create Credentials** → **OAuth 2.0 Client ID**
5. Choose **Application Type**: "Web application"
6. Add Authorized Redirect URIs:
   ```
   https://[YOUR-PROJECT-REF].supabase.co/auth/v1/callback
   ```
7. Copy the **Client ID** and **Client Secret**

### 1.2 Add Google to Supabase

1. Go to your Supabase Project Dashboard
2. Navigate to **Authentication** → **Providers**
3. Find **Google** and click **Enable**
4. Paste your Google **Client ID** and **Client Secret**
5. Click **Save**

---

## Step 2: Setup Facebook OAuth

### 2.1 Create Facebook App

1. Go to [Facebook Developer Platform](https://developers.facebook.com/)
2. Create a new app:
   - **App Type**: Consumer
   - **App Name**: SportsMatch
3. In your app, add **Facebook Login** product
4. Go to **Settings** → **Basic** to find:
   - **App ID** (save this)
   - **App Secret** (save this)

### 2.2 Configure Facebook Login

1. In your Facebook app → **Products** → **Facebook Login** → **Settings**
2. Set **Valid OAuth Redirect URIs**:
   ```
   https://[YOUR-PROJECT-REF].supabase.co/auth/v1/callback
   ```
3. Save changes

### 2.3 Add Facebook to Supabase

1. Go to your Supabase Project Dashboard
2. Navigate to **Authentication** → **Providers**
3. Find **Facebook** and click **Enable**
4. Paste your Facebook **App ID** and **App Secret**
5. Click **Save**

---

## Step 3: Configure Environment Variables

Create a `.env.local` file in `frontend/`:

```env
EXPO_PUBLIC_SUPABASE_URL=https://[YOUR-PROJECT-REF].supabase.co
EXPO_PUBLIC_SUPABASE_KEY=[YOUR-ANON-KEY]
```

Or set these in your Expo app config if needed.

---

## Step 4: Deep Link Configuration (Mobile)

The app already has deep linking set up in `frontend/app.json`. OAuth callbacks are automatically handled by:

```typescript
WebBrowser.maybeCompleteAuthSession();
```

This is called at app startup in `frontend/services/auth.ts`.

For Supabase mobile redirects, add these under **Authentication -> URL Configuration -> Redirect URLs**:

```text
playpal://auth/callback
```

If you are testing in Expo Go during development, also add your Expo deep link pattern, for example:

```text
exp://192.168.x.x:8081/--/auth/callback
```

You can use a wildcard pattern in Supabase Redirect URLs if your local Expo host changes frequently.

---

## Testing OAuth Locally

### Android/iOS Simulator
```bash
npm start
# Or specific:
npm run android
npm run ios
```

### Web
```bash
npm run web
```

When you tap Google or Facebook buttons:
1. A browser window opens
2. User logs in with their account
3. Redirects back to the app automatically
4. User is logged in and sees home screen

---

## Troubleshooting

### "Invalid Redirect URI"
- In Google Cloud, the authorized redirect URI should be only:
  `https://[YOUR-PROJECT-REF].supabase.co/auth/v1/callback`
- In Supabase URL Configuration, the app redirect should be your mobile deep link such as:
  `playpal://auth/callback`

### "OAuth failed, User refused"
- User cancelled OAuth flow
- This is normal - they can try again

### "No session created"
- Check env variables are set correctly
- Verify OAuth providers are enabled in Supabase
- Check browser console for errors

### "Deep link not working"
- Ensure `EXPO_PUBLIC_SUPABASE_URL` is correct
- Check deep link config in `app.json`
- Make sure Supabase Redirect URLs include the exact mobile callback used by the app
- If you see `localhost:3000` after choosing a Google account, your Supabase `Site URL` or Redirect URLs are still pointing to a local web URL instead of the app callback

---

## Database Integration

When a user signs in via Google/Facebook:

1. **auth table** - Supabase creates auth record automatically
2. **profiles table** - User profile is created with:
   - `id` - From auth user ID
   - `full_name` - From OAuth provider
   - `email` - From OAuth provider
   - Other fields - Set to default values

Example profile for OAuth user:
```sql
{
  id: "uuid",
  full_name: "John Doe",
  email: "john@gmail.com",
  username: "john-doe-" + random,
  city: "Lahore",
  favorite_sport: "Football",
  skill_level: "Intermediate"
}
```

---

## Security Notes

⚠️ **Never commit credentials** to version control
- Use `.env.local` (added to `.gitignore`)
- Store secrets securely

✅ **Use environment variables** for all sensitive data
✅ **Enable HTTPS** for production redirect URIs
✅ **Verify OAuth scopes** in provider settings

---

## References

- [Supabase OAuth Documentation](https://supabase.com/docs/guides/auth/social-login)
- [Google OAuth Setup](https://developers.google.com/identity/protocols/oauth2)
- [Facebook OAuth Setup](https://developers.facebook.com/docs/facebook-login)
- [Expo Web Browser for OAuth](https://docs.expo.dev/versions/latest/sdk/webbrowser/)
