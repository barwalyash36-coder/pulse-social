const fs = require('fs');
const path = require('path');
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const Like = require('../models/Like');
const Follow = require('../models/Follow');
const AppError = require('../utils/AppError');
const { UPLOADS_ROOT } = require('../middleware/upload');

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function removeUploadedFileByPath(filePath) {
  if (!filePath) return;
  fs.unlink(filePath, () => {});
}

function removeLocalUploadUrl(uploadUrl) {
  if (!uploadUrl || !uploadUrl.startsWith('/uploads/')) return;
  const relative = uploadUrl.replace(/^\/uploads\//, '');
  const resolved = path.resolve(UPLOADS_ROOT, relative);
  if (resolved.startsWith(UPLOADS_ROOT + path.sep)) {
    fs.unlink(resolved, () => {});
  }
}

/**
 * Batch-hydrate posts with author details, like_count, comment_count, and is_liked
 * using indexed aggregation queries (zero N+1 queries).
 */
async function hydratePosts(posts, currentUserId) {
  if (!posts.length) return [];

  const postIds = posts.map((p) => p._id);

  const [likeCounts, commentCounts, userLikes] = await Promise.all([
    Like.aggregate([
      { $match: { post_id: { $in: postIds } } },
      { $group: { _id: '$post_id', count: { $sum: 1 } } },
    ]),
    Comment.aggregate([
      { $match: { post_id: { $in: postIds } } },
      { $group: { _id: '$post_id', count: { $sum: 1 } } },
    ]),
    currentUserId
      ? Like.find({ user_id: currentUserId, post_id: { $in: postIds } }).select('post_id').lean()
      : Promise.resolve([]),
  ]);

  const likeMap = new Map(likeCounts.map((item) => [item._id.toString(), item.count]));
  const commentMap = new Map(commentCounts.map((item) => [item._id.toString(), item.count]));
  const likedSet = new Set(userLikes.map((item) => item.post_id.toString()));

  return posts.map((post) => {
    const idStr = post._id.toString();
    const author = post.user_id || {};
    return {
      id: post._id,
      content: post.content,
      image_url: post.image_url || null,
      is_edited: Boolean(post.is_edited),
      createdAt: post.createdAt,
      updatedAt: post.updatedAt,
      author: {
        id: author._id || null,
        username: author.username || 'unknown',
        display_name: author.display_name || 'Unknown User',
        profile_pic: author.profile_pic || null,
      },
      like_count: likeMap.get(idStr) || 0,
      comment_count: commentMap.get(idStr) || 0,
      is_liked: likedSet.has(idStr),
    };
  });
}

/**
 * GET /api/posts?tab=explore|following&limit=10&offset=0&q=
 */
async function getFeed(req, res, next) {
  try {
    const tab = req.query.tab === 'following' ? 'following' : 'explore';
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);
    const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);
    const queryText = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    if (tab === 'following' && !req.user) {
      return next(new AppError('Please log in to view your Following feed', 401));
    }

    const filter = {};

    if (tab === 'following' && req.user) {
      const follows = await Follow.find({ follower_id: req.user._id })
        .select('following_id')
        .lean();
      const authorIds = follows.map((f) => f.following_id);
      authorIds.push(req.user._id);
      filter.user_id = { $in: authorIds };
    }

    if (queryText) {
      filter.content = { $regex: escapeRegex(queryText), $options: 'i' };
    }

    const [posts, total] = await Promise.all([
      Post.find(filter)
        .sort({ createdAt: -1 })
        .skip(offset)
        .limit(limit)
        .populate('user_id', 'username display_name profile_pic')
        .lean(),
      Post.countDocuments(filter),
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
 * POST /api/posts
 */
async function createPost(req, res, next) {
  try {
    const rawContent = req.body && typeof req.body.content === 'string' ? req.body.content : '';
    const content = rawContent.trim();

    if (!content) {
      if (req.file) removeUploadedFileByPath(req.file.path);
      return next(new AppError('Post content cannot be empty', 400));
    }

    if (content.length > 500) {
      if (req.file) removeUploadedFileByPath(req.file.path);
      return next(new AppError('Post content cannot exceed 500 characters', 400));
    }

    const imageUrl = req.file ? `/uploads/posts/${req.file.filename}` : null;

    const created = await Post.create({
      user_id: req.user._id,
      content,
      image_url: imageUrl,
    });

    const populated = await Post.findById(created._id)
      .populate('user_id', 'username display_name profile_pic')
      .lean();

    const [hydrated] = await hydratePosts([populated], req.user._id);

    return res.status(201).json({ post: hydrated });
  } catch (err) {
    if (req.file) removeUploadedFileByPath(req.file.path);
    return next(err);
  }
}

/**
 * GET /api/posts/:id
 */
async function getPostById(req, res, next) {
  try {
    const post = await Post.findById(req.params.id)
      .populate('user_id', 'username display_name profile_pic')
      .lean();

    if (!post) {
      return next(new AppError('Post not found', 404));
    }

    const [hydrated] = await hydratePosts([post], req.user ? req.user._id : null);
    return res.status(200).json({ post: hydrated });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/posts/:id
 * Supports updating text, replacing attached image, or removing image (remove_image=true).
 */
async function updatePost(req, res, next) {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) {
      if (req.file) removeUploadedFileByPath(req.file.path);
      return next(new AppError('Post not found', 404));
    }

    if (!post.user_id.equals(req.user._id)) {
      if (req.file) removeUploadedFileByPath(req.file.path);
      return next(new AppError('You are not authorized to edit this post', 403));
    }

    const rawContent = req.body && typeof req.body.content === 'string' ? req.body.content : '';
    const content = rawContent.trim();

    if (!content) {
      if (req.file) removeUploadedFileByPath(req.file.path);
      return next(new AppError('Post content cannot be empty', 400));
    }

    if (content.length > 500) {
      if (req.file) removeUploadedFileByPath(req.file.path);
      return next(new AppError('Post content cannot exceed 500 characters', 400));
    }

    const shouldRemoveImage =
      req.body && (req.body.remove_image === 'true' || req.body.remove_image === true);

    if (req.file) {
      removeLocalUploadUrl(post.image_url);
      post.image_url = `/uploads/posts/${req.file.filename}`;
    } else if (shouldRemoveImage && post.image_url) {
      removeLocalUploadUrl(post.image_url);
      post.image_url = null;
    }

    post.content = content;
    post.is_edited = true;
    await post.save();

    const populated = await Post.findById(post._id)
      .populate('user_id', 'username display_name profile_pic')
      .lean();

    const [hydrated] = await hydratePosts([populated], req.user._id);
    return res.status(200).json({ post: hydrated });
  } catch (err) {
    if (req.file) removeUploadedFileByPath(req.file.path);
    return next(err);
  }
}

/**
 * DELETE /api/posts/:id
 */
async function deletePost(req, res, next) {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) {
      return next(new AppError('Post not found', 404));
    }

    if (!post.user_id.equals(req.user._id)) {
      return next(new AppError('You are not authorized to delete this post', 403));
    }

    await Promise.all([
      Comment.deleteMany({ post_id: post._id }),
      Like.deleteMany({ post_id: post._id }),
    ]);

    removeLocalUploadUrl(post.image_url);
    await post.deleteOne();

    return res.status(200).json({ message: 'Post deleted successfully' });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/posts/:id/like
 * Toggle like/unlike on a post for the authenticated user.
 */
async function toggleLike(req, res, next) {
  try {
    const post = await Post.findById(req.params.id).select('_id').lean();
    if (!post) {
      return next(new AppError('Post not found', 404));
    }

    const existing = await Like.findOneAndDelete({
      user_id: req.user._id,
      post_id: post._id,
    });

    let liked = false;
    if (!existing) {
      try {
        await Like.create({
          user_id: req.user._id,
          post_id: post._id,
        });
      } catch (err) {
        if (err.code !== 11000) throw err;
      }
      liked = true;
    }

    const like_count = await Like.countDocuments({ post_id: post._id });

    return res.status(200).json({
      liked,
      like_count,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getFeed,
  createPost,
  getPostById,
  updatePost,
  deletePost,
  toggleLike,
  hydratePosts,
};
