const express = require('express');
const {
  getSuggestions,
  searchUsers,
  getProfile,
  toggleFollow,
  getFollowers,
  getFollowing,
  getUserPosts,
  getUserLikes,
  updateMe,
} = require('../controllers/userController');
const { requireAuth, optionalAuth } = require('../middleware/auth');
const { uploadAvatar } = require('../middleware/upload');

const router = express.Router();

// Static routes must precede dynamic /:username routes
router.get('/suggestions', optionalAuth, getSuggestions);
router.get('/search', optionalAuth, searchUsers);
router.put('/me', requireAuth, uploadAvatar.single('profile_pic'), updateMe);

// Dynamic username & user-id routes
router.get('/:username', optionalAuth, getProfile);
router.get('/:username/posts', optionalAuth, getUserPosts);
router.get('/:username/likes', optionalAuth, getUserLikes);
router.post('/:id/follow', requireAuth, toggleFollow);
router.get('/:id/followers', optionalAuth, getFollowers);
router.get('/:id/following', optionalAuth, getFollowing);

module.exports = router;
