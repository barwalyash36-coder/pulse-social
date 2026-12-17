const express = require('express');
const {
  getFeed,
  createPost,
  getPostById,
  updatePost,
  deletePost,
  toggleLike,
} = require('../controllers/postController');
const { requireAuth, optionalAuth } = require('../middleware/auth');
const { uploadPostImage } = require('../middleware/upload');

const router = express.Router();

router.get('/', optionalAuth, getFeed);
router.post('/', requireAuth, uploadPostImage.single('image'), createPost);
router.get('/:id', optionalAuth, getPostById);
router.put('/:id', requireAuth, uploadPostImage.single('image'), updatePost);
router.delete('/:id', requireAuth, deletePost);
router.post('/:id/like', requireAuth, toggleLike);

module.exports = router;
