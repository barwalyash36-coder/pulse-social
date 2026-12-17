# Product Requirements Document (PRD)

**Product Name:** Pulse — Mini Social Media Platform  
**Project:** CodeAlpha Full Stack Development — Task 2  
**Version:** 2.0  
**Date:** 2026-12-17  
**Status:** Ready for Development  
**Repository Name:** `CodeAlpha_SocialMediaPlatform`

---

## 1. Overview & Vision

**Pulse** is a modern, responsive mini social media web application built with **HTML, CSS, and Vanilla JavaScript** on the frontend, **Express.js** on the backend, and **MongoDB (Mongoose)** for persistent storage.

Users can create personalized profiles, publish text and image posts, engage through likes and comments, discover creators, and curate a personalized feed via a follow system. Beyond meeting all functional requirements, the platform is designed with a **distinctive, studio-grade editorial UI**, responsive multi-device layout, and smooth client-side interactions.

---

## 2. Target Audience & Personas

| Persona | Primary Goal | Key Actions |
|---------|--------------|-------------|
| **Content Creator** | Share updates, photos, and grow an audience | Customize profile & avatar, publish posts, monitor likes and follower growth |
| **Engaged Reader** | Discover people and interact with posts | Browse `Explore`, search users, follow creators, switch to `Following` feed, like & comment |
| **Evaluator / Reviewer** | Verify full-stack completeness and visual polish | Log in with a seeded demo account (or register), test CRUD, social interactions, and responsive UI |

---

## 3. UI/UX & Visual Design System

To ensure the application looks **unique and professional** (rather than a generic form-based template), the interface follows an **Editorial Minimalist** design system:

### 3.1 Layout Architecture
* **Desktop (`1024px+`) — 3-Column App Shell:**
  * **Left Rail (`240px`, sticky):** Brand wordmark, primary navigation (`Following` / `Explore` / `Profile`), **Light/Dark theme toggle**, and current user mini-card with logout action (or Login/Register CTA for guests).
  * **Center Stream (`max-width: 640px`):** Sticky translucent top bar with `Explore` / `Following` feed tabs (defaults to `Explore` for guests), an **inline post composer** (authenticated users), and paginated chronological post cards.
  * **Right Sidebar (`300px`, sticky):** Live unified search input (instant matching users dropdown + post search filter) and a **"Who to Follow"** creator discovery card.
* **Tablet (`768px–1023px`):** Right sidebar collapses; navigation rail compacts to icon + label or icon rail.
* **Mobile (`< 768px`):** Single-column feed with a fixed bottom navigation bar (`Explore`, `Following`, `Search`, `Profile`) and quick-post trigger.

### 3.2 Visual Tokens & Dual Theme
All styling uses CSS custom properties (`tokens.css`) supporting an instant **Light / Dark mode** toggle persisted in `localStorage`:

| Token | Light Theme ("Warm Paper") | Dark Theme ("Obsidian") |
|-------|----------------------------|-------------------------|
| Background | `#F8F7F4` | `#0E0F12` |
| Surface / Card | `#FFFFFF` | `#17191E` |
| Elevated Surface | `#F1EFEA` | `#1F2229` |
| Primary Text | `#141413` | `#F3F4F6` |
| Secondary / Muted | `#6B6A65` | `#9CA3AF` |
| Primary Accent | `#E04F33` (Terracotta Coral) | `#F06449` |
| Border | `#E6E4DD` | `#262932` |

* **Typography:** `Plus Jakarta Sans` (UI & body text), tight-tracked bold display headings for brand personality, and `JetBrains Mono` for counters and timestamps.
* **Avatars:** Uploaded profile pictures with automatic **color-coded monogram/initials fallback** for users without an image.
* **Feedback & Micro-Interactions:**
  * Optimistic UI updates on likes and follows (instant visual state change with rollback on error).
  * Shimmer **skeleton loaders** during data fetches and clean **empty states** with calls to action.
  * Custom slide-in **toast notifications** and styled **modal dialogs** (zero native `alert()` or `confirm()` popups).

