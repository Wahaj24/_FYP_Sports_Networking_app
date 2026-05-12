# Running Your Sports Matchmaking App

## Quick Start

### Option 1: From Project Root

Run these from `_FYP_Sports_Networking_app/`:

```bash
# Frontend web app
npm run web

# Backend API
npm run backend
```

### Option 2: From the Frontend Folder

Run these from `_FYP_Sports_Networking_app/frontend/`:

```bash
npm start
npm run web
npm run android
npm run ios
```

### Option 3: Windows Helper Scripts

The helper scripts now live in `frontend/`.

```cmd
cd frontend
start.bat web
```

```powershell
cd frontend
.\start.ps1 -Mode web
```

## First Time Setup

### 1. Install Dependencies

From `_FYP_Sports_Networking_app/`:

```bash
npm run install:all
```

### 2. Set Up Environment Variables

Create `frontend/.env.local`:

```env
EXPO_PUBLIC_SUPABASE_URL=your_supabase_url
EXPO_PUBLIC_SUPABASE_KEY=your_public_anon_key
EXPO_PUBLIC_API_URL=http://localhost:4000
```

Create `backend/.env` for server-only values such as `DATABASE_URL`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY`.

### 3. Apply Database Schema

- Go to Supabase SQL Editor.
- Copy the contents of `frontend/supabase/schema.sql`.
- Paste and execute in Supabase.

### 4. Start Development

From the project root, use two terminals:

```bash
npm run backend
```

```bash
npm run web
```

The backend defaults to `http://localhost:4000`. The frontend uses `EXPO_PUBLIC_API_URL` when set.

## Useful Checks

```bash
npm run lint
npm run backend:typecheck
```
