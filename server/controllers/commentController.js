const Post = require('../models/Post');
const Comment = require('../models/Comment');
const AppError = require('../utils/AppError');

function formatComment(commentDoc) {
  const author = commentDoc.user_id || {};
  return {
    id: commentDoc._id,
    post_id: commentDoc.post_id,
    text: commentDoc.text,
    is_edited: Boolean(commentDoc.is_edited),
    createdAt: commentDoc.createdAt,
    updatedAt: commentDoc.updatedAt,
    author: {
      id: author._id || null,
      username: author.username || 'unknown',
      display_name: author.display_name || 'Unknown User',
      profile_pic: author.profile_pic || null,
    },
  };
}

/**
 * GET /api/posts/:id/comments?limit=20&offset=0
 */
async function getComments(req, res, next) {
  try {
    const post = await Post.findById(req.params.id).select('_id').lean();
    if (!post) {
      return next(new AppError('Post not found', 404));
    }

    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 50);
    const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);

    const [comments, total] = await Promise.all([
      Comment.find({ post_id: post._id })
        .sort({ createdAt: 1 })
        .skip(offset)
        .limit(limit)
        .populate('user_id', 'username display_name profile_pic')
        .lean(),
      Comment.countDocuments({ post_id: post._id }),
    ]);

    return res.status(200).json({
      comments: comments.map(formatComment),
      pagination: {
        total,
        limit,
        offset,
        hasMore: offset + comments.length < total,
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/posts/:id/comments
 */
async function createComment(req, res, next) {
  try {
    const post = await Post.findById(req.params.id).select('_id').lean();
    if (!post) {
      return next(new AppError('Post not found', 404));
    }

    const rawText = req.body && typeof req.body.text === 'string' ? req.body.text : '';
    const text = rawText.trim();

    if (!text) {
      return next(new AppError('Comment text cannot be empty', 400));
    }

    if (text.length > 300) {
      return next(new AppError('Comment cannot exceed 300 characters', 400));
    }

    const created = await Comment.create({
      post_id: post._id,
      user_id: req.user._id,
      text,
    });

    const [populated, comment_count] = await Promise.all([
      Comment.findById(created._id)
        .populate('user_id', 'username display_name profile_pic')
        .lean(),
      Comment.countDocuments({ post_id: post._id }),
    ]);

    return res.status(201).json({
      comment: formatComment(populated),
      comment_count,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/comments/:id
 */
async function updateComment(req, res, next) {
  try {
    const comment = await Comment.findById(req.params.id);
    if (!comment) {
      return next(new AppError('Comment not found', 404));
    }

    if (!comment.user_id.equals(req.user._id)) {
      return next(new AppError('You are not authorized to edit this comment', 403));
    }

    const rawText = req.body && typeof req.body.text === 'string' ? req.body.text : '';
    const text = rawText.trim();

    if (!text) {
      return next(new AppError('Comment text cannot be empty', 400));
    }

    if (text.length > 300) {
      return next(new AppError('Comment cannot exceed 300 characters', 400));
    }

    comment.text = text;
    comment.is_edited = true;
    await comment.save();

    const populated = await Comment.findById(comment._id)
      .populate('user_id', 'username display_name profile_pic')
      .lean();

    return res.status(200).json({
      comment: formatComment(populated),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/comments/:id
 */
async function deleteComment(req, res, next) {
  try {
    const comment = await Comment.findById(req.params.id);
    if (!comment) {
      return next(new AppError('Comment not found', 404));
    }

    if (!comment.user_id.equals(req.user._id)) {
      return next(new AppError('You are not authorized to delete this comment', 403));
    }

    const postId = comment.post_id;
    await comment.deleteOne();
    const comment_count = await Comment.countDocuments({ post_id: postId });

    return res.status(200).json({
      message: 'Comment deleted successfully',
      comment_count,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getComments,
  createComment,
  updateComment,
  deleteComment,
};
