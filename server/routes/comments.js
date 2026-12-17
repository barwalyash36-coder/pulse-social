const express = require('express');
const {
  getComments,
  createComment,
  updateComment,
  deleteComment,
} = require('../controllers/commentController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/posts/:id/comments', getComments);
router.post('/posts/:id/comments', requireAuth, createComment);
router.put('/comments/:id', requireAuth, updateComment);
router.delete('/comments/:id', requireAuth, deleteComment);

module.exports = router;
