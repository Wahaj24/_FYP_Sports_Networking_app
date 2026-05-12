# Sports Matchmaking & Networking App

Final Year Project demo app organized around two main work areas:

```text
_FYP_Sports_Networking_app/
├── frontend/   # Expo Router React Native app
├── backend/    # Node.js / Express / Prisma / Socket.IO server
├── docs/       # Project plans, setup guides, and feature notes
├── .gitignore
├── README.md
└── package.json
```

## Run From Project Root

```bash
npm run web
npm run backend
```

Use `npm run install:all` if dependencies are missing in either folder.

## Frontend

Path: `frontend`

```bash
cd frontend
npm install
npm run web
```

Main Expo routes:

- `/` login
- `/signup` account creation
- `/(tabs)/home` dashboard
- `/(tabs)/discover` recommendations and open matches
- `/(tabs)/create` create match
- `/(tabs)/chat` chat rooms and player list
- `/(tabs)/profile` player profile
- `/profile/edit` edit profile
- `/match/[id]` match details
- `/venues` venue list
- `/venues/[id]` venue details and booking

## Backend

Path: `backend`

```bash
cd backend
npm install
npm run dev
```

Default API URL: `http://localhost:4000`

The Expo app reads `EXPO_PUBLIC_API_URL` when set. If it is not set, it infers the backend host from Expo and falls back to `http://localhost:4000`.

## Documentation

Project docs and setup notes live in `docs`.
