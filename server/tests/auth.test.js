const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const app = require('../app');
const User = require('../models/User');
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const Like = require('../models/Like');
const Follow = require('../models/Follow');

let server;
let baseUrl;
const usersStore = [];

// Store originals to restore cleanly
const origFindOne = User.findOne;
const origFindById = User.findById;
const origCreate = User.create;

function extractTokenCookie(setCookieHeader) {
  if (!setCookieHeader) return null;
  const raw = Array.isArray(setCookieHeader) ? setCookieHeader.join('; ') : setCookieHeader;
  const match = raw.match(/token=([^;]+)/);
  return match ? `token=${match[1]}` : null;
}

describe('Phase 1: Models, Indexes & Authentication API', () => {
  before(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'test_jwt_secret_for_phase_1_verification_only';
    process.env.JWT_EXPIRES_IN = '1d';

    // In-memory Mongoose-backed User store so full Express + JWT + bcrypt + Google flow runs without external DB
    User.findOne = (query) => {
      let includePassword = false;
      const exec = async () => {
        const match = usersStore.find((u) => {
          if (query.$or) {
            return query.$or.some(
              (cond) =>
                (cond.username && u.username === cond.username) ||
                (cond.email && u.email === cond.email)
            );
          }
          if (query.google_id) return u.google_id === query.google_id;
          if (query.username) return u.username === query.username;
          if (query.email) return u.email === query.email;
          return false;
        });
        if (!match) return null;
        if (includePassword) return match;
        match.save = async () => match;
        return match;
      };
      return {
        select(fields) {
          if (String(fields).includes('+password_hash')) includePassword = true;
          return this;
        },
        then(resolve, reject) {
          return exec().then(resolve, reject);
        },
      };
    };

    User.findById = async (id) => {
      const match = usersStore.find((u) => u._id.toString() === String(id));
      return match || null;
    };

    User.create = async (data) => {
      const doc = new User(data);
      await doc.validate();
      usersStore.push(doc);
      return doc;
    };

    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    User.findOne = origFindOne;
    User.findById = origFindById;
    User.create = origCreate;

    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  beforeEach(() => {
    // Keep registered users across sequential auth tests unless cleared explicitly
  });

  it('GET /api/health returns 200 ok', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ok');
  });

  it('POST /api/auth/register creates user, hashes password, sets HttpOnly cookie, and hides password_hash', async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'Test_User1',
        display_name: 'Test User',
        email: 'TestUser@Example.com',
        password: 'Password123!',
      }),
    });

    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.user.username, 'test_user1');
    assert.equal(body.user.email, 'testuser@example.com');
    assert.equal(body.user.display_name, 'Test User');
    assert.equal(body.user.password_hash, undefined);

    const stored = usersStore.find((u) => u.username === 'test_user1');
    assert.ok(stored.password_hash.startsWith('$2'));
    assert.notEqual(stored.password_hash, 'Password123!');

    const setCookie = res.headers.get('set-cookie');
    assert.ok(setCookie, 'Expected Set-Cookie header');
    assert.match(setCookie, /token=/);
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Lax/i);
  });

  it('POST /api/auth/register rejects duplicate username/email (409) and invalid input (400)', async () => {
    const dupRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'test_user1',
        display_name: 'Duplicate',
        email: 'other@example.com',
        password: 'Password123!',
      }),
    });
    assert.equal(dupRes.status, 409);

    const shortPwRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'shortpw_user',
        display_name: 'Short PW',
        email: 'short@example.com',
        password: '123',
      }),
    });
    assert.equal(shortPwRes.status, 400);
  });

  it('POST /api/auth/login supports email & username, sets cookie, and rejects invalid credentials', async () => {
    const badRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: 'test_user1',
        password: 'WrongPassword!',
      }),
    });
    assert.equal(badRes.status, 401);

    const emailLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: 'testuser@example.com',
        password: 'Password123!',
      }),
    });
    assert.equal(emailLoginRes.status, 200);
    const emailBody = await emailLoginRes.json();
    assert.equal(emailBody.user.username, 'test_user1');
    assert.equal(emailBody.user.password_hash, undefined);

    const userLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: 'test_user1',
        password: 'Password123!',
      }),
    });
    assert.equal(userLoginRes.status, 200);
    const cookie = extractTokenCookie(userLoginRes.headers.get('set-cookie'));
    assert.ok(cookie);

    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: cookie },
    });
    assert.equal(meRes.status, 200);
    const meBody = await meRes.json();
    assert.equal(meBody.user.username, 'test_user1');
    assert.equal(meBody.user.password_hash, undefined);

    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: cookie },
    });
    assert.equal(logoutRes.status, 200);
    const clearedCookie = logoutRes.headers.get('set-cookie');
    assert.match(clearedCookie, /token=;/);
  });

  it('GET /api/auth/me and POST /api/auth/logout reject unauthenticated or invalid tokens with 401', async () => {
    const unauthMe = await fetch(`${baseUrl}/api/auth/me`);
    assert.equal(unauthMe.status, 401);

    const badTokenMe = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: 'token=invalid.jwt.token' },
    });
    assert.equal(badTokenMe.status, 401);

    const unauthLogout = await fetch(`${baseUrl}/api/auth/logout`, { method: 'POST' });
    assert.equal(unauthLogout.status, 401);
  });

  it('Unknown API routes return 404 JSON', async () => {
    const res = await fetch(`${baseUrl}/api/unknown-route`);
    assert.equal(res.status, 404);
    const body = await res.json();
    assert.match(body.error, /not found/i);
  });

  it('Mongoose models enforce schema validations, unique compound indexes, and self-follow guard', async () => {
    // Verify unique compound indexes exist on Like and Follow
    const likeIndexes = Like.schema.indexes();
    const hasLikeUnique = likeIndexes.some(
      ([fields, opts]) => fields.user_id === 1 && fields.post_id === 1 && opts.unique === true
    );
    assert.ok(hasLikeUnique, 'Like schema must have unique { user_id: 1, post_id: 1 } index');

    const followIndexes = Follow.schema.indexes();
    const hasFollowUnique = followIndexes.some(
      ([fields, opts]) =>
        fields.follower_id === 1 && fields.following_id === 1 && opts.unique === true
    );
    assert.ok(
      hasFollowUnique,
      'Follow schema must have unique { follower_id: 1, following_id: 1 } index'
    );

    // Self-follow validation
    const sameId = new mongoose.Types.ObjectId();
    const selfFollow = new Follow({ follower_id: sameId, following_id: sameId });
    await assert.rejects(() => selfFollow.validate(), /cannot follow themselves/i);

    // Post & Comment length validations
    const emptyPost = new Post({ user_id: sameId, content: '' });
    await assert.rejects(() => emptyPost.validate());

    const emptyComment = new Comment({ post_id: sameId, user_id: sameId, text: '' });
    await assert.rejects(() => emptyComment.validate());
  });

  it('Removed Google auth endpoints return 404 and User model requires password_hash', async () => {
    const configRes = await fetch(`${baseUrl}/api/auth/config`);
    assert.equal(configRes.status, 404);

    const googleRes = await fetch(`${baseUrl}/api/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential: 'any' }),
    });
    assert.equal(googleRes.status, 404);

    const userWithoutPw = new User({
      username: 'no_pw_user',
      display_name: 'No PW',
      email: 'nopw@example.com',
    });
    await assert.rejects(() => userWithoutPw.validate(), /Password is required/i);
  });

  it('Sets security headers and rejects non-string NoSQL-style auth payloads with 400', async () => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(healthRes.headers.get('x-frame-options'), 'DENY');
    assert.equal(healthRes.headers.get('x-powered-by'), null);

    const nosqlRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: { $ne: null }, password: { $ne: null } }),
    });
    assert.equal(nosqlRes.status, 400);
  });
});
