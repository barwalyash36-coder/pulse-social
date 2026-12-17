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
const { AVATARS_DIR } = require('../middleware/upload');

let server;
let baseUrl;

const userAId = new mongoose.Types.ObjectId();
const userBId = new mongoose.Types.ObjectId();
const postId = new mongoose.Types.ObjectId();

const usersStore = [];
const postsStore = [];
const likesStore = [];
const commentsStore = [];
const followsStore = [];

const origUserFindById = User.findById;
const origUserFindOne = User.findOne;
const origUserFind = User.find;
const origUserCountDocuments = User.countDocuments;
const origPostFindById = Post.findById;
const origPostFind = Post.find;
const origPostCountDocuments = Post.countDocuments;
const origLikeFind = Like.find;
const origLikeAggregate = Like.aggregate;
const origLikeFindOneAndDelete = Like.findOneAndDelete;
const origLikeCreate = Like.create;
const origLikeCountDocuments = Like.countDocuments;
const origCommentFind = Comment.find;
const origCommentAggregate = Comment.aggregate;
const origCommentCountDocuments = Comment.countDocuments;
const origCommentCreate = Comment.create;
const origCommentFindById = Comment.findById;
const origFollowFindOne = Follow.findOne;
const origFollowFindOneAndDelete = Follow.findOneAndDelete;
const origFollowCreate = Follow.create;
const origFollowCountDocuments = Follow.countDocuments;
const origFollowFind = Follow.find;

function makeTokenCookie(userId) {
  const token = jwt.sign({ sub: userId.toString() }, process.env.JWT_SECRET, { expiresIn: '1d' });
  return `token=${token}`;
}