---

## 4. Functional Requirements

### FR-1: Authentication & Sessions
* **FR-1.1** Users can register with `username` (unique, 3–24 alphanumeric/underscore chars), `display_name`, `email` (unique), and `password` (min 8 chars).
* **FR-1.2** Users can log in using username or email plus password.
* **FR-1.3** Passwords are salted and hashed server-side using `bcrypt`.
* **FR-1.4** Sessions persist across page reloads via `HttpOnly` JWT cookies (`SameSite=Lax`); `/api/auth/me` restores client auth state.
* **FR-1.5** Users can log out cleanly, destroying the active session cookie.
* **FR-1.6** Guests can browse the `Explore` feed, search users/posts, and view public profiles and post threads, but must log in to create posts, like, comment, follow, or view `Following`. Protected routes return `401 Unauthorized` when unauthenticated and `403 Forbidden` when attempting to modify another user's content.

### FR-2: User Profiles & Discovery
* **FR-2.1** Public profile page showing `display_name`, `@username`, avatar, `bio`, join date, `followers_count`, `following_count`, `is_following` state, and **two tabs: `Posts` and `Likes`** (paginated). Invalid usernames render a custom `404` profile-not-found state.
* **FR-2.2** Authenticated users can edit only their own profile (`display_name`, `bio` up to 160 chars, and `profile_pic` upload with instant preview; old avatar file cleaned up on replacement) via an Edit Profile modal.
* **FR-2.3** Clickable **Followers** and **Following** modals listing users with inline follow/unfollow buttons.
* **FR-2.4** Unified search supporting both users (`?q=`) and posts (`?q=`), plus a **"Who to Follow"** discovery widget showing suggested unfollowed accounts.

### FR-3: Posts & Feeds
* **FR-3.1** Inline post composer at the top of the feed (authenticated users) supporting text (1–500 chars with live counter) and optional image upload (`JPG`, `PNG`, `WEBP`, max 5 MB) with drag-and-drop/preview.
* **FR-3.2** Two feed views:
  * **Explore:** All posts, ordered newest first (accessible to guests and authenticated users).
  * **Following:** Posts from followed users (and own posts), ordered newest first (authenticated users only).
* **FR-3.3** Pagination (`limit` & `offset`, default 10 posts per batch with "Load more") across feeds, profile tabs, and comments.
* **FR-3.4** Post detail view displaying full post content, image lightbox/view, and comment thread; invalid post IDs render a custom `404` post-not-found state.
* **FR-3.5** Authors can edit their own posts (updating `content`, replacing the attached image, or removing the attached image, marked with an edited indicator) or delete their own posts (confirmation modal + cascading cleanup of comments, likes, and stored image file).

### FR-4: Comments
* **FR-4.1** Authenticated users can comment on any post (1–300 chars).
* **FR-4.2** Each comment displays author avatar, `display_name`, `@username`, relative timestamp (e.g., `5m ago`), and comment text.
* **FR-4.3** Comment authors can edit or delete only their own comments.
* **FR-4.4** Parent post `comment_count` updates dynamically when comments are added or deleted.

### FR-5: Likes System
* **FR-5.1** Authenticated users can toggle like/unlike on any post with a single click.
* **FR-5.2** Duplicate likes are prevented at both API and database levels (`UNIQUE(user_id, post_id)`).
* **FR-5.3** Feed and post endpoints return `like_count` and `is_liked` directly to avoid extra per-post requests.

### FR-6: Follow System
* **FR-6.1** Authenticated users can toggle follow/unfollow on any other user.
* **FR-6.2** Users cannot follow themselves (enforced at both API and database levels).
* **FR-6.3** Follower and following counts update accurately on profiles and discovery cards.

---

## 5. Non-Functional Requirements

