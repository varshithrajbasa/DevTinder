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
| GET | `/chat/:targetUserId/messages` | Yes | Fetch 20–50 messages (`limit` default 20, max 50) with `before` cursor or `page` for older messages |
| POST | `/chat/:targetUserId/messages` | Yes | Send and persist a message to an accepted connection |
| PATCH | `/chat/:targetUserId/read` | Yes | Mark incoming messages from the target user as read |

## Socket.IO Events

Connect to `http://localhost:3000` with `withCredentials: true` (or `auth: { token }`).

- **Client -> Server**: `joinChat`, `sendMessage`, `fetchMessages`, `markAsRead`, `typing`, `stopTyping`, `getOnlineStatus`
- **Server -> Client**: `onlineUsers`, `userStatus`, `receiveMessage`, `messagesFetched`, `messagesRead`, `typing`, `stopTyping`, `onlineStatus`, `chatError`
