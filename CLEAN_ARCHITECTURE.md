# SportsMatch Clean Architecture

This project primarily uses a **Serverless Supabase Architecture** and also includes an **optional Node.js backend** for server-side business logic and API routing. Supabase remains the source of truth for Auth, Database, Realtime, and Storage.

## 🚀 The Stack
- **Frontend**: Expo React Native (TypeScript)
- **Backend-as-a-Service**: Supabase
- **Optional API Layer**: Node.js (Express)
- **AI Engine**: Supabase Edge Functions (NVIDIA NIM Gemma-2)
- **Database**: PostgreSQL with Row-Level Security (RLS)
- **Realtime**: Supabase Realtime (WebSockets)
- **Auth**: Supabase Auth (JWT & OAuth)
- **Storage**: Supabase Storage Buckets

## 🏗️ Folder Structure
- `app/`: Expo Router screens and layouts.
- `services/`: Logic layer (Supabase-first with optional backend usage).
- `utils/`: Supabase client initialization.
- `supabase/`: Supabase configuration and edge functions.
  - `functions/`: Serverless Deno functions for AI logic.
- `backend/`: Optional Node.js API layer.

## 🔒 Security
- **Row-Level Security (RLS)** is enabled on all tables.
- Users can only access data they own or are authorized to see (e.g., match participants).
- AI keys and environment variables are stored securely in **Supabase Secrets**.

## 📡 Realtime Logic
- Chat and Notifications use `supabase.channel` to subscribe to database changes directly, replacing the need for a custom Socket.io server.

## 🤖 AI Matchmaking
- Matchmaking scoring is handled in the `matchmakingService.ts` using a heuristic approach.
- Punchy, natural-language explanations are generated via the `ai-assistant` Edge Function using the **NVIDIA NIM API**.