| Category | Requirement |
|----------|-------------|
| **Security & XSS** | Escape all user-generated text before rendering (`textContent` / safe DOM creation; never raw `innerHTML` with user strings). Hash all passwords; store secrets in `.env`. |
| **Upload Validation** | Restrict uploads to `.jpg`, `.jpeg`, `.png`, `.webp` under `5 MB`; store with unique generated filenames. |
| **Performance** | Aggregate `like_count`, `comment_count`, `is_liked`, and `is_following` in backend queries (no N+1 client requests). |
| **Responsiveness** | Fully usable across desktop, tablet, and mobile viewports with zero horizontal overflow. |
| **Setup & Seed Data** | Include a `.env.example`, `README.md`, and a **seed script** populating realistic sample users, posts, comments, likes, and follows for instant demo readiness. |

---

## 6. Finalized Tech Stack

| Layer | Technology |
|-------|------------|
| **Frontend** | HTML5, CSS3 (Custom Properties), Modular Vanilla JS (`fetch` API) |
| **Backend** | Node.js + Express.js |
| **Database** | MongoDB via Mongoose ODM |
| **Auth** | `bcrypt` + `jsonwebtoken` (`HttpOnly` cookie) + `cookie-parser` |
| **Uploads** | `multer` (local `/uploads/avatars` and `/uploads/posts` with MIME + size validation) |
| **Config** | `dotenv` (`.env` / `.env.example`) |

---

## 7. Database Schema (MongoDB / Mongoose)

Normalized collections with explicit Mongoose references, compound unique indexes, and application-level cascading cleanup:

### `users`
| Field | Type | Constraints / Indexes |
|-------|------|-----------------------|
| `_id` | ObjectId | Primary Key |
| `username` | String | Required, Unique index, lowercase, trimmed, 3–24 chars (`^[a-zA-Z0-9_]+$`) |
| `display_name` | String | Required, trimmed, 1–50 chars |
| `email` | String | Required, Unique index, lowercase |
| `password_hash` | String | Required (`select: false`) |
| `bio` | String | Default `""`, max 160 chars |
| `profile_pic` | String | Default `null` |
| `createdAt` / `updatedAt` | Date | Managed by Mongoose `{ timestamps: true }` |

### `posts`
| Field | Type | Constraints / Indexes |
|-------|------|-----------------------|
| `_id` | ObjectId | Primary Key |
| `user_id` | ObjectId | Required, ref `User`, indexed (`{ user_id: 1, createdAt: -1 }`) |
| `content` | String | Required, trimmed, 1–500 chars |
| `image_url` | String | Default `null` |
| `is_edited` | Boolean | Default `false` |
| `createdAt` / `updatedAt` | Date | Managed by `{ timestamps: true }`, indexed `{ createdAt: -1 }` |

### `comments`
| Field | Type | Constraints / Indexes |
|-------|------|-----------------------|
| `_id` | ObjectId | Primary Key |
| `post_id` | ObjectId | Required, ref `Post`, indexed (`{ post_id: 1, createdAt: 1 }`) |
| `user_id` | ObjectId | Required, ref `User` |
| `text` | String | Required, trimmed, 1–300 chars |
| `is_edited` | Boolean | Default `false` |
| `createdAt` / `updatedAt` | Date | Managed by `{ timestamps: true }` |

### `likes`
| Field | Type | Constraints / Indexes |
|-------|------|-----------------------|
| `_id` | ObjectId | Primary Key |
| `user_id` | ObjectId | Required, ref `User` |
| `post_id` | ObjectId | Required, ref `Post`, indexed (`{ post_id: 1 }`) |
| `createdAt` | Date | Managed by `{ timestamps: true }` |
| *Index* | | Compound Unique Index `{ user_id: 1, post_id: 1 }` |

