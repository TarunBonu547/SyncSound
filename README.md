# SyncSound

**Listen together, in perfect sync.**

SyncSound is a real-time synchronized music-listening platform. Create a room, share the code, and friends, couples, or anyone else can listen to the same track at the same moment — even on different devices and in different places.

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-LTS-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4-010101?logo=socket.io&logoColor=white)
![YouTube IFrame API](https://img.shields.io/badge/YouTube_IFrame_API-FF0000?logo=youtube&logoColor=white)
![Agora RTC](https://img.shields.io/badge/Agora_RTC-099DFD)
![License](https://img.shields.io/badge/license-none-lightgrey)

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Screenshots and Demo](#screenshots-and-demo)
- [How It Works](#how-it-works)
- [Technology Stack](#technology-stack)
- [Project Structure](#project-structure)
- [Installation and Setup](#installation-and-setup)
- [Environment Variables](#environment-variables)
- [Usage Guide](#usage-guide)
- [Synchronization and Technical Details](#synchronization-and-technical-details)
- [Development and Testing](#development-and-testing)
- [Deployment](#deployment)
- [Limitations and Future Improvements](#limitations-and-future-improvements)
- [Contributing](#contributing)
- [License](#license)
- [Acknowledgements](#acknowledgements)

---

## Overview

Listening to music together over the internet is usually broken: one person presses play a second before the other, someone buffers, and the "shared" moment drifts apart. SyncSound fixes that by keeping **one authoritative playback timeline on the server** and continuously correcting every participant's player against it.

A host creates a room and gets a short code (for example `SS-A1B2C3`). Anyone with that code — or an invite link — joins the same virtual room under a display name. From there the room shares a single YouTube-backed player, a shared queue, live chat, reactions, and an optional two-person video call. Late joiners and reconnecting clients automatically catch up to the exact position the room is at.

The experience is deliberately simple: **one room, one queue, one timeline.**

---

## Features

All features below are implemented in the current codebase.

### Rooms and participation
- **Create a listening room** with a room name and a display name. The creator becomes the host.
- **Join an existing room** using a six-character room code (`SS-XXXXXX`). Codes are case-insensitive and normalized on the server.
- **Invite links** (`/?room=SS-XXXXXX`) that auto-join the room on open.
- **Username-based participation** — a display name (up to 24 characters) is shown to everyone; it never identifies a person, so two listeners may share a name.
- **Member list and presence** with name, host flag, and join order, kept correct across joins, leaves, and reconnects.
- **Host and listener roles**, with the host identity surviving a page refresh.

### Playback and music
- **Real-time synchronized playback** of YouTube videos, driven by the server.
- **YouTube IFrame Player integration** — the player is created once per container and reused across tracks.
- **Play, pause, seek, and track changes** broadcast to the whole room.
- **Five-second rewind and forward** controls.
- **Shared music queue** with add, remove, reorder (move up/down), and "play now".
- **YouTube search** by song, artist, or title, proxied through the backend so the API key never reaches the browser.
- **Paste a YouTube link** (watch, `youtu.be`, or Shorts) to add a track directly.
- **Automatic queue advance** when a track ends, advanced exactly once per track.
- **Dedications** — attach a short note to a queued song; the author can edit or remove it.
- **Live emoji reactions** with floating animations, rate-limited per client.

### Communication and social
- **Room chat** using Socket.IO, server-owned and isolated per room, with history delivered on join and reconnect.
- **Reply support** with server-assigned message ids.
- **Typing indicators** for remote participants.
- **Two-person video call** powered by Agora RTC, with mute/camera toggles and ring/decline/hangup signaling. (Requires configuration; see [Environment Variables](#environment-variables).)

### Interface and platform
- **Responsive desktop and mobile interfaces**, including dedicated mobile start, room, and chat layouts.
- **Local library** of liked songs and recently played tracks, persisted per device.
- **Recent rooms** remembered locally for quick re-entry.
- **Media Session and background playback** handling with lock-screen metadata and reconciliation on return to the foreground.
- **Reduced-motion support** and accessible labels throughout.

---

## Screenshots and Demo

No screenshots or live demo are committed to this repository yet. The `demo.html`, `room-demo.html`, `header.html`, `buttons.html`, `scrollbar.html`, and `mobile demos/` files are static design mockups, not captures of the running application.

When you add media, place it under `docs/screenshots/` and reference it here. Suggested placeholders:

| Placeholder path | What it should show |
| --- | --- |
| `docs/screenshots/lobby.png` | The create/join room screen |
| `docs/screenshots/room.png` | The listening room with player and queue |
| `docs/screenshots/queue.png` | The shared queue and dedications |
| `docs/screenshots/chat.png` | Room chat with replies and reactions |
| `docs/screenshots/call.png` | The two-person video call window |
| `docs/screenshots/mobile.png` | The mobile room layout |

> No live demo URL is configured. Add one here only when the project is actually deployed.

---

## How It Works

SyncSound is a single-page React application that talks to a Node/Express backend over Socket.IO. Playback happens inside a YouTube IFrame player on each client, but **the server owns the truth about where the room is in a track.**

```mermaid
flowchart LR
  subgraph Clients
    U1[Listener A]
    U2[Listener B]
  end

  U1 --> FE1[React + Vite Frontend]
  U2 --> FE2[React + Vite Frontend]

  FE1 <-->|Socket.IO events| BE[Express + Socket.IO Backend]
  FE2 <-->|Socket.IO events| BE

  FE1 --> YT1[YouTube IFrame Player]
  FE2 --> YT2[YouTube IFrame Player]

  BE --> RS[(Authoritative Room State<br/>position · revision · queue · chat)]
  BE --> YS[YouTube Data API v3<br/>search proxy]
  BE --> AG[Agora RTC<br/>token + signaling]
```

### Roles of each part

- **React + Vite** render the interface and run the client-side player logic. Vite provides the dev server and production build.
- **TypeScript** types the shared domain model (tracks, queue entries, playback state, chat, members) across frontend and tests.
- **Express** exposes the HTTP endpoints (`/health`, `/api/youtube/search`, `/api/youtube/video`, `/api/agora/token`) and hosts the Socket.IO server.
- **Socket.IO** carries all room events: join/leave, playback commands and broadcasts, queue operations, chat, typing, reactions, and call signaling.
- **YouTube IFrame API** plays the actual video inside each client. The browser never talks to YouTube's data API directly.
- **The backend's authoritative playback state** (`backend/roomState.js`) stores, per room, the current video, position, play/pause status, a monotonic `revision`, and a `transitionId`.
- **Playback timestamps and revisions** let clients ignore stale broadcasts and agree on a single timeline.
- **Client-side position prediction** estimates "where the room is right now" from the last known position plus elapsed wall-clock time.
- **Drift correction** nudges a client whose player has fallen behind the room back onto the timeline.

---

## Technology Stack

### Frontend
| Technology | Use |
| --- | --- |
| React 19 | UI and state |
| TypeScript | Type-safe domain model |
| Vite 8 | Dev server and build |
| React Router 7 | Room routing (`/room/:code`) |
| socket.io-client 4.8 | Real-time transport |
| agora-rtc-sdk-ng 4.24 | Two-person video call |
| lucide-react | Icons |
| emoji-picker-react | Reaction picker |

### Backend
| Technology | Use |
| --- | --- |
| Node.js (CommonJS) | Runtime |
| Express 4 | HTTP API |
| Socket.IO 4 | Real-time room protocol |
| agora-token | RTC token issuance |
| cors | Cross-origin control |

### Real-time communication
- Socket.IO rooms isolate events per room code.
- A separate signaling channel (`backend/callSignaling.js`) relays WebRTC/Agora call setup without touching the music protocol.

### Music integration
- YouTube IFrame Player API for playback.
- YouTube Data API v3 (server-side) for search and video metadata, with an in-memory cache.
- `noembed.com` as a public metadata fallback for pasted links.

### Development and build tools
- TypeScript project references (`tsc -b`).
- oxlint for linting.
- Node-based integration tests plus a Vite SSR + jsdom render test.

### Persistence
- Room, queue, playback, and chat state are held **in memory** on the backend (no database).
- The library, display name, and recent rooms are stored in the browser (`localStorage` / `sessionStorage`).

---

## Project Structure

```
SyncSound/
├── backend/                 Node/Express + Socket.IO server (CommonJS)
│   ├── server.js            HTTP + Socket.IO entry point, room protocol
│   ├── roomState.js         Authoritative room/playback/queue/chat state
│   ├── callSignaling.js     Two-person call signaling relay
│   ├── agoraToken.js        Agora RTC token endpoint helper
│   ├── youtubeSearch.js     YouTube Data API v3 proxy + cache
│   └── package.json         Backend dependencies and scripts
├── src/                     React + TypeScript frontend
│   ├── components/
│   │   ├── chat/            Chat panel, emoji picker
│   │   ├── common/          Toasts, scrollbars, status, display-name field
│   │   ├── layout/          Header, room header
│   │   ├── player/          Main player, controls, artwork, dedications, reactions
│   │   ├── queue/           Queue panel, queue item, add-to-queue form
│   │   ├── MobileRoom.tsx   Mobile listening room
│   │   ├── MobileChat.tsx   Mobile chat drawer
│   │   └── MobileStart.tsx  Mobile start screen
│   ├── features/call/       useVideoCall, ICE config, floating call window
│   ├── hooks/               useRoom, useSocket, useYouTubePlayer, useLibrary, ...
│   ├── pages/               CreateRoom, JoinRoom, SearchView, LibraryView
│   ├── styles/              Mobile-specific CSS
│   ├── types/               Shared TypeScript types (music.ts)
│   ├── utils/               Client id, room code, display name, YouTube helpers
│   ├── App.tsx              Application shell and orchestration
│   ├── main.tsx             React entry point
│   ├── index.css            Design tokens and base styles
│   └── App.css / App.lounge.css
├── tests/                   Integration and render tests
├── public/                  Static assets (logo, favicon, icons)
├── index.html               HTML entry point
├── vite.config.ts           Vite configuration
├── package.json             Frontend dependencies and scripts
└── .env.example             Example environment configuration
```

Generated or vendored folders (`node_modules/`, `dist/`, `dist-search/`, `.render-check/`) are intentionally omitted.

---

## Installation and Setup

### Prerequisites
- **Node.js** (LTS) and **npm**.
- A modern browser.
- Two separate clients to test synchronization (two windows, two browsers, or two devices).

### 1. Clone the repository
```bash
git clone https://github.com/TarunBonu547/SyncSound.git
cd SyncSound
```

### 2. Install frontend dependencies
```bash
npm install
```

### 3. Install backend dependencies
```bash
cd backend
npm install
cd ..
```

### 4. Configure environment variables
Copy the example file and fill in any values you need:
```bash
cp .env.example .env
```
The defaults work for local development with no changes. See [Environment Variables](#environment-variables) for the full list.

### 5. Start the backend
Use a dedicated terminal window. The backend must stay running.
```bash
node backend/server.js
```
The backend listens on `http://localhost:4000` by default.

### 6. Start the frontend
Use a **second** terminal window.
```bash
npm run dev
```
Vite serves the app on `http://localhost:5173` by default.

### 7. Open the application
Open `http://localhost:5173` in your browser.

### 8. Connect multiple devices to the same room
- On the same machine, open a second window or an incognito window and join with the same room code.
- On separate devices on the same network, set `VITE_SOCKET_URL` (and `VITE_API_URL`) in the frontend `.env` to the backend machine's reachable address (for example `http://192.168.1.20:4000`), then restart the frontend.
- Share the room code or the invite link with the other participants.

> The backend and frontend run as two separate processes and must both be running.

---

## Environment Variables

`.env*` files are ignored by git. Never commit real credentials. The tables below cover every variable the code actually reads; `.env.example` currently documents a subset.

### Frontend (`.env` or `.env.local`)

| Variable | Required | Purpose | Safe example |
| --- | --- | --- | --- |
| `VITE_SOCKET_URL` | optional | Backend Socket.IO URL | `http://localhost:4000` |
| `VITE_API_URL` | optional | REST API base; defaults to `VITE_SOCKET_URL` | `http://localhost:4000` |
| `VITE_AGORA_APP_ID` | required for calls | Agora App ID used by the browser; must match the backend `AGORA_APP_ID` | `your-agora-app-id` |
| `VITE_ICE_SERVERS` | optional | JSON array of ICE servers | `[{"urls":"stun:stun.l.google.com:19302"}]` |
| `VITE_TURN_URL` | optional | Single TURN server (used if `VITE_ICE_SERVERS` has none) | `turn:turn.example.com:3478` |
| `VITE_TURN_USERNAME` | optional | TURN username | `user` |
| `VITE_TURN_CREDENTIAL` | optional | TURN credential | `short-lived-secret` |
| `VITE_SYNC_DEBUG` | optional | `1` enables `[sync]` browser logs | `1` |

> TURN credentials are visible to the browser by design. Use short-lived credentials and rotate them.

### Backend (process environment)

| Variable | Required | Purpose | Safe example |
| --- | --- | --- | --- |
| `PORT` | optional | Backend port; defaults to `4000` | `4000` |
| `FRONTEND_URL` | optional | Comma-separated allowed CORS origins; defaults to `*` | `http://localhost:5173` |
| `ROOM_TTL_MS` | optional | Empty-room lifetime in ms; defaults to `300000` (5 min) | `300000` |
| `SYNC_DEBUG` | optional | `1` enables sync diagnostics | `1` |
| `YOUTUBE_API_KEY` | optional | YouTube Data API v3 key; search is disabled without it | `your-youtube-api-key` |
| `YOUTUBE_SEARCH_CACHE_MS` | optional | Search cache TTL in ms; `0` disables | `60000` |
| `YOUTUBE_API_BASE_URL` | optional | YouTube API base (tests only) | `https://www.googleapis.com/youtube/v3` |
| `AGORA_APP_ID` | required for calls | Agora App ID | `your-agora-app-id` |
| `AGORA_APP_CERTIFICATE` | required for calls | Agora App Certificate | `your-agora-app-certificate` |

### Tests (optional)

| Variable | Purpose | Safe example |
| --- | --- | --- |
| `BACKEND_URL` | Backend URL used by integration tests; defaults to `http://localhost:4000` | `http://localhost:4000` |

---

## Usage Guide

1. **Open SyncSound** in your browser (`http://localhost:5173`).
2. **Enter a display name** — the name others will see in the room and chat.
3. **Create a room** (with a room name) or **join an existing room** using a room code.
4. **Share the room code or invite link** with the people you want to listen with.
5. **Search for music** by song, artist, or title, or **paste a YouTube link**, then add it to the queue or play it now.
6. **Listen together** — playback is synchronized for everyone in the room.
7. **Control playback** with play/pause, seek, five-second skip, and previous/next; **manage the shared queue** by adding, removing, or reordering tracks.
8. **Chat, reply, react, and dedicate** songs, or start a two-person video call (when configured).

---

## Synchronization and Technical Details

### Server-authoritative playback model
The room timeline lives on the server (`backend/roomState.js`). Each room stores the current video, a `positionSeconds` anchor, an `updatedAt` timestamp, a `playbackStatus` (`playing` / `paused` / `ended`), a monotonic `revision`, and a `transitionId`.

Only **explicit user actions** (play, pause, seek) and the **track lifecycle** (track ended) are accepted as commands. A passive reading of a client's player position is never accepted, so a lagging client cannot drag the whole room backward.

### Timestamp-based position calculation
While the room is playing, the expected position grows with wall-clock time:
```
expectedPosition = position + max(0, (now - updatedAt) / 1000)
```
Every broadcast includes `serverNow`, which clients use to estimate the offset between the server clock and their own (keeping the smallest observed offset, which had the least network delay).

### Revisions and stale-update rejection
Each state change bumps `revision`. Clients drop any update whose revision is not newer than the last applied one, so out-of-order or duplicate broadcasts are ignored.

### Drift correction and prediction
Each client predicts the room position from the last snapshot plus elapsed time. A once-per-second check compares the local player time against the prediction; if the difference exceeds the drift threshold (about 1.2 s), the client seeks to the predicted position. A stalled player (buffering or autoplay-blocked) is restarted after repeated observations.

### Track changes and end handling
Selecting a queue item is a track change: new video, position `0`, playing. When a video reaches the end, the client reports `TRACK_ENDED` with the `transitionId`; the server advances the queue exactly once and rejects stale or duplicate end events.

### Late join and reconnect
On join and on every reconnect, the server sends the joining client the current playback snapshot, queue, members, chat history, and drawing state, so it immediately matches the room.

### Honest limitations of YouTube synchronization
- The YouTube IFrame API has no absolute "sync to this exact frame" primitive; SyncSound aligns by position and corrects drift, which is best-effort rather than frame-perfect.
- Browser autoplay policies may block the first play; the UI asks for a click in that case.
- Buffering and network jitter cause temporary, self-correcting drift.
- Some videos are blocked from embedding by their owner and cannot be played.
- Mobile browsers throttle or suspend background tabs, so true background audio is not guaranteed; the player realigns on return to the foreground.

---

## Development and Testing

### Development
```bash
node backend/server.js   # terminal 1
npm run dev              # terminal 2
```

### Production build and preview
```bash
npm run build     # tsc -b && vite build  -> dist/
npm run preview   # preview the production build
```

### Type checking
Type checking is part of `npm run build` (`tsc -b`). There is no separate type-check script.

### Linting
```bash
npm run lint
```

### Automated tests
Start the backend first, then run the suite:
```bash
node backend/server.js
npm test
```

Individual test scripts:

| Command | Covers |
| --- | --- |
| `npm run test:room` | Room creation, joining, members, host, leaving, presence |
| `npm run test:chat` | Chat rules and room isolation |
| `npm run test:queue` | Queue add/remove/reorder/play commands |
| `npm run test:display-name` | Display-name normalization |
| `npm run test:ice-config` | ICE/TURN configuration |
| `npm run test:search` | YouTube search (backend + client) |
| `npm run test:render` | Full UI render test (Vite SSR + jsdom) |

Backend scripts:
```bash
npm --prefix backend start
npm --prefix backend run dev
```

> There is no continuous-integration configuration in the repository.

---

## Deployment

Deployment is **not configured** in this repository — no hosting or CI files are present, and there is no live URL. The notes below describe what a deployment requires.

### Build
- Run `npm run build` to produce the static frontend in `dist/`.
- Run the backend with `node backend/server.js` (or `npm --prefix backend start`).

### Requirements
- **Static hosting for the frontend** over **HTTPS** (browsers require a secure origin for camera/microphone access; `localhost` is treated as secure).
- **A Node process for the backend**, reachable from the frontend.
- **Frontend configuration**: set `VITE_SOCKET_URL` and `VITE_API_URL` to the backend's public URL at build time.
- **Backend configuration**: set `FRONTEND_URL` to the frontend origin(s) for CORS, and `PORT` as required by the host.
- **WebSocket support** must be enabled on the host/proxy (Socket.IO uses WebSocket with polling fallback).
- **Single backend instance**: room, queue, playback, and chat state are held in memory, so the backend is not horizontally scalable and does not persist across restarts. Use one instance (or add shared/persistent state before scaling out).
- **Video calls** additionally require `AGORA_APP_ID`, `AGORA_APP_CERTIFICATE`, and `VITE_AGORA_APP_ID`, plus a **TURN server** for restrictive networks.

---

## Limitations and Future Improvements

### Current limitations
- No account system or authentication; identity is a per-tab client id and a display name.
- All room state is in memory: no persistence, no cross-restart survival, single backend instance only.
- The library (liked/recent) and recent rooms are device-local, not shared or synced.
- YouTube synchronization is best-effort (see [Synchronization and Technical Details](#synchronization-and-technical-details)).
- Mobile background audio is limited by browser policy.
- No deployment or CI configuration is included.

### Future improvements (not yet implemented)
- Persistent listening history and shared favorites/playlists.
- Accounts, authentication, and user profiles.
- Shared drawing, sticky notes, checklists, and pinned photos (protocol/state scaffolding exists but is not exposed in the UI).
- Horizontal scaling via shared/persistent state.
- Automated CI and a deployment pipeline.

---

## Contributing

Contributions are welcome.

1. Fork the repository and create a branch.
2. Make your changes.
3. Run the checks before submitting:
   ```bash
   npm run lint
   npm run build
   node backend/server.js   # in one terminal
   npm test                 # in another
   ```
4. Open a pull request with a clear description of the change.

---

## License

No license file is present in this repository. All rights are reserved by the author unless a license is added. Do not assume an open-source license; add a `LICENSE` file if you intend to distribute the project.

---

## Acknowledgements

SyncSound is built on the shoulders of the following open-source technologies and services:

- [React](https://react.dev/) and [Vite](https://vite.dev/) — the frontend foundation.
- [TypeScript](https://www.typescriptlang.org/) — type safety across the stack.
- [Node.js](https://nodejs.org/) and [Express](https://expressjs.com/) — the backend.
- [Socket.IO](https://socket.io/) — real-time room communication.
- [YouTube IFrame Player API](https://developers.google.com/youtube/iframe_api_reference) and [YouTube Data API v3](https://developers.google.com/youtube/v3) — music playback and search.
- [Agora](https://www.agora.io/) — the two-person video call.
- [noembed](https://noembed.com/) — public video metadata fallback.
- [lucide-react](https://lucide.dev/) and [emoji-picker-react](https://github.com/aminekun88/emoji-picker-react) — icons and reactions.
- [oxlint](https://oxc.rs/) — fast linting.