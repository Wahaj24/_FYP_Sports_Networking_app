# SportsMatch Clean Architecture

This project has been fully migrated from a legacy Node.js/Express backend to a **Serverless Supabase Architecture**. This simplification reduces technical debt, improves real-time performance, and scales automatically.

## 🚀 The Stack
- **Frontend**: Expo React Native (TypeScript)
- **Backend-as-a-Service**: Supabase
- **AI Engine**: Supabase Edge Functions (NVIDIA NIM Gemma-2)
- **Database**: PostgreSQL with Row-Level Security (RLS)
- **Realtime**: Supabase Realtime (WebSockets)
- **Auth**: Supabase Auth (JWT & OAuth)
- **Storage**: Supabase Storage Buckets

## 🏗️ Folder Structure
- `frontend/`: The complete mobile application code.
  - `app/`: Expo Router screens and layouts.
  - `services/`: Logic layer communicating directly with Supabase.
  - `utils/`: Supabase client initialization.
- `supabase/`: Supabase configuration and edge functions.
  - `functions/`: Serverless Deno functions for AI logic.
- `backend/migrations/`: SQL history and schema definitions.

## 🔒 Security
- **Row-Level Security (RLS)** is enabled on all tables.
- Users can only access data they own or are authorized to see (e.g., match participants).
- AI keys and environment variables are stored securely in **Supabase Secrets**.

## 📡 Realtime Logic
- Chat and Notifications use `supabase.channel` to subscribe to database changes directly, replacing the need for a custom Socket.io server.

## 🤖 AI Matchmaking
- Matchmaking scoring is handled in the `matchmakingService.ts` using a heuristic approach.
- Punchy, natural-language explanations are generated via the `ai-assistant` Edge Function using the **NVIDIA NIM API**.
