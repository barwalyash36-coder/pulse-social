const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');

const app = require('../app');
const User = require('../models/User');
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const Like = require('../models/Like');
const Follow = require('../models/Follow');
const { POSTS_DIR } = require('../middleware/upload');

let server;
let baseUrl;
const createdFiles = [];

const userAId = new mongoose.Types.ObjectId();
const userBId = new mongoose.Types.ObjectId();
const usersStore = [];
const postsStore = [];

// Originals to restore
const origUserFindById = User.findById;
const origPostFind = Post.find;
const origPostCount = Post.countDocuments;
const origPostCreate = Post.create;
const origPostFindById = Post.findById;
const origLikeAgg = Like.aggregate;
const origLikeFind = Like.find;
const origLikeDeleteMany = Like.deleteMany;
const origCommentAgg = Comment.aggregate;
const origCommentDeleteMany = Comment.deleteMany;
const origFollowFind = Follow.find;

function makeTokenCookie(userId) {
  const token = jwt.sign({ sub: userId.toString() }, process.env.JWT_SECRET, { expiresIn: '1d' });
  return `token=${token}`;
}

function makeChainableList(items) {
  let result = [...items];
  const chain = {
    sort() {
      result.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      return chain;
    },
    skip(n) {
      result = result.slice(n);
      return chain;
    },
    limit(n) {
      result = result.slice(0, n);
      return chain;
    },
    populate() {
      result = result.map((p) => {
        const author = usersStore.find((u) => u._id.equals(p.user_id));
        return {
          ...p,
          user_id: author
            ? {
                _id: author._id,
                username: author.username,
                display_name: author.display_name,
                profile_pic: author.profile_pic,
              }
            : null,
        };
      });
      return chain;
    },
    lean() {
      return Promise.resolve(result);
    },
    then(resolve, reject) {
      return Promise.resolve(result).then(resolve, reject);
    },
  };
  return chain;
}

