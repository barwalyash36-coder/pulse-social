const fs = require('fs');
const path = require('path');
const User = require('../models/User');
const Post = require('../models/Post');
const Like = require('../models/Like');
const Follow = require('../models/Follow');
const AppError = require('../utils/AppError');
const { UPLOADS_ROOT } = require('../middleware/upload');
const { hydratePosts } = require('./postController');

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function removeUploadedFileByPath(filePath) {
  if (!filePath) return;
  fs.unlink(filePath, () => {});
}

function removeLocalAvatarUrl(uploadUrl) {
  if (!uploadUrl || !uploadUrl.startsWith('/uploads/')) return;
  const relative = uploadUrl.replace(/^\/uploads\//, '');
  const resolved = path.resolve(UPLOADS_ROOT, relative);
  if (resolved.startsWith(UPLOADS_ROOT + path.sep)) {
    fs.unlink(resolved, () => {});
  }
}

/**
 * GET /api/users/:username
 * Public profile with counts and is_following flag.
 */
async function getProfile(req, res, next) {
  try {
    const username = String(req.params.username || '').trim().toLowerCase();
    const user = await User.findOne({ username })
      .select('_id username display_name bio profile_pic createdAt')
      .lean();

    if (!user) {
      return next(new AppError('User not found', 404));
    }

    const [posts_count, followers_count, following_count, existingFollow] = await Promise.all([
      Post.countDocuments({ user_id: user._id }),
      Follow.countDocuments({ following_id: user._id }),
      Follow.countDocuments({ follower_id: user._id }),
      req.user && !req.user._id.equals(user._id)
        ? Follow.findOne({ follower_id: req.user._id, following_id: user._id })
            .select('_id')
            .lean()
        : Promise.resolve(null),
    ]);

    return res.status(200).json({
      user: {
        id: user._id,
        username: user.username,
        display_name: user.display_name,
        bio: user.bio || '',
        profile_pic: user.profile_pic || null,
        createdAt: user.createdAt,
        posts_count,
        followers_count,
        following_count,
        is_following: Boolean(existingFollow),
        is_own_profile: Boolean(req.user && req.user._id.equals(user._id)),
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/users/:id/follow
 * Toggle follow/unfollow on target user.
 */
async function toggleFollow(req, res, next) {
  try {
    const targetUser = await User.findById(req.params.id).select('_id').lean();
    if (!targetUser) {
      return next(new AppError('User not found', 404));
    }

    if (req.user._id.equals(targetUser._id)) {
      return next(new AppError('Users cannot follow themselves', 400));
    }

    const deleted = await Follow.findOneAndDelete({
      follower_id: req.user._id,
      following_id: targetUser._id,
    });

    let following = false;
    if (!deleted) {
      try {
        await Follow.create({
          follower_id: req.user._id,
          following_id: targetUser._id,
        });
      } catch (err) {
        if (err.code !== 11000) throw err;
      }
      following = true;
    }

    const followers_count = await Follow.countDocuments({ following_id: targetUser._id });

    return res.status(200).json({
      following,
      followers_count,
    });
  } catch (err) {
    return next(err);
  }
}

async function hydrateFollowList(userDocs, currentUserId) {
  if (!userDocs.length) return [];
  const targetIds = userDocs.map((u) => u._id);

  const followingRows = currentUserId
    ? await Follow.find({ follower_id: currentUserId, following_id: { $in: targetIds } })
        .select('following_id')
        .lean()
    : [];

  const followingSet = new Set(followingRows.map((r) => r.following_id.toString()));

  return userDocs.map((u) => ({
    id: u._id,
    username: u.username,
    display_name: u.display_name,
    bio: u.bio || '',
    profile_pic: u.profile_pic || null,
    is_following: followingSet.has(u._id.toString()),
    is_self: Boolean(currentUserId && currentUserId.equals(u._id)),
  }));
}

/**
 * GET /api/users/:id/followers?limit=20&offset=0
 */
async function getFollowers(req, res, next) {
  try {
    const targetUser = await User.findById(req.params.id).select('_id').lean();
    if (!targetUser) {
      return next(new AppError('User not found', 404));
    }

    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 50);
    const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);

    const [rows, total] = await Promise.all([
      Follow.find({ following_id: targetUser._id })
        .sort({ createdAt: -1 })
        .skip(offset)
        .limit(limit)
        .populate('follower_id', 'username display_name bio profile_pic')
        .lean(),
      Follow.countDocuments({ following_id: targetUser._id }),
    ]);

    const userDocs = rows.map((r) => r.follower_id).filter(Boolean);
    const users = await hydrateFollowList(userDocs, req.user ? req.user._id : null);

    return res.status(200).json({
      users,
      pagination: {
        total,
        limit,
        offset,
        hasMore: offset + users.length < total,
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/users/:id/following?limit=20&offset=0
 */
async function getFollowing(req, res, next) {
  try {
    const targetUser = await User.findById(req.params.id).select('_id').lean();
    if (!targetUser) {
      return next(new AppError('User not found', 404));
    }

    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 50);
    const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);

    const [rows, total] = await Promise.all([
      Follow.find({ follower_id: targetUser._id })
        .sort({ createdAt: -1 })
        .skip(offset)
        .limit(limit)
        .populate('following_id', 'username display_name bio profile_pic')
        .lean(),
      Follow.countDocuments({ follower_id: targetUser._id }),
    ]);

    const userDocs = rows.map((r) => r.following_id).filter(Boolean);
    const users = await hydrateFollowList(userDocs, req.user ? req.user._id : null);

    return res.status(200).json({
      users,
      pagination: {
        total,
        limit,
        offset,
        hasMore: offset + users.length < total,
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/users/:username/posts?limit=10&offset=0
 */
async function getUserPosts(req, res, next) {
  try {
    const username = String(req.params.username || '').trim().toLowerCase();
    const targetUser = await User.findOne({ username }).select('_id').lean();
    if (!targetUser) {
      return next(new AppError('User not found', 404));
    }

    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);
    const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);

    const [posts, total] = await Promise.all([
      Post.find({ user_id: targetUser._id })
        .sort({ createdAt: -1 })
        .skip(offset)
        .limit(limit)
        .populate('user_id', 'username display_name profile_pic')
        .lean(),
      Post.countDocuments({ user_id: targetUser._id }),
    ]);

    const hydrated = await hydratePosts(posts, req.user ? req.user._id : null);

    return res.status(200).json({
      posts: hydrated,
      pagination: {
        total,
        limit,
        offset,
        hasMore: offset + hydrated.length < total,
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/users/:username/likes?limit=10&offset=0
 */
async function getUserLikes(req, res, next) {
  try {
    const username = String(req.params.username || '').trim().toLowerCase();
    const targetUser = await User.findOne({ username }).select('_id').lean();
    if (!targetUser) {
      return next(new AppError('User not found', 404));
    }

    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);
    const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);

    const [likeRows, total] = await Promise.all([
      Like.find({ user_id: targetUser._id })
        .sort({ createdAt: -1 })
        .skip(offset)
        .limit(limit)
        .select('post_id')
        .lean(),
      Like.countDocuments({ user_id: targetUser._id }),
    ]);

    const likedPostIds = likeRows.map((l) => l.post_id);
    if (!likedPostIds.length) {
      return res.status(200).json({
        posts: [],
        pagination: { total, limit, offset, hasMore: false },
      });
    }

    const postDocs = await Post.find({ _id: { $in: likedPostIds } })
      .populate('user_id', 'username display_name profile_pic')
      .lean();

    const postMap = new Map(postDocs.map((p) => [p._id.toString(), p]));
    const orderedPosts = likedPostIds
      .map((id) => postMap.get(id.toString()))
      .filter(Boolean);

    const hydrated = await hydratePosts(orderedPosts, req.user ? req.user._id : null);

    return res.status(200).json({
      posts: hydrated,
      pagination: {
        total,
        limit,
        offset,
        hasMore: offset + likeRows.length < total,
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/users/me
 * Update authenticated user's display_name, bio, and profile_pic.
 */
async function updateMe(req, res, next) {
  try {
    const rawDisplayName =
      req.body && typeof req.body.display_name === 'string'
        ? req.body.display_name.trim()
        : req.user.display_name;

    if (!rawDisplayName || rawDisplayName.length > 50) {
      if (req.file) removeUploadedFileByPath(req.file.path);
      return next(new AppError('Display name must be between 1 and 50 characters', 400));
    }

    const rawBio =
      req.body && typeof req.body.bio === 'string' ? req.body.bio.trim() : req.user.bio || '';

    if (rawBio.length > 160) {
      if (req.file) removeUploadedFileByPath(req.file.path);
      return next(new AppError('Bio cannot exceed 160 characters', 400));
    }

    const shouldRemoveAvatar =
      req.body && (req.body.remove_avatar === 'true' || req.body.remove_avatar === true);

    if (req.file) {
      removeLocalAvatarUrl(req.user.profile_pic);
      req.user.profile_pic = `/uploads/avatars/${req.file.filename}`;
    } else if (shouldRemoveAvatar && req.user.profile_pic) {
      removeLocalAvatarUrl(req.user.profile_pic);
      req.user.profile_pic = null;
    }

    req.user.display_name = rawDisplayName;
    req.user.bio = rawBio;
    await req.user.save();

    return res.status(200).json({
      user: req.user.toSafeJSON(),
    });
  } catch (err) {
    if (req.file) removeUploadedFileByPath(req.file.path);
    return next(err);
  }
}

/**
 * GET /api/users/suggestions?limit=4
 * Return dynamic unfollowed user suggestions, excluding current user and already-followed users.
 */
async function getSuggestions(req, res, next) {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 4, 1), 10);
    const excludeIds = [];

    if (req.user) {
      excludeIds.push(req.user._id);
      const followingRows = await Follow.find({ follower_id: req.user._id })
        .select('following_id')
        .lean();
      followingRows.forEach((row) => excludeIds.push(row.following_id));
    }

    const filter = excludeIds.length ? { _id: { $nin: excludeIds } } : {};

    const users = await User.find(filter)
      .sort({ createdAt: -1 })
      .limit(limit)
      .select('_id username display_name bio profile_pic')
      .lean();

    const hydrated = await hydrateFollowList(users, req.user ? req.user._id : null);

    return res.status(200).json({ users: hydrated });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/users/search?q=&limit=8&offset=0
 * Search users by username or display_name (regex-escaped).
 */
async function searchUsers(req, res, next) {
  try {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 8, 1), 20);
    const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);

    if (!rawQuery) {
      return res.status(200).json({
        users: [],
        pagination: { total: 0, limit, offset, hasMore: false },
      });
    }

    const rx = new RegExp(escapeRegex(rawQuery), 'i');
    const filter = { $or: [{ username: rx }, { display_name: rx }] };

    const [users, total] = await Promise.all([
      User.find(filter)
        .sort({ username: 1 })
        .skip(offset)
        .limit(limit)
        .select('_id username display_name bio profile_pic')
        .lean(),
      User.countDocuments(filter),
    ]);

    const hydrated = await hydrateFollowList(users, req.user ? req.user._id : null);

    return res.status(200).json({
      users: hydrated,
      pagination: {
        total,
        limit,
        offset,
        hasMore: offset + hydrated.length < total,
      },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getSuggestions,
  searchUsers,
  getProfile,
  toggleFollow,
  getFollowers,
  getFollowing,
  getUserPosts,
  getUserLikes,
  updateMe,
  hydrateFollowList,
};
