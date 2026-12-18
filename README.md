# PairDesk — Real-Time 1-on-1 Mentor–Student Coding Platform

PairDesk is a full-stack, real-time mentorship and collaborative coding platform designed for seamless 1-on-1 live sessions. Mentors and students can join shared rooms, write and execute code across multiple languages, communicate via live chat, and optionally start WebRTC audio/video calls.

## Live Demo

- **Frontend (Vercel):** https://pairdesk-iota.vercel.app
- **Backend API (Render):** https://pairdesk-cdih.onrender.com
- **Repository:** https://github.com/dharsini1210-pixel/pairdesk

## Features

- **Shared Live Workspace:** Real-time synchronized code editor between mentor and student using Socket.io.
- **Multi-Language Code Execution:** Run code directly inside the session using the Wandbox API with Piston fallback support (`JavaScript`, `TypeScript`, `Python`, `Java`, `C++`) and optional `stdin` support.
- **Real-Time Session Chat:** Instant room-based messaging independent of audio/video calls.
- **Optional WebRTC Audio/Video Calls:** One-click **Start Call** button to enable peer-to-peer voice and video when needed.
- **Session Management:** Room code sharing, copyable invite links, live call timer, session duration tracking, and session snapshots.
- **Secure Authentication:** JWT-based user authentication with hashed passwords (`bcryptjs`).

## Tech Stack

- **Frontend:** Next.js (App Router, TypeScript), React, Tailwind CSS, Socket.io Client
- **Backend:** Node.js, Express.js, Socket.io, Mongoose
- **Database:** MongoDB Atlas
- **Code Runner:** Wandbox Public Compile API (with Piston fallback)
- **Authentication:** JSON Web Tokens (JWT), `bcryptjs`
- **Deployment:** Vercel (Frontend), Render (Backend)

## Project Structure

- `backend/routes/runRoutes.js` — Multi-language code execution route (Wandbox + Piston fallback)
- `backend/index.js` — Express server, Socket.io & API routes
- `backend/package.json` — Backend dependencies and scripts
- `frontend/` — Next.js App Router frontend
- `screenshots/` — Application UI screenshots
- `README.md` — Project documentation

## Environment Variables

### Backend (`backend/.env`)

```env
PORT=5000
MONGODB_URI=your_mongodb_atlas_connection_string
JWT_SECRET=your_jwt_secret