describe('Phase 2: Design System Assets, Multer Uploads & Posts Feed API', () => {
  before(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'test_jwt_secret_for_phase_2_verification_only';

    usersStore.push(
      new User({
        _id: userAId,
        username: 'author_a',
        display_name: 'Author A',
        email: 'a@pulse.test',
        password_hash: 'hashed',
      }),
      new User({
        _id: userBId,
        username: 'author_b',
        display_name: 'Author B',
        email: 'b@pulse.test',
        password_hash: 'hashed',
      })
    );

    User.findById = async (id) => usersStore.find((u) => u._id.toString() === String(id)) || null;

    Post.find = (filter = {}) => {
      let filtered = [...postsStore];
      if (filter.user_id && filter.user_id.$in) {
        const allowed = new Set(filter.user_id.$in.map(String));
        filtered = filtered.filter((p) => allowed.has(p.user_id.toString()));
      }
      if (filter.content && filter.content.$regex) {
        const rx = new RegExp(filter.content.$regex, filter.content.$options || '');
        filtered = filtered.filter((p) => rx.test(p.content));
      }
      return makeChainableList(filtered);
    };

    Post.countDocuments = async (filter = {}) => {
      const list = await Post.find(filter).lean();
      return list.length;
    };

    Post.create = async (data) => {
      const now = new Date();
      const doc = {
        _id: new mongoose.Types.ObjectId(),
        user_id: data.user_id,
        content: data.content,
        image_url: data.image_url || null,
        is_edited: false,
        createdAt: now,
        updatedAt: now,
      };
      postsStore.push(doc);
      return doc;
    };

    Post.findById = (id) => {
      const found = postsStore.find((p) => p._id.toString() === String(id));
      let populated = false;
      const buildDoc = () => {
        if (!found) return null;
        if (populated) {
          const author = usersStore.find((u) => u._id.equals(found.user_id));
          return {
            ...found,
            user_id: author
              ? {
                  _id: author._id,
                  username: author.username,
                  display_name: author.display_name,
                  profile_pic: author.profile_pic,
                }
              : null,
          };
        }
        return {
          ...found,
          async save() {
            found.content = this.content;
            found.image_url = this.image_url;
            found.is_edited = this.is_edited;
            found.updatedAt = new Date();
            return this;
          },
          async deleteOne() {
            const idx = postsStore.findIndex((p) => p._id.equals(found._id));
            if (idx !== -1) postsStore.splice(idx, 1);
          },
        };
      };

      return {
        populate() {
          populated = true;
          return this;
        },
        lean() {
          return Promise.resolve(buildDoc());
        },
        then(resolve, reject) {
          return Promise.resolve(buildDoc()).then(resolve, reject);
        },
      };
    };

    Like.aggregate = async () => [];
    Like.find = () => ({ select: () => ({ lean: async () => [] }) });
    Like.deleteMany = async () => ({ deletedCount: 0 });
    Comment.aggregate = async () => [];
    Comment.deleteMany = async () => ({ deletedCount: 0 });
    Follow.find = () => ({
      select: () => ({
        lean: async () => [{ following_id: userBId }],
      }),
    });

    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    User.findById = origUserFindById;
    Post.find = origPostFind;
    Post.countDocuments = origPostCount;
    Post.create = origPostCreate;
    Post.findById = origPostFindById;
    Like.aggregate = origLikeAgg;
    Like.find = origLikeFind;
    Like.deleteMany = origLikeDeleteMany;
    Comment.aggregate = origCommentAgg;
    Comment.deleteMany = origCommentDeleteMany;
    Follow.find = origFollowFind;

    createdFiles.forEach((p) => {
      if (fs.existsSync(p)) fs.unlinkSync(p);
    });

    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('Serves Phase 2 frontend pages and CSS/JS design system assets', async () => {
    for (const asset of [
      '/index.html',
      '/auth.html',
      '/css/tokens.css',
      '/css/layout.css',
      '/css/components.css',
      '/js/theme.js',
      '/js/api.js',
      '/js/ui.js',
      '/js/auth.js',
      '/js/feed.js',
    ]) {
      const res = await fetch(`${baseUrl}${asset}`);
      assert.equal(res.status, 200, `Expected 200 for ${asset}`);
    }
  });

  it('Guests can browse Explore feed but get 401 on Following tab and post mutations', async () => {
    const exploreRes = await fetch(`${baseUrl}/api/posts?tab=explore`);
    assert.equal(exploreRes.status, 200);
    const body = await exploreRes.json();
    assert.ok(Array.isArray(body.posts));
    assert.equal(body.pagination.limit, 10);

    const followingRes = await fetch(`${baseUrl}/api/posts?tab=following`);
    assert.equal(followingRes.status, 401);

    const createRes = await fetch(`${baseUrl}/api/posts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Guest attempt' }),
    });
    assert.equal(createRes.status, 401);
  });

  it('Authenticated user can create text + valid PNG image post and invalid file types are rejected', async () => {
    const cookieA = makeTokenCookie(userAId);

    // Reject invalid file type (.txt)
    const badForm = new FormData();
    badForm.append('content', 'Bad upload test');
    badForm.append('image', new Blob(['hello'], { type: 'text/plain' }), 'notes.txt');

    const badRes = await fetch(`${baseUrl}/api/posts`, {
      method: 'POST',
      headers: { Cookie: cookieA },
      body: badForm,
    });
    assert.equal(badRes.status, 400);

    // Valid PNG upload
    const validForm = new FormData();
    validForm.append('content', 'Hello Pulse with photo!');
    validForm.append('image', new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' }), 'photo.png');

    const okRes = await fetch(`${baseUrl}/api/posts`, {
      method: 'POST',
      headers: { Cookie: cookieA },
      body: validForm,
    });
    assert.equal(okRes.status, 201);
    const okBody = await okRes.json();
    assert.equal(okBody.post.content, 'Hello Pulse with photo!');
    assert.match(okBody.post.image_url, /^\/uploads\/posts\/.+\.png$/);

    const diskPath = path.join(POSTS_DIR, path.basename(okBody.post.image_url));
    createdFiles.push(diskPath);
    assert.ok(fs.existsSync(diskPath), 'Uploaded post image should exist on disk');
  });

  it('Enforces ownership (403), supports editing text + removing image, pagination, search, and delete (404 after)', async () => {
    const cookieA = makeTokenCookie(userAId);
    const cookieB = makeTokenCookie(userBId);
    const targetPost = postsStore[0];

    // Non-owner edit -> 403
    const forbidEdit = await fetch(`${baseUrl}/api/posts/${targetPost._id}`, {
      method: 'PUT',
      headers: { Cookie: cookieB, 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Hijacked' }),
    });
    assert.equal(forbidEdit.status, 403);

    // Owner edit text + remove image -> 200
    const editForm = new FormData();
    editForm.append('content', 'Updated post content');
    editForm.append('remove_image', 'true');

    const editRes = await fetch(`${baseUrl}/api/posts/${targetPost._id}`, {
      method: 'PUT',
      headers: { Cookie: cookieA },
      body: editForm,
    });
    assert.equal(editRes.status, 200);
    const editBody = await editRes.json();
    assert.equal(editBody.post.content, 'Updated post content');
    assert.equal(editBody.post.image_url, null);
    assert.equal(editBody.post.is_edited, true);

    // Search & Following feed
    const searchRes = await fetch(`${baseUrl}/api/posts?q=Updated`);
    assert.equal(searchRes.status, 200);
    const searchBody = await searchRes.json();
    assert.equal(searchBody.posts.length, 1);

    const followingRes = await fetch(`${baseUrl}/api/posts?tab=following&limit=1&offset=0`, {
      headers: { Cookie: cookieA },
    });
    assert.equal(followingRes.status, 200);

    // Non-owner delete -> 403
    const forbidDel = await fetch(`${baseUrl}/api/posts/${targetPost._id}`, {
      method: 'DELETE',
      headers: { Cookie: cookieB },
    });
    assert.equal(forbidDel.status, 403);

    // Owner delete -> 200, then GET -> 404
    const delRes = await fetch(`${baseUrl}/api/posts/${targetPost._id}`, {
      method: 'DELETE',
      headers: { Cookie: cookieA },
    });
    assert.equal(delRes.status, 200);

    const notFoundRes = await fetch(`${baseUrl}/api/posts/${targetPost._id}`);
    assert.equal(notFoundRes.status, 404);
  });
});
