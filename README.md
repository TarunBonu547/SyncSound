# SyncSound

**A real-time listening room for YouTube music, chat, shared queues, reactions, drawings, and optional video calls.**

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=000)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=fff)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=fff)
![Node.js](https://img.shields.io/badge/Node.js-CommonJS-339933?logo=node.js&logoColor=fff)
![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=fff)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4-010101?logo=socket.io&logoColor=fff)
![YouTube](https://img.shields.io/badge/YouTube_IFrame-FF0000?logo=youtube&logoColor=fff)

SyncSound lets multiple people join a room and listen to the same YouTube track with synchronized playback. The backend owns the room timeline, queue, chat, presence, and call signaling. Each browser runs its own YouTube player and continuously reconciles that player with the server timeline.

---

## Table of contents

- [Features](#features)
- [Architecture](#architecture)
- [Technology stack](#technology-stack)
- [Project structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Running locally](#running-locally)
- [Environment variables](#environment-variables)
- [Using SyncSound](#using-syncsound)
- [Real-time behavior](#real-time-behavior)
- [HTTP API](#http-api)
- [Socket events](#socket-events)
- [Testing](#testing)
- [Production build](#production-build)
- [Deployment](#deployment)
- [Storage and privacy](#storage-and-privacy)
- [Known limitations](#known-limitations)
- [Troubleshooting](#troubleshooting)
- [Contributing](#contributing)
- [License](#license)

---

## Features

### Listening rooms

- Create a named room and receive a six-character code in the `SS-XXXXXX` format.
- Join from the UI or use an invite link such as `/?room=SS-ABC123`.
- Remember display names and recent rooms in the browser.
- Rejoin rooms after a refresh using a tab-specific client ID.
- View participant presence and host status.
- Generate room links for direct sharing.

### Shared playback

- Play YouTube tracks through the YouTube IFrame API.
- Synchronize play, pause, seek, track changes, and automatic queue advancement.
- Seek backward or forward by five seconds.
- Apply server-provided revisions and stale-update protection.
- Correct drift when a client falls behind or ahead of the room timeline.
- Handle late joiners and reconnects with current playback, queue, chat, and drawing snapshots.
- Detect autoplay or buffering problems and try to resume playback.

### Shared queue

- Search YouTube from the lobby or add-to-queue panel.
- Paste YouTube watch, short, or `youtu.be` links.
- Add, remove, reorder, and play queue entries.
- Attach a dedication of up to 200 characters to a queue entry.
- Edit or remove your own dedication.
- Dedications appear as a card when their track begins.
- Remember liked and recently played tracks locally.

### Chat and social features

- Send room-only chat messages with server-assigned message IDs.
- Reply to an existing message.
- Show typing indicators.
- React to the current song with emoji reactions.
- Use a floating emoji picker.
- Receive chat notification sounds, with a persisted mute preference.
- Render a dedicated mobile chat view.

### Collaborative drawing

- Draw or erase on a shared room canvas.
- Propagate stroke start, movement, end, undo, and clear operations.
- Receive the current drawing state when joining or reconnecting.
- Scope all drawing operations to the active room.

### Optional video calls

- Invite or accept a two-person Agora RTC call from inside a room.
- Mute or enable the microphone.
- Toggle the local camera.
- Decline invitations or hang up.
- Relate call signaling to the current room and participant.
- Use public STUN servers by default, or configure TURN servers for restrictive networks.

### Responsive interface

- Desktop lobby, room, search, library, queue, and chat layouts.
- Dedicated mobile start, room, and chat components.
- Recently played rooms and local library sections.
- Toast notifications and connection/status indicators.
- Reduced-motion and local browser-storage fallbacks.

---

## Architecture

```mermaid
flowchart LR
    A[React client] <-->|Socket.IO| B[Express + Socket.IO backend]
    A --> C[YouTube IFrame Player]
    B --> D[In-memory room state]
    B --> E[YouTube Data API proxy]
    B --> F[Agora token endpoint]
    B <-->|Call signaling| G[Agora RTC]
```

### Frontend

The frontend is a React single-page application. `src/App.tsx` orchestrates room state, playback, queues, chat, reactions, search, and the call window. A shared Socket.IO connection is reused by all hooks and components in a browser tab.

The YouTube IFrame player belongs to the frontend, but it receives an authoritative snapshot from the backend. The frontend predicts the current position and seeks only when drift is large enough to matter.

### Backend

The backend uses a single Node process to host Express and Socket.IO. It keeps rooms, members, queues, chat history, playback state, and shared drawings in memory.

The backend:

- Normalizes and validates room codes.
- Creates and expires rooms.
- Keeps participant membership and host status.
- Rejects room operations when the caller is not a member.
- Maintains revision numbers for playback and queue state.
- Issues Agora tokens.
- Proxies YouTube searches and video metadata.
- Relays call signaling events.

Room state is intentionally in memory. Restarting the backend removes every active room and all associated chat, queue, playback, drawing, and reaction state.

---

## Technology stack

| Area | Technology |
| --- | --- |
| Frontend framework | React 19 |
| Language | TypeScript |
| Bundler/dev server | Vite 8 |
| Routing | React Router DOM 7 |
| Real-time transport | Socket.IO 4.8 client/server |
| Video playback | YouTube IFrame API |
| Video calling | Agora RTC SDK for Web |
| Backend | Node.js, Express 4 |
| Backend token creation | `agora-token` |
| Icons | `lucide-react` |
| Emoji UI | `emoji-picker-react` |
| Testing | Node assertion scripts, jsdom, Vite SSR |
| Linting | oxlint |

---

## Project structure

```text
SyncSound/
├── backend/
│   ├── server.js          Express, Socket.IO, room protocol, REST endpoints
│   ├── roomState.js       In-memory rooms, queues, chat, playback, drawings
│   ├── callSignaling.js   Agora call signaling
│   ├── agoraToken.js      Agora RTC token builder
│   ├── youtubeSearch.js   YouTube Data API search and metadata proxy
│   └── package.json       Backend dependencies
├── src/
│   ├── App.tsx            Main application orchestration
│   ├── components/
│   │   ├── chat/          Chat panel and emoji picker
│   │   ├── common/        Shared UI components
│   │   ├── layout/        Desktop headers
│   │   ├── player/        Player, controls, artwork, reactions
│   │   ├── queue/         Queue and add-track UI
│   │   ├── Mobile*.tsx    Mobile layouts
│   ├── features/call/     Agora call state and call UI
│   ├── hooks/             Socket, room, player, library, notification hooks
│   ├── pages/             Create, join, search, and library views
│   ├── styles/            Mobile styles
│   ├── types/             Shared TypeScript types
│   └── utils/             Client ID, names, room codes, YouTube helpers
├── tests/                 Test and render scripts
├── public/                Static public assets
├── dist-search/           Previously built search-demo output
├── package.json           Frontend scripts and dependencies
├── vite.config.ts         Vite configuration
└── README.md
```

---

## Prerequisites

- Node.js 18 or newer is recommended.
- npm.
- A modern browser with JavaScript enabled.
- Internet access for YouTube playback.

Optional integrations:

- YouTube Data API v3 key for search.
- Agora App ID and App Certificate for video calls.
- TURN credentials for reliable calls across restrictive networks.

---

## Installation

Clone the repository and install dependencies for both applications.

```bash
git clone https://github.com/TarunBonu547/SyncSound.git
cd SyncSound
npm install
npm install --prefix backend
```

No database or migration step is required.

---

## Running locally

Start the backend in one terminal:

```bash
node backend/server.js
```

The backend listens on `http://localhost:4000` by default.

Start the frontend in a second terminal:

```bash
npm run dev
```

Vite normally starts at `http://localhost:5173`. Open that address in your browser.

To test synchronization:

1. Create a room in one browser.
2. Copy the room code or invite link.
3. Join from another window, browser profile, or device.
4. Add a YouTube track and verify that playback follows the shared timeline.

---

## Environment variables

Create a root `.env` or `.env.local` file for frontend variables. Restart Vite after changing Vite variables.

### Frontend variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `VITE_SOCKET_URL` | No | `http://localhost:4000` | Backend Socket.IO and REST base URL |
| `VITE_API_URL` | No | `VITE_SOCKET_URL` | REST API base used for YouTube and Agora endpoints |
| `VITE_AGORA_APP_ID` | For calls | None | Public Agora App ID; must match `AGORA_APP_ID` |
| `VITE_ICE_SERVERS` | No | Google public STUN servers | JSON array of ICE server objects |
| `VITE_TURN_URL` | No | None | TURN URL added when no TURN server is already in `VITE_ICE_SERVERS` |
| `VITE_TURN_USERNAME` | No | None | TURN username |
| `VITE_TURN_CREDENTIAL` | No | None | TURN credential |
| `VITE_SYNC_DEBUG` | No | Disabled | Set to `1` to enable browser sync logs |

Example frontend configuration:

```dotenv
VITE_SOCKET_URL=http://localhost:4000
VITE_API_URL=http://localhost:4000

# Optional Agora configuration
VITE_AGORA_APP_ID=replace-with-public-app-id

# Optional TURN configuration
VITE_TURN_URL=turn:turn.example.com:3478
VITE_TURN_USERNAME=replace-with-username
VITE_TURN_CREDENTIAL=replace-with-short-lived-credential
```

For `VITE_ICE_SERVERS`, use a JSON array:

```dotenv
VITE_ICE_SERVERS=[{"urls":["stun:stun.l.google.com:19302","stun:stun1.l.google.com:19302"]},{"urls":"turn:turn.example.com:3478","username":"user","credential":"credential"}]
```

### Backend variables

Set backend variables in the process environment or in the shell that starts `server.js`.

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `PORT` | No | `4000` | HTTP and Socket.IO listening port |
| `FRONTEND_URL` | No | `*` | Comma-separated allowed Socket.IO CORS origins |
| `ROOM_TTL_MS` | No | `300000` | Time an empty room remains in memory |
| `SYNC_DEBUG` | No | Disabled | Set to `1` to enable server sync diagnostics |
| `YOUTUBE_API_KEY` | For search | None | YouTube Data API v3 key |
| `YOUTUBE_API_BASE_URL` | No | Google YouTube v3 base URL | API base override, mainly used by tests |
| `YOUTUBE_SEARCH_CACHE_MS` | No | `60000` | In-memory search cache lifetime; `0` disables caching |
| `AGORA_APP_ID` | For calls | None | Agora App ID |
| `AGORA_APP_CERTIFICATE` | For calls | None | Agora App Certificate |

Example backend configuration:

```bash
PORT=4000
FRONTEND_URL=http://localhost:5173
ROOM_TTL_MS=300000
YOUTUBE_API_KEY=replace-with-youtube-data-api-key
YOUTUBE_SEARCH_CACHE_MS=60000
AGORA_APP_ID=replace-with-agora-app-id
AGORA_APP_CERTIFICATE=replace-with-agora-app-certificate
SYNC_DEBUG=0
```

On Windows PowerShell, set a variable for the current process like this:

```powershell
$env:YOUTUBE_API_KEY="replace-with-key"
$env:AGORA_APP_ID="replace-with-app-id"
$env:AGORA_APP_CERTIFICATE="replace-with-certificate"
node backend/server.js
```

### Security notes

- Never expose `YOUTUBE_API_KEY` or `AGORA_APP_CERTIFICATE` in `VITE_*` variables.
- `VITE_AGORA_APP_ID` is public and is used only by the browser.
- Agora certificates must remain on the backend.
- TURN credentials are visible to browser users; prefer short-lived credentials.
- The current API membership checks should not be treated as strong authentication.

---

## Using SyncSound

### Create a room

1. Enter a display name.
2. Enter a room name.
3. Select **Create your room**.
4. Share the generated code or invite link.

The room creator is registered as host. Room codes are uppercased and normalized on the server.

### Join a room

Enter `SS-XXXXXX` manually, or open an invite link with `?room=SS-XXXXXX` or `?code=SS-XXXXXX`. When the display name is already saved, an invite can join automatically.

### Add music

You can:

- Search for embeddable YouTube videos.
- Paste a YouTube watch link.
- Paste a `youtu.be` short link.
- Paste a YouTube Shorts link.
- Add a track directly to the queue.

### Manage the queue

Use queue controls to reorder, remove, dedicate, or play an entry immediately. The server advances to the next queue item when the active track reports that it ended.

### Chat and draw

Open the chat drawer or dedicated mobile chat to send a message or reply. Use the drawing tools to collaborate on the room canvas. A shared drawing is ephemeral and is lost when the backend restarts.

### Video calls

When Agora is configured, open the call window from the room. The call requires microphone and optionally camera permission. Public STUN servers are used unless another ICE configuration is supplied.

---

## Real-time behavior

### Authoritative room state

`backend/roomState.js` is the source of truth for the active room timeline. Each playback snapshot contains:

- Current YouTube video ID.
- Position anchor.
- Play/pause status.
- Server update timestamp.
- Monotonic revision.
- Track transition ID.

The server updates the revision whenever it applies a playback or track change.

### Time and drift

The backend sends `serverNow` with joining snapshots. The client estimates its clock offset and predicts the current server position using elapsed wall-clock time.

Once per second, the client compares local player time to the predicted position. When drift exceeds roughly 1.2 seconds, it seeks to the room position. Normal YouTube buffering can produce temporary drift, but the reconciliation loop should bring the player back into range.

### Stale updates

Clients ignore playback updates older than their latest applied revision. The server also protects track-end handling with transition IDs so repeated end events do not advance the queue more than once.

### Reconnection

Joining or reconnecting sends the client:

- Current playback snapshot.
- Queue.
- Participants.
- Chat history.
- Drawing state.
- Host and client status.

Client presence is socket-based. A refresh receives a new socket but can reuse the tab's client ID and display name.

---

## HTTP API

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Returns backend health and the current room count |
| `GET` | `/api/youtube/search?q=QUERY` | Search embeddable YouTube videos |
| `GET` | `/api/youtube/video?id=VIDEO_ID` | Retrieve metadata for one YouTube video |
| `GET` | `/api/agora/token` | Issue an Agora RTC token for a room member |

### YouTube search

The YouTube API key is kept in the backend. Browser requests go through `/api/youtube/search` and `/api/youtube/video`.

Supported query parameters:

| Parameter | Example | Description |
| --- | --- | --- |
| `q` | `lofi beats` | Search term, maximum 100 characters |
| `pageToken` | opaque token | Next page token |
| `max` | `10` | Number of results, limited to 1–25 |

### Agora token

The token endpoint requires `code`, `channel`, `uid`, and `socketId`. The channel must match the room code and the UID must match the participant's stored client ID.

---

## Socket events

The main room protocol is implemented in `backend/server.js`. Important event families include:

| Event family | Examples |
| --- | --- |
| Room lifecycle | `create-room`, `join-room`, `leave-room`, `room-update` |
| Chat | `chat:send`, `chat:new`, `chat:history`, `TYPING_START`, `TYPING_STOP` |
| Queue | `QUEUE_ADD`, `QUEUE_REMOVE`, `QUEUE_REORDER`, `QUEUE_PLAY`, `QUEUE_EDIT_DEDICATION` |
| Playback | `PLAYBACK_UPDATE`, `TRACK_ENDED`, `playback-update` |
| Reactions | `SONG_REACTION`, `reaction-update` |
| Drawing | `DRAW_STROKE_START`, `DRAW_STROKE_MOVE`, `DRAW_STROKE_END`, `DRAW_UNDO`, `DRAW_CLEAR` |
| Video call | `call:invite`, `call:accept`, `call:decline`, `call:hangup`, `call:offer`, `call:answer`, `call:ice` |

Event payloads and callback responses are implementation details of the current protocol. Most mutations return `{ ok, ... }` callbacks with an error string when rejected.

---

## Testing

Start the backend before running integration tests.

```bash
node backend/server.js
npm test
```

The test suite includes:

| Command | Scope |
| --- | --- |
| `npm run test:room` | Room creation, joining, presence, leaving |
| `npm run test:chat` | Chat limits and room isolation |
| `npm run test:queue` | Queue mutations and playback commands |
| `npm run test:display-name` | Display-name normalization |
| `npm run test:ice-config` | STUN/TURN configuration |
| `npm run test:search` | YouTube backend and client search helpers |
| `npm run test:render` | Vite SSR build and jsdom render check |

Additional integration tests can be run directly:

```bash
node tests/agora-token.test.cjs
node tests/agora-token-url.test.cjs
node tests/api-url.test.cjs
node tests/reactions.test.js
```

Set `BACKEND_URL` to test a backend other than `http://localhost:4000`:

```bash
BACKEND_URL=http://localhost:4000 npm test
```

Lint the project with:

```bash
npm run lint
```

---

## Production build

Build the frontend:

```bash
npm run build
```

This runs `tsc -b` and creates the Vite production bundle in `dist/`.

Preview the built frontend locally:

```bash
npm run preview
```

Start the backend as a separate production process:

```bash
npm --prefix backend start
```

The frontend and backend can be deployed to separate hosts. Set `VITE_SOCKET_URL` and `VITE_API_URL` at frontend build time to point to the public backend URL.

---

## Deployment

### Frontend

Deploy `dist/` to a static host such as Netlify, Vercel, GitHub Pages, or a static web server.

At build time, provide:

```dotenv
VITE_SOCKET_URL=https://api.example.com
VITE_API_URL=https://api.example.com
VITE_AGORA_APP_ID=replace-with-public-app-id
```

The host must serve `index.html` for application routes. The app also works with root invite URLs containing `?room=...`.

### Backend

Deploy `backend/` to a Node host that supports WebSockets and long-lived HTTP connections.

Set `PORT`, `FRONTEND_URL`, YouTube variables, and optional Agora variables in the host environment.

For a small deployment:

```text
Frontend: https://sync.example.com
Backend:  https://api.example.com
FRONTEND_URL=https://sync.example.com
```

Do not use `FRONTEND_URL=*` for a production frontend that requires controlled origins. Socket.IO origins should list the exact frontend URLs.

### Stateless deployment caveat

All room state is process-local. Horizontal scaling requires a shared room store and Socket.IO adapter; the repository does not currently provide Redis or a database. Load balancing may send users to a backend process that has no copy of their room.

---

## Storage and privacy

SyncSound stores personal UI state in browser storage:

| Storage | Key area | Purpose |
| --- | --- | --- |
| `sessionStorage` | Client ID | Identifies a tab across refreshes |
| `localStorage` | Display name | Remembers the user's name |
| `localStorage` | Liked tracks | Personal liked-song library |
| `localStorage` | Recent tracks | Personal recently heard list |
| `localStorage` | Recent rooms | Up to the latest recently visited rooms |
| `localStorage` | Chat notification mute | Persists chat sound preference |
| `sessionStorage` | Last playback snapshot | Helps reconcile browser background/return behavior |

Room data is not written to a database. It disappears after backend restart or once empty-room TTL cleanup removes it.

---

## Known limitations

- Rooms exist only in backend memory.
- A backend restart disconnects all rooms and loses chat, queue, playback, drawings, and reactions.
- There is no Redis/Socket.IO scaling adapter for multiple backend instances.
- YouTube playback is not frame-perfect and depends on buffering and autoplay policies.
- Browser policies may require a user gesture before audio starts.
- Some YouTube videos cannot be embedded or are blocked in a region.
- Mobile browsers may throttle background playback.
- Agora calls are described as two-person in the UI and should be configured and tested as such.
- Room membership uses socket/client identifiers rather than account authentication.
- The app has no database-backed user accounts or persistent rooms.
- Static demo HTML files and `dist-search/` are separate artifacts and are not the primary application entry point.

---

## Troubleshooting

### Frontend cannot reach the backend

Check that:

- The backend is running on port 4000.
- `VITE_SOCKET_URL` and `VITE_API_URL` match the backend.
- Vite was restarted after changing environment variables.
- `FRONTEND_URL` includes the frontend origin if CORS restrictions are enabled.

### Room code is not found

The room may have expired after its last participant left. Room TTL is controlled by `ROOM_TTL_MS`. Backend restarts also remove every room.

### YouTube search is disabled

Set `YOUTUBE_API_KEY` in the backend environment, enable YouTube Data API v3 for the key's Google Cloud project, and restart the backend.

### Agora calls do not connect

Check that:

- `AGORA_APP_ID` and `AGORA_APP_CERTIFICATE` are set on the backend.
- `VITE_AGORA_APP_ID` is set in the frontend build.
- Both Agora values refer to the same project.
- Microphone/camera browser permissions are granted.
- A TURN server is configured for restrictive networks.

### Playback keeps drifting

Try:

- Waiting for buffering to finish.
- Refreshing the room to receive a fresh authoritative snapshot.
- Using `VITE_SYNC_DEBUG=1` or `SYNC_DEBUG=1` for diagnostics.
- Avoiding a network that blocks YouTube IFrame traffic.

---

## Contributing

Contributions are welcome.

1. Fork the repository.
2. Create a focused feature or fix branch.
3. Keep frontend and backend changes synchronized.
4. Add or update Node tests for protocol behavior.
5. Run `npm run lint`, `npm run build`, and the relevant test commands.
6. Open a pull request with a clear description and reproduction steps.

Useful conventions in the existing code:

- Keep room code formats and display-name limits consistent across frontend and backend.
- Keep socket mutations room-scoped.
- Never add secret credentials to `VITE_*` variables.
- Keep YouTube API keys on the backend.
- Preserve stale-revision and track-transition protections.

---

## License

No license file is currently included in this repository. Add an SPDX license or a `LICENSE` file before making the project available for reuse outside the repository owners.
