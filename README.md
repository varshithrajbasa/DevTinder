# DevTinder

DevTinder is a Node.js and Express backend for a developer networking app. It provides account authentication, profile management, connection requests, and a feed of other users. MongoDB stores user and connection data.

## Requirements

- Node.js and npm
- A MongoDB database

## Getting started

1. Install dependencies:

   ```sh
   npm install
   ```

2. Create a `.env` file from the example:

   ```sh
   cp .env.example .env
   ```

   On Windows PowerShell, you can use `Copy-Item .env.example .env`.

3. Set the following values in `.env`:

   | Variable | Description |
   | --- | --- |
   | `MONGODB_URI` | MongoDB connection string |
   | `SALT_ROUNDS` | Number of bcrypt salt rounds used to hash passwords |
   | `JWT_SECRET` | Secret used to sign authentication tokens |
   | `PORT` | Specify the port you want to run the aserver on|
   | `ALLOWED_DOMAINS` | Allow Cross domain Url |
| `PUSHER_APP_ID` | Pusher Channels App ID (optional for local, required for Vercel realtime) |
| `PUSHER_KEY` | Pusher Channels public key |
| `PUSHER_SECRET` | Pusher Channels secret |
| `PUSHER_CLUSTER` | Pusher Channels cluster (e.g. `ap2`, `us2`, `mt1`) |

4. Start the server:

   ```sh
   npm start
   ```

   The API runs on `http://localhost:3000`. The `npm run dev` script is also available if nodemon is installed.

The server connects to MongoDB before it starts listening.

## Authentication

Sign up and log in using the `/auth` routes. A successful login sets an HTTP-only `token` cookie containing an eight-hour JWT. Send that cookie with requests to protected routes under `/profile`, `/request`, and `/user`. Logging out clears the cookie.

## API

The API accepts JSON request bodies. Use `http://localhost:3000` as the base URL.

| Method | Route | Authentication | Description |
| --- | --- | --- | --- |
| `GET` | `/api/status` | No | Check whether the API is running |
| `GET` | `/health` | No | Detailed API, environment, and MongoDB health status |
| `POST` | `/auth/signup` | No | Create an account |
| `POST` | `/auth/login` | No | Log in and set the authentication cookie |
| `POST` | `/auth/logout` | No | Clear the authentication cookie |
| `GET` | `/profile/view` | Yes | View the current user's profile |
| `PATCH` | `/profile/edit` | Yes | Update profile fields |
| `POST` | `/request/send/:status/:toUserId` | Yes | Send a request with status `interested` or `ignored` |
| `POST` | `/request/review/:status/:requestId` | Yes | Review an incoming request with status `accepted` or `rejected` |
| `GET` | `/user/connections` | Yes | List accepted connections with `isOnline` and `lastSeen` |
| `GET` | `/user/requests/received` | Yes | List incoming interested requests |
| `GET` | `/user/feed` | Yes | Browse users, with optional `page` and `limit` query parameters |
| `GET` | `/chat/conversations` | Yes | List conversations with unread counts and participant online status |
| `GET` | `/chat/pusher/config` | Yes | Get public Pusher client config (`key`, `cluster`, `channel`, `presenceChannel`) |
| `POST` | `/chat/pusher/auth` | Yes | Authorize Pusher private and presence channels |
| `POST` | `/chat/presence` | Yes | Update and broadcast online/offline status |
| `GET` | `/chat/:targetUserId/messages` | Yes | Fetch messages (20 default, max 50) with `before` cursor or `page` for older messages |
| `POST` | `/chat/:targetUserId/messages` | Yes | Send and store a message |
| `PATCH` | `/chat/:targetUserId/read` | Yes | Mark messages from a connection as read |
| `POST` | `/chat/:targetUserId/typing` | Yes | Broadcast typing/stop-typing indicator |
| `POST` | `/webhooks/pusher` | Pusher HMAC | Sync online status on `channel_occupied` / `channel_vacated` |

Signup requires `firstName`, `lastName`, `emailId`, `password`, `yearOfBirth`, and `gender`. The supported gender values are `Male`, `Female`, and `Other`; `skills` is optional.

Profile edits accept `firstName`, `lastName`, `yearOfBirth`, `gender`, and `skills`. The feed defaults to page 1 with 10 users per page and caps the page size at 50.

Chat messages are persisted in MongoDB and delivered in real time over Socket.IO (authenticated via the `token` cookie or `auth.token`). Message queries default to `limit=20` and cap at `50`; pass `before=<nextCursor>` (or `page`) to load older messages on demand. Real-time online presence is broadcast via `onlineUsers` and `userStatus` events.

For the API route list, see [apiList.md](./apiList.md).

## Scripts

| Command | Description |
| --- | --- |
| `npm start` | Start the API |
| `npm run dev` | Start the API with nodemon (install nodemon separately; it is not included in the project dependencies) |
