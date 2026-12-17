const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const AppError = require('../utils/AppError');

const UPLOADS_ROOT = process.env.UPLOADS_DIR
  ? path.resolve(process.env.UPLOADS_DIR)
  : path.resolve(__dirname, '../../uploads');
const AVATARS_DIR = path.join(UPLOADS_ROOT, 'avatars');
const POSTS_DIR = path.join(UPLOADS_ROOT, 'posts');

// Ensure upload directories exist on startup to prevent ENOENT errors
[AVATARS_DIR, POSTS_DIR].forEach((dir) => {
  fs.mkdirSync(dir, { recursive: true });
});

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

function createImageUploader(targetDir) {
  const storage = multer.diskStorage({
    destination(_req, _file, cb) {
      cb(null, targetDir);
    },
    filename(_req, file, cb) {
      const ext = path.extname(file.originalname).toLowerCase();
      const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '.jpg';
      cb(null, `${crypto.randomUUID()}${safeExt}`);
    },
  });

  function fileFilter(_req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(file.mimetype) || !ALLOWED_EXTENSIONS.has(ext)) {
      return cb(new AppError('Only JPG, PNG, and WEBP images are allowed', 400));
    }
    return cb(null, true);
  }

  return multer({
    storage,
    fileFilter,
    limits: { fileSize: MAX_FILE_SIZE },
  });
}

const uploadAvatar = createImageUploader(AVATARS_DIR);
const uploadPostImage = createImageUploader(POSTS_DIR);

module.exports = {
  UPLOADS_ROOT,
  AVATARS_DIR,
  POSTS_DIR,
  uploadAvatar,
  uploadPostImage,
};
