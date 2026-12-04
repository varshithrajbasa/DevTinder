# DevTinder API

Use `http://localhost:3000` as the base URL. Routes under `/profile`, `/request`, and `/user` require the authentication cookie set by `/auth/login`.

| Method | Route | Authentication | Description |
| ------ | ----- | -------------- | ----------- |
| GET | `/api/status` | No | Check whether the API is running |
| GET | `/health` | No | Detailed API, environment, and MongoDB health check |
| POST | `/auth/signup` | No | Create a user account |
| POST | `/auth/login` | No | Log in and set the authentication cookie |
| POST | `/auth/logout` | No | Clear the authentication cookie |
| GET | `/profile/view` | Yes | View the current user's profile |
| PATCH | `/profile/edit` | Yes | Update the current user's profile |
| PATCH | `/profile/password/update` | Yes | Update the current user's password |
| POST | `/request/send/:status/:toUserId` | Yes | Send a connection request (`interested` or `ignored`) |
| POST | `/request/review/:status/:requestId` | Yes | Accept or reject an incoming request (`accepted` or `rejected`) |
| GET | `/user/connections` | Yes | List the current user's accepted connections (includes `isOnline` and `lastSeen`) |
| GET | `/user/requests/received` | Yes | List incoming interested requests |
| GET | `/user/feed` | Yes | Get users to browse; accepts optional `page` and `limit` query parameters |
| GET | `/chat/conversations` | Yes | List the current user's chat conversations with last message, unread count, and online status |
| GET | `/chat/pusher/config` | Yes | Get public Pusher client config (`enabled`, `key`, `cluster`, `channel`, `presenceChannel`) |
| POST | `/chat/pusher/auth` | Yes | Authorize Pusher private/presence channels (`private-user-*`, `private-chat-*`, `presence-chat-*`, `presence-online`) |
| POST | `/chat/presence` | Yes | Update the current user's online/offline status and broadcast `userStatus` |
| GET | `/chat/:targetUserId/messages` | Yes | Fetch 20–50 messages (`limit` default 20, max 50) with `before` cursor or `page` for older messages |
| POST | `/chat/:targetUserId/messages` | Yes | Send and persist a message to an accepted connection (triggers Pusher `receiveMessage`) |
| PATCH | `/chat/:targetUserId/read` | Yes | Mark incoming messages from the target user as read (triggers Pusher `messagesRead`) |
| POST | `/chat/:targetUserId/typing` | Yes | Send typing/stop-typing state (`{ isTyping }`) to an accepted connection |
| POST | `/webhooks/pusher` | Pusher HMAC | Handle Pusher `channel_occupied` / `channel_vacated` webhooks to sync online status |

## Pusher Realtime Events (Vercel Serverless)

Subscribe via `pusher-js` using `GET /chat/pusher/config` and `authEndpoint: "<API_URL>/chat/pusher/auth"` (with `withCredentials: true`):

- **Channels**: `private-user-<userId>` (recommended), `presence-online`, `private-chat-<userIdA>_<userIdB>`, `presence-chat-<userIdA>_<userIdB>`
- **Events**: `receiveMessage`, `messagesRead`, `typing`, `stopTyping`, `userStatus`

## Socket.IO Events (Persistent Node / Local)

Connect to `http://localhost:3000` with `withCredentials: true` (or `auth: { token }`).

- **Client -> Server**: `joinChat`, `sendMessage`, `fetchMessages`, `markAsRead`, `typing`, `stopTyping`, `getOnlineStatus`
- **Server -> Client**: `onlineUsers`, `userStatus`, `receiveMessage`, `messagesFetched`, `messagesRead`, `typing`, `stopTyping`, `onlineStatus`, `chatError`