describe('Phase 3 Milestone 1: Likes Toggle & Comments CRUD API', () => {
  before(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'test_jwt_secret_for_milestone_1_verification';

    usersStore.push(
      new User({
        _id: userAId,
        username: 'user_a',
        display_name: 'User A',
        email: 'usera@pulse.test',
        password_hash: 'hashed',
      }),
      new User({
        _id: userBId,
        username: 'user_b',
        display_name: 'User B',
        email: 'userb@pulse.test',
        password_hash: 'hashed',
      })
    );

    postsStore.push({
      _id: postId,
      user_id: userAId,
      content: 'Milestone 1 test post',
      createdAt: new Date(),
    });

    User.findById = (id) => {
      const found = usersStore.find((u) => u._id.toString() === String(id)) || null;
      if (found) {
        found.save = async () => found;
      }
      return {
        select() {
          return this;
        },
        lean() {
          return Promise.resolve(found ? found.toObject() : null);
        },
        then(resolve, reject) {
          return Promise.resolve(found).then(resolve, reject);
        },
      };
    };

    User.findOne = (query) => {
      const found = usersStore.find((u) => u.username === query.username) || null;
      return {
        select() {
          return this;
        },
        lean() {
          return Promise.resolve(found ? found.toObject() : null);
        },
      };
    };

    User.find = (filter = {}) => {
      let result = [...usersStore];
      if (filter._id && filter._id.$nin) {
        const excluded = new Set(filter._id.$nin.map(String));
        result = result.filter((u) => !excluded.has(u._id.toString()));
      }
      if (filter.$or) {
        result = result.filter((u) =>
          filter.$or.some(
            (cond) =>
              (cond.username && cond.username.test(u.username)) ||
              (cond.display_name && cond.display_name.test(u.display_name))
          )
        );
      }
      const chain = {
        sort() {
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
        select() {
          return chain;
        },
        lean() {
          return Promise.resolve(result.map((u) => u.toObject()));
        },
      };
      return chain;
    };

    User.countDocuments = async (filter = {}) => {
      const list = await User.find(filter).lean();
      return list.length;
    };

    Post.find = (filter = {}) => {
      let result = [...postsStore];
      if (filter.user_id) {
        result = result.filter((p) => p.user_id.toString() === filter.user_id.toString());
      }
      if (filter._id && filter._id.$in) {
        const allowed = new Set(filter._id.$in.map(String));
        result = result.filter((p) => allowed.has(p._id.toString()));
      }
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
      };
      return chain;
    };

    Post.countDocuments = async (filter) =>
      postsStore.filter((p) => p.user_id.toString() === filter.user_id.toString()).length;

    Like.find = (filter = {}) => {
      let result = likesStore.filter((l) => {
        if (filter.user_id && filter.post_id && filter.post_id.$in) {
          const allowed = new Set(filter.post_id.$in.map(String));
          return (
            l.user_id.toString() === filter.user_id.toString() &&
            allowed.has(l.post_id.toString())
          );
        }
        if (filter.user_id) {
          return l.user_id.toString() === filter.user_id.toString();
        }
        return true;
      });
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
        select() {
          return chain;
        },
        lean() {
          return Promise.resolve(result);
        },
      };
      return chain;
    };

    Like.aggregate = async () => [];
    Comment.aggregate = async () => [];

    Follow.findOne = (filter) => ({
      select() {
        return this;
      },
      lean() {
        const found = followsStore.find(
          (f) =>
            f.follower_id.toString() === filter.follower_id.toString() &&
            f.following_id.toString() === filter.following_id.toString()
        );
        return Promise.resolve(found || null);
      },
    });

    Follow.findOneAndDelete = async (filter) => {
      const idx = followsStore.findIndex(
        (f) =>
          f.follower_id.toString() === filter.follower_id.toString() &&
          f.following_id.toString() === filter.following_id.toString()
      );
      if (idx === -1) return null;
      const [removed] = followsStore.splice(idx, 1);
      return removed;
    };

    Follow.create = async (data) => {
      const doc = {
        _id: new mongoose.Types.ObjectId(),
        follower_id: data.follower_id,
        following_id: data.following_id,
        createdAt: new Date(),
      };
      followsStore.push(doc);
      return doc;
    };

    Follow.countDocuments = async (filter) => {
      if (filter.following_id) {
        return followsStore.filter(
          (f) => f.following_id.toString() === filter.following_id.toString()
        ).length;
      }
      if (filter.follower_id) {
        return followsStore.filter(
          (f) => f.follower_id.toString() === filter.follower_id.toString()
        ).length;
      }
      return followsStore.length;
    };

    Follow.find = (filter) => {
      let result = followsStore.filter((f) => {
        if (filter.following_id && filter.following_id.$in) {
          const allowed = new Set(filter.following_id.$in.map(String));
          return (
            f.follower_id.toString() === filter.follower_id.toString() &&
            allowed.has(f.following_id.toString())
          );
        }
        if (filter.following_id) {
          return f.following_id.toString() === filter.following_id.toString();
        }
        if (filter.follower_id) {
          return f.follower_id.toString() === filter.follower_id.toString();
        }
        return true;
      });
      const chain = {
        sort() {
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
        select() {
          return chain;
        },
        populate(field) {
          result = result.map((r) => {
            const target = usersStore.find((u) => u._id.equals(r[field]));
            return {
              ...r,
              [field]: target ? target.toObject() : null,
            };
          });
          return chain;
        },
        lean() {
          return Promise.resolve(result);
        },
      };
      return chain;
    };

    Post.findById = (id) => {
      const found = postsStore.find((p) => p._id.toString() === String(id)) || null;
      let populated = false;
      return {
        select() {
          return this;
        },
        populate() {
          populated = true;
          return this;
        },
        lean() {
          if (!found) return Promise.resolve(null);
          if (populated) {
            const author = usersStore.find((u) => u._id.equals(found.user_id));
            return Promise.resolve({
              ...found,
              user_id: author
                ? {
                    _id: author._id,
                    username: author.username,
                    display_name: author.display_name,
                    profile_pic: author.profile_pic,
                  }
                : null,
            });
          }
          return Promise.resolve(found);
        },
      };
    };

    Like.findOneAndDelete = async (filter) => {
      const idx = likesStore.findIndex(
        (l) =>
          l.user_id.toString() === filter.user_id.toString() &&
          l.post_id.toString() === filter.post_id.toString()
      );
      if (idx === -1) return null;
      const [removed] = likesStore.splice(idx, 1);
      return removed;
    };

    Like.create = async (data) => {
      const doc = {
        _id: new mongoose.Types.ObjectId(),
        user_id: data.user_id,
        post_id: data.post_id,
        createdAt: new Date(),
      };
      likesStore.push(doc);
      return doc;
    };

    Like.countDocuments = async (filter) =>
      likesStore.filter((l) => {
        if (filter.post_id) return l.post_id.toString() === filter.post_id.toString();
        if (filter.user_id) return l.user_id.toString() === filter.user_id.toString();
        return true;
      }).length;

    Comment.find = (filter) => {
      let result = commentsStore.filter(
        (c) => c.post_id.toString() === filter.post_id.toString()
      );
      const chain = {
        sort() {
          result.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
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
          result = result.map((c) => {
            const author = usersStore.find((u) => u._id.equals(c.user_id));
            return {
              ...c,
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
      };
      return chain;
    };

    Comment.countDocuments = async (filter) =>
      commentsStore.filter((c) => c.post_id.toString() === filter.post_id.toString()).length;

    Comment.create = async (data) => {
      const now = new Date();
      const doc = {
        _id: new mongoose.Types.ObjectId(),
        post_id: data.post_id,
        user_id: data.user_id,
        text: data.text,
        is_edited: false,
        createdAt: now,
        updatedAt: now,
      };
      commentsStore.push(doc);
      return doc;
    };

    Comment.findById = (id) => {
      const found = commentsStore.find((c) => c._id.toString() === String(id));
      let populated = false;
      const build = () => {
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
            found.text = this.text;
            found.is_edited = this.is_edited;
            found.updatedAt = new Date();
            return this;
          },
          async deleteOne() {
            const idx = commentsStore.findIndex((c) => c._id.equals(found._id));
            if (idx !== -1) commentsStore.splice(idx, 1);
          },
        };
      };
      return {
        populate() {
          populated = true;
          return this;
        },
        lean() {
          return Promise.resolve(build());
        },
        then(resolve, reject) {
          return Promise.resolve(build()).then(resolve, reject);
        },
      };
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
    User.findById = origUserFindById;
    User.findOne = origUserFindOne;
    User.find = origUserFind;
    User.countDocuments = origUserCountDocuments;
    Post.findById = origPostFindById;
    Post.find = origPostFind;
    Post.countDocuments = origPostCountDocuments;
    Like.find = origLikeFind;
    Like.aggregate = origLikeAggregate;
    Like.findOneAndDelete = origLikeFindOneAndDelete;
    Like.create = origLikeCreate;
    Like.countDocuments = origLikeCountDocuments;
    Comment.find = origCommentFind;
    Comment.aggregate = origCommentAggregate;
    Comment.countDocuments = origCommentCountDocuments;
    Comment.create = origCommentCreate;
    Comment.findById = origCommentFindById;
    Follow.findOne = origFollowFindOne;
    Follow.findOneAndDelete = origFollowFindOneAndDelete;
    Follow.create = origFollowCreate;
    Follow.countDocuments = origFollowCountDocuments;
    Follow.find = origFollowFind;

    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('POST /api/posts/:id/like toggles like/unlike, returns 401 for guests and 404 for missing post', async () => {
    const cookieA = makeTokenCookie(userAId);
    const missingId = new mongoose.Types.ObjectId();

    const unauthRes = await fetch(`${baseUrl}/api/posts/${postId}/like`, { method: 'POST' });
    assert.equal(unauthRes.status, 401);

    const missingRes = await fetch(`${baseUrl}/api/posts/${missingId}/like`, {
      method: 'POST',
      headers: { Cookie: cookieA },
    });
    assert.equal(missingRes.status, 404);

    const likeRes = await fetch(`${baseUrl}/api/posts/${postId}/like`, {
      method: 'POST',
      headers: { Cookie: cookieA },
    });
    assert.equal(likeRes.status, 200);
    const likeBody = await likeRes.json();
    assert.equal(likeBody.liked, true);
    assert.equal(likeBody.like_count, 1);

    const unlikeRes = await fetch(`${baseUrl}/api/posts/${postId}/like`, {
      method: 'POST',
      headers: { Cookie: cookieA },
    });
    assert.equal(unlikeRes.status, 200);
    const unlikeBody = await unlikeRes.json();
    assert.equal(unlikeBody.liked, false);
    assert.equal(unlikeBody.like_count, 0);
  });

  it('Comments CRUD: create, list with pagination, update (403 non-owner), delete (403 non-owner)', async () => {
    const cookieA = makeTokenCookie(userAId);
    const cookieB = makeTokenCookie(userBId);

    // Unauthenticated create -> 401
    const unauthCreate = await fetch(`${baseUrl}/api/posts/${postId}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Hello' }),
    });
    assert.equal(unauthCreate.status, 401);

    // Empty comment -> 400
    const emptyCreate = await fetch(`${baseUrl}/api/posts/${postId}/comments`, {
      method: 'POST',
      headers: { Cookie: cookieA, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '   ' }),
    });
    assert.equal(emptyCreate.status, 400);

    // Valid create -> 201
    const createRes = await fetch(`${baseUrl}/api/posts/${postId}/comments`, {
      method: 'POST',
      headers: { Cookie: cookieA, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'First insightful comment!' }),
    });
    assert.equal(createRes.status, 201);
    const createBody = await createRes.json();
    assert.equal(createBody.comment.text, 'First insightful comment!');
    assert.equal(createBody.comment.author.username, 'user_a');
    assert.equal(createBody.comment_count, 1);

    const commentId = createBody.comment.id;

    // List comments -> 200
    const listRes = await fetch(`${baseUrl}/api/posts/${postId}/comments?limit=10&offset=0`);
    assert.equal(listRes.status, 200);
    const listBody = await listRes.json();
    assert.equal(listBody.comments.length, 1);
    assert.equal(listBody.pagination.total, 1);

    // Non-owner edit -> 403
    const forbidEdit = await fetch(`${baseUrl}/api/comments/${commentId}`, {
      method: 'PUT',
      headers: { Cookie: cookieB, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Hijack' }),
    });
    assert.equal(forbidEdit.status, 403);

    // Owner edit -> 200
    const editRes = await fetch(`${baseUrl}/api/comments/${commentId}`, {
      method: 'PUT',
      headers: { Cookie: cookieA, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Edited comment text' }),
    });
    assert.equal(editRes.status, 200);
    const editBody = await editRes.json();
    assert.equal(editBody.comment.text, 'Edited comment text');
    assert.equal(editBody.comment.is_edited, true);

    // Non-owner delete -> 403
    const forbidDel = await fetch(`${baseUrl}/api/comments/${commentId}`, {
      method: 'DELETE',
      headers: { Cookie: cookieB },
    });
    assert.equal(forbidDel.status, 403);

    // Owner delete -> 200
    const delRes = await fetch(`${baseUrl}/api/comments/${commentId}`, {
      method: 'DELETE',
      headers: { Cookie: cookieA },
    });
    assert.equal(delRes.status, 200);
    const delBody = await delRes.json();
    assert.equal(delBody.comment_count, 0);
  });

  it('Milestone 2: Follow/Unfollow toggle, self-follow prevention (400), followers/following lists, and Profile API', async () => {
    const cookieA = makeTokenCookie(userAId);

    // Profile assets served
    for (const asset of ['/profile.html', '/js/profile.js']) {
      const res = await fetch(`${baseUrl}${asset}`);
      assert.equal(res.status, 200);
    }

    // Unknown user profile -> 404
    const missingProfile = await fetch(`${baseUrl}/api/users/nobody_here`);
    assert.equal(missingProfile.status, 404);

    // Self-follow -> 400
    const selfFollow = await fetch(`${baseUrl}/api/users/${userAId}/follow`, {
      method: 'POST',
      headers: { Cookie: cookieA },
    });
    assert.equal(selfFollow.status, 400);

    // Unauthenticated follow -> 401
    const unauthFollow = await fetch(`${baseUrl}/api/users/${userBId}/follow`, {
      method: 'POST',
    });
    assert.equal(unauthFollow.status, 401);

    // Follow user B -> 200 { following: true, followers_count: 1 }
    const followOn = await fetch(`${baseUrl}/api/users/${userBId}/follow`, {
      method: 'POST',
      headers: { Cookie: cookieA },
    });
    assert.equal(followOn.status, 200);
    const followOnBody = await followOn.json();
    assert.equal(followOnBody.following, true);
    assert.equal(followOnBody.followers_count, 1);

    // Profile B reflects followers_count: 1 and is_following: true
    const profileBRes = await fetch(`${baseUrl}/api/users/user_b`, {
      headers: { Cookie: cookieA },
    });
    assert.equal(profileBRes.status, 200);
    const profileBBody = await profileBRes.json();
    assert.equal(profileBBody.user.followers_count, 1);
    assert.equal(profileBBody.user.is_following, true);
    assert.equal(profileBBody.user.is_own_profile, false);

    // Followers & following lists
    const followersRes = await fetch(`${baseUrl}/api/users/${userBId}/followers`, {
      headers: { Cookie: cookieA },
    });
    assert.equal(followersRes.status, 200);
    const followersBody = await followersRes.json();
    assert.equal(followersBody.users.length, 1);
    assert.equal(followersBody.users[0].username, 'user_a');

    const followingRes = await fetch(`${baseUrl}/api/users/${userAId}/following`, {
      headers: { Cookie: cookieA },
    });
    assert.equal(followingRes.status, 200);
    const followingBody = await followingRes.json();
    assert.equal(followingBody.users.length, 1);
    assert.equal(followingBody.users[0].username, 'user_b');

    // Unfollow user B -> 200 { following: false, followers_count: 0 }
    const followOff = await fetch(`${baseUrl}/api/users/${userBId}/follow`, {
      method: 'POST',
      headers: { Cookie: cookieA },
    });
    assert.equal(followOff.status, 200);
    const followOffBody = await followOff.json();
    assert.equal(followOffBody.following, false);
    assert.equal(followOffBody.followers_count, 0);
  });

  it('Milestone 3: Profile Posts/Likes tabs pagination and Edit Profile (avatar upload & removal)', async () => {
    const cookieA = makeTokenCookie(userAId);
    const cookieB = makeTokenCookie(userBId);

    // Like postId as user B so user_b Likes tab has 1 post
    await fetch(`${baseUrl}/api/posts/${postId}/like`, {
      method: 'POST',
      headers: { Cookie: cookieB },
    });

    // User A posts tab -> 1 post
    const postsRes = await fetch(`${baseUrl}/api/users/user_a/posts?limit=10&offset=0`);
    assert.equal(postsRes.status, 200);
    const postsBody = await postsRes.json();
    assert.equal(postsBody.posts.length, 1);
    assert.equal(postsBody.pagination.total, 1);

    // User B likes tab -> 1 liked post
    const likesRes = await fetch(`${baseUrl}/api/users/user_b/likes?limit=10&offset=0`, {
      headers: { Cookie: cookieB },
    });
    assert.equal(likesRes.status, 200);
    const likesBody = await likesRes.json();
    assert.equal(likesBody.posts.length, 1);
    assert.equal(likesBody.posts[0].id.toString(), postId.toString());

    // Unknown user posts/likes -> 404
    const missingPosts = await fetch(`${baseUrl}/api/users/unknown_person/posts`);
    assert.equal(missingPosts.status, 404);

    // Unauthenticated PUT /api/users/me -> 401
    const unauthEdit = await fetch(`${baseUrl}/api/users/me`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ display_name: 'Hacker' }),
    });
    assert.equal(unauthEdit.status, 401);

    // Invalid avatar file type -> 400
    const badAvatarForm = new FormData();
    badAvatarForm.append('display_name', 'User A Updated');
    badAvatarForm.append('profile_pic', new Blob(['bad'], { type: 'text/plain' }), 'bad.txt');
    const badAvatarRes = await fetch(`${baseUrl}/api/users/me`, {
      method: 'PUT',
      headers: { Cookie: cookieA },
      body: badAvatarForm,
    });
    assert.equal(badAvatarRes.status, 400);

    // Valid avatar upload + bio update -> 200
    const goodForm = new FormData();
    goodForm.append('display_name', 'User A Editorial');
    goodForm.append('bio', 'Building Pulse Social.');
    goodForm.append(
      'profile_pic',
      new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' }),
      'avatar.png'
    );
    const okEditRes = await fetch(`${baseUrl}/api/users/me`, {
      method: 'PUT',
      headers: { Cookie: cookieA },
      body: goodForm,
    });
    assert.equal(okEditRes.status, 200);
    const okEditBody = await okEditRes.json();
    assert.equal(okEditBody.user.display_name, 'User A Editorial');
    assert.equal(okEditBody.user.bio, 'Building Pulse Social.');
    assert.match(okEditBody.user.profile_pic, /^\/uploads\/avatars\/.+\.png$/);

    const avatarDiskPath = path.join(AVATARS_DIR, path.basename(okEditBody.user.profile_pic));
    assert.ok(fs.existsSync(avatarDiskPath), 'Uploaded avatar must exist on disk');

    // Remove avatar -> 200, profile_pic: null
    const removeForm = new FormData();
    removeForm.append('display_name', 'User A Editorial');
    removeForm.append('bio', 'Building Pulse Social.');
    removeForm.append('remove_avatar', 'true');
    const removeRes = await fetch(`${baseUrl}/api/users/me`, {
      method: 'PUT',
      headers: { Cookie: cookieA },
      body: removeForm,
    });
    assert.equal(removeRes.status, 200);
    const removeBody = await removeRes.json();
    assert.equal(removeBody.user.profile_pic, null);
  });

  it('Milestone 4: User search (escaped regex), empty search, and Who to Follow suggestions', async () => {
    const cookieA = makeTokenCookie(userAId);

    // Search by username
    const byUser = await fetch(`${baseUrl}/api/users/search?q=user_b`, {
      headers: { Cookie: cookieA },
    });
    assert.equal(byUser.status, 200);
    const byUserBody = await byUser.json();
    assert.equal(byUserBody.users.length, 1);
    assert.equal(byUserBody.users[0].username, 'user_b');

    // Search by display name
    const byName = await fetch(`${baseUrl}/api/users/search?q=${encodeURIComponent('Editorial')}`);
    assert.equal(byName.status, 200);
    const byNameBody = await byName.json();
    assert.equal(byNameBody.users.length, 1);
    assert.equal(byNameBody.users[0].username, 'user_a');

    // Empty search -> []
    const emptySearch = await fetch(`${baseUrl}/api/users/search?q=   `);
    assert.equal(emptySearch.status, 200);
    const emptyBody = await emptySearch.json();
    assert.equal(emptyBody.users.length, 0);

    // Regex injection attempt -> safely escaped, matches 0
    const regexSearch = await fetch(`${baseUrl}/api/users/search?q=${encodeURIComponent('.*+?')}`);
    assert.equal(regexSearch.status, 200);
    const regexBody = await regexSearch.json();
    assert.equal(regexBody.users.length, 0);

    // Suggestions as user A before following user B -> includes user B, excludes user A
    const sugBefore = await fetch(`${baseUrl}/api/users/suggestions`, {
      headers: { Cookie: cookieA },
    });
    assert.equal(sugBefore.status, 200);
    const sugBeforeBody = await sugBefore.json();
    assert.equal(sugBeforeBody.users.length, 1);
    assert.equal(sugBeforeBody.users[0].username, 'user_b');

    // Follow user B -> suggestions exclude user B
    await fetch(`${baseUrl}/api/users/${userBId}/follow`, {
      method: 'POST',
      headers: { Cookie: cookieA },
    });
    const sugAfter = await fetch(`${baseUrl}/api/users/suggestions`, {
      headers: { Cookie: cookieA },
    });
    assert.equal(sugAfter.status, 200);
    const sugAfterBody = await sugAfter.json();
    assert.equal(sugAfterBody.users.length, 0);
  });

  it('Milestone 5: Individual post assets, single post API, and custom HTML/JSON 404 routing', async () => {
    for (const asset of ['/post.html', '/js/post.js', '/404.html']) {
      const res = await fetch(`${baseUrl}${asset}`);
      assert.equal(res.status, 200, `Expected 200 for ${asset}`);
    }

    // Individual post API
    const postRes = await fetch(`${baseUrl}/api/posts/${postId}`);
    assert.equal(postRes.status, 200);
    const postBody = await postRes.json();
    assert.equal(postBody.post.content, 'Milestone 1 test post');
    assert.equal(postBody.post.author.username, 'user_a');

    // Missing post -> 404 JSON
    const missingPostId = new mongoose.Types.ObjectId();
    const missingPostRes = await fetch(`${baseUrl}/api/posts/${missingPostId}`);
    assert.equal(missingPostRes.status, 404);

    // Unknown frontend route -> 404 HTML
    const html404Res = await fetch(`${baseUrl}/this-page-does-not-exist`);
    assert.equal(html404Res.status, 404);
    assert.match(html404Res.headers.get('content-type') || '', /text\/html/);
    const htmlText = await html404Res.text();
    assert.match(htmlText, /ERROR 404/i);

    // Unknown API route -> 404 JSON
    const api404Res = await fetch(`${baseUrl}/api/non-existent-endpoint`);
    assert.equal(api404Res.status, 404);
    assert.match(api404Res.headers.get('content-type') || '', /application\/json/);
  });
});
