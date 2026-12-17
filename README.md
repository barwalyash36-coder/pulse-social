# Pulse — Mini Social Media Platform

**Pulse** is a full-stack social networking web application built with **HTML, CSS, Vanilla JavaScript**, **Node.js / Express.js**, and **MongoDB Atlas (Mongoose)**. It features an editorial minimalist **Warm Paper** (light) and **Obsidian** (dark) design system with responsive desktop and mobile layouts.

---

## Features

* **Authentication & Sessions:** Email/username + password registration and login (`bcrypt` password hashing + `HttpOnly`, `SameSite=Lax` JWT cookies), auth rate limiting, and persistent sessions.
* **Posts & Media Uploads:** Inline post composer with live 500-character counter, drag-and-drop image upload (`JPG`, `JPEG`, `PNG`, `WEBP`, max `5 MB`), lightbox preview, owner-only editing (text + image replacement/removal), and cascading deletion.
* **Feeds & Pagination:** Guest-accessible `Explore` feed and authenticated `Following` feed with `limit`/`offset` pagination (`Load more`).
* **Social Graph & Engagement:** Optimistic Like/Unlike toggles, paginated Comments CRUD, Follow/Unfollow toggles (with self-follow and duplicate prevention via MongoDB compound unique indexes), and **Who to Follow** suggestions.
* **User Profiles:** Public profile pages (`/profile.html?u=<username>`) with `Posts` and `Likes` tabs, Followers/Following modals, and Edit Profile modal (display name, bio, avatar upload/removal).
* **Unified Search & Custom 404:** Debounced search across users and posts (with regex-injection escaping), individual post threads (`/post.html?id=<postId>`), and custom editorial `404` states and `404.html`.

---

## Tech Stack

* **Frontend:** HTML5, CSS3 (Custom Properties), Modular Vanilla JavaScript (`fetch` API)
* **Backend:** Node.js, Express.js
* **Database:** MongoDB Atlas via Mongoose ODM
* **Security & Uploads:** `bcrypt`, `jsonwebtoken`, `cookie-parser`, `multer`, custom IP rate limiter, security headers

---

## Prerequisites

* **Node.js** `>= 18` (tested on `v24.18.0`) and **npm**
* A **MongoDB Atlas** cluster (or MongoDB connection URI)

---

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and fill in your values (never commit `.env`):
   ```bash
   cp .env.example .env
   ```
   On Windows PowerShell:
   ```powershell
   Copy-Item .env.example .env
   ```
   Required variables in `.env`:
   * `PORT=5000`
   * `NODE_ENV=development`
   * `MONGO_URI=<your-mongodb-atlas-connection-string>`
   * `JWT_SECRET=<strong-random-secret-key>`
   * `JWT_EXPIRES_IN=7d`
   * `UPLOADS_DIR` *(optional — defaults to `./uploads`; set to your persistent disk mount path in production, e.g., `/var/data/pulse-uploads`)*

3. **Start the application:**
   * **Development (auto-reload):**
     ```bash
     npm run dev
     ```
   * **Standard / Production:**
     ```bash
     NODE_ENV=production npm start
     ```
   Open `http://localhost:5000` in your browser.

---

## Running Tests

Run the full automated test suite (`node:test`):
```bash
npm test
```

---

## Deploying on Render

1. Connect your GitHub repository (`pulse-social`) as a **Web Service** on Render (or deploy via the included `render.yaml` Blueprint).
2. Use:
   * **Build Command:** `npm install`
   * **Start Command:** `npm start`
   * **Health Check Path:** `/api/health`
3. Add the following **Environment Variables** in Render:
   * `NODE_ENV=production`
   * `MONGO_URI=<your-mongodb-atlas-uri>`
   * `JWT_SECRET=<strong-random-secret>`
   * `JWT_EXPIRES_IN=7d`
   * `UPLOADS_DIR=/var/data/pulse-uploads` *(when using a Render Persistent Disk mounted at `/var/data/pulse-uploads`)*
4. In **MongoDB Atlas → Network Access**, allow Render's outbound IPs (or `0.0.0.0/0` if using Render dynamic outbound IPs).

---

## Project Structure

```text
CodeAlpha_SocialMediaPlatform/
├── .env.example
├── .gitignore
├── package.json
├── README.md
├── PRD.md
├── uploads/
│   ├── avatars/
│   └── posts/
├── server/
│   ├── server.js                 # Connects MongoDB & starts HTTP server
│   ├── app.js                    # Express app, security headers, static & API routes
│   ├── config/db.js              # Mongoose connection setup
│   ├── models/                   # User, Post, Comment, Like, Follow schemas & indexes
│   ├── middleware/               # auth.js, upload.js, rateLimit.js, errorHandler.js
│   ├── controllers/              # authController, userController, postController, commentController
│   ├── routes/                   # auth.js, users.js, posts.js, comments.js
│   └── tests/                    # auth.test.js, posts.test.js, social.test.js
└── public/
    ├── index.html                # Main 3-column feed, composer, search & Who to Follow
    ├── auth.html                 # Split-screen login & registration
    ├── profile.html              # User profile, Posts/Likes tabs, Edit & Follow modals
    ├── post.html                 # Single post detail & comment thread
    ├── 404.html                  # Custom editorial 404 page
    ├── css/                      # tokens.css, layout.css, components.css
    └── js/                       # api.js, theme.js, ui.js, auth.js, feed.js, profile.js, post.js
```