### `follows`
| Field | Type | Constraints / Indexes |
|-------|------|-----------------------|
| `_id` | ObjectId | Primary Key |
| `follower_id` | ObjectId | Required, ref `User` |
| `following_id` | ObjectId | Required, ref `User`, indexed (`{ following_id: 1 }`) |
| `createdAt` | Date | Managed by `{ timestamps: true }` |
| *Constraints* | | Compound Unique Index `{ follower_id: 1, following_id: 1 }`; self-follow rejected in schema hook & controller |

---

## 8. REST API Specification

### Authentication (`/api/auth`)
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| `POST` | `/api/auth/register` | Register new user and start session | No |
| `POST` | `/api/auth/login` | Log in with username/email + password | No |
| `POST` | `/api/auth/logout` | End current session | Yes |
| `GET` | `/api/auth/me` | Get current authenticated user info | Yes |

### Users & Follow Graph (`/api/users`)
> **Routing Note:** Register static routes (`/suggestions`, `/search`, `/me`) **before** dynamic `/:username` routes.

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| `GET` | `/api/users/suggestions` | Suggested users to follow ("Who to Follow") | Optional |
| `GET` | `/api/users/search?q=` | Search users by `username` or `display_name` | No |
| `PUT` | `/api/users/me` | Update own `display_name`, `bio`, `profile_pic` (`multipart/form-data`) | Yes |
| `GET` | `/api/users/:username` | Public profile + follower/following counts & `is_following` (`404` if not found) | Optional |
| `GET` | `/api/users/:username/posts?limit=10&offset=0` | Paginated posts authored by user | Optional |
| `GET` | `/api/users/:username/likes?limit=10&offset=0` | Paginated posts liked by user | Optional |
| `POST` | `/api/users/:id/follow` | Toggle follow/unfollow; returns `{ following, followers_count }` | Yes |
| `GET` | `/api/users/:id/followers?limit=20&offset=0` | Paginated list of user's followers | Optional |
| `GET` | `/api/users/:id/following?limit=20&offset=0` | Paginated list of accounts user is following | Optional |

### Posts, Comments & Likes (`/api/posts` & `/api/comments`)
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| `GET` | `/api/posts?tab=explore\|following&limit=10&offset=0&q=` | Paginated feed with author info, `like_count`, `comment_count`, `is_liked` | Optional (`following` requires auth) |
| `POST` | `/api/posts` | Create post (`multipart/form-data`: `content` + optional `image`) | Yes |
| `GET` | `/api/posts/:id` | Single post details + engagement counts (`404` if not found) | Optional |
| `PUT` | `/api/posts/:id` | Update own post (`multipart/form-data`: `content`, optional new `image`, or `remove_image=true`; `403` if not owner) | Yes |
| `DELETE` | `/api/posts/:id` | Delete own post + cascade comments, likes & image file (`403` if not owner) | Yes |
| `POST` | `/api/posts/:id/like` | Toggle like/unlike; returns `{ liked, like_count }` | Yes |
| `GET` | `/api/posts/:id/comments?limit=20&offset=0` | Paginated comments on post with author info | No |
| `POST` | `/api/posts/:id/comments` | Add comment to post | Yes |
| `PUT` | `/api/comments/:id` | Edit own comment (`403` if not owner) | Yes |
| `DELETE` | `/api/comments/:id` | Delete own comment (`403` if not owner) | Yes |

---

## 9. Project Structure

```text
CodeAlpha_SocialMediaPlatform/
├── README.md
├── .env.example
├── .gitignore
├── package.json
├── server/
│   ├── server.js                 # Entry point: connects MongoDB & starts Express
│   ├── app.js                    # Express middleware, static routes, error handler
│   ├── config/
│   │   └── db.js                 # Mongoose connection setup
│   ├── models/
│   │   ├── User.js
│   │   ├── Post.js
│   │   ├── Comment.js
│   │   ├── Like.js
│   │   └── Follow.js
│   ├── middleware/
│   │   ├── auth.js               # requireAuth & optionalAuth
│   │   ├── upload.js             # Multer MIME/size validation & storage
│   │   └── errorHandler.js       # Centralized JSON error responses
│   ├── controllers/
│   │   ├── authController.js
│   │   ├── userController.js
│   │   ├── postController.js
│   │   └── commentController.js
│   ├── routes/
│   │   ├── auth.js
│   │   ├── users.js
│   │   ├── posts.js
│   │   └── comments.js
│   └── seed/
│       └── seed.js               # Demo users, posts, comments, likes, follows
├── uploads/                      # Auto-created local uploaded avatars & post images
│   ├── avatars/
│   └── posts/
└── public/                       # Frontend (HTML, CSS, Vanilla JS)
    ├── index.html                # Main 3-column App Shell (Explore & Following feeds)
    ├── auth.html                 # Split-screen Login / Register experience
    ├── profile.html              # User profile, posts, Edit Modal, Followers/Following Modal
    ├── post.html                 # Single post detail & comment thread
    ├── css/
    │   ├── tokens.css            # Color palette (Light/Dark), typography, spacing
    │   ├── layout.css            # 3-column grid & responsive breakpoints
    │   └── components.css        # Post cards, composer, modals, skeletons, toasts
    └── js/
        ├── api.js                # Centralized fetch wrapper + error handling
        ├── auth.js               # Auth state & login/register forms
        ├── theme.js              # Light/Dark mode persistence
        ├── ui.js                 # XSS-safe DOM helpers, avatars, relative time, modals, toasts
        ├── feed.js               # Composer, feed tabs, optimistic likes & follows
        ├── post.js               # Single post view & comment CRUD
        └── profile.js            # Profile view, edit modal, follower lists
```

---

## 10. Acceptance Criteria (Definition of Done)

- [ ] **Authentication:** Register, log in, persistent session across refresh, log out; hashed passwords; `401`/`403` enforced on protected actions.
- [ ] **User Profiles:** Public profile view with `Posts` and `Likes` tabs, follower/following counts, custom `404` state for unknown users, and edit own profile (display name, bio, avatar upload).
- [ ] **Posts:** Inline post composer with character counter and image upload/preview; edit own posts (text + replace/remove image) & delete own posts; `Explore` (guest-accessible) & `Following` (auth-only) feed tabs with pagination; custom `404` state for invalid posts.
- [ ] **Comments:** Add, edit, and delete own comments; accurate comment count on posts.
- [ ] **Likes & Follows:** Single-click toggle with optimistic UI; unique DB indexes prevent duplicate likes/follows; self-follow rejected.
- [ ] **Discovery:** Unified search across both users and posts, plus "Who to Follow" suggestions.
- [ ] **Unique & Professional UI:** Custom Editorial Minimalist styling, Light/Dark mode toggle, responsive mobile bottom navigation, loading skeletons, toast notifications, and custom modals.
- [ ] **Security:** XSS-safe rendering of all user content; validated image uploads (MIME type, extension & 5 MB size cap).
- [ ] **Demo Ready:** Seed script creates realistic initial content; `README.md` documents local setup clearly.

---

## 11. Build Roadmap

| Phase | Deliverables |
|-------|--------------|
| **Phase 1: Foundation & Auth** | Project setup, MongoDB connection, 5 Mongoose models + compound indexes, seed script, Auth API + `auth.html` |
| **Phase 2: Design System & Feed** | `tokens.css` (Light/Dark), 3-column shell + mobile bottom nav, Multer upload middleware, Posts CRUD (incl. image edit/remove) + paginated `Explore` / `Following` feeds |
| **Phase 3: Social Graph, Profiles & Search** | Likes toggle, Comments CRUD, Follow toggle, `profile.html` (`Posts` & `Likes` tabs + modals), `post.html`, unified user/post search, "Who to Follow", custom `404` states |
| **Phase 4: Polish & Submission** | Security/XSS, upload validation & mobile QA, `README.md`, GitHub push (`CodeAlpha_SocialMediaPlatform`), LinkedIn demo video |
