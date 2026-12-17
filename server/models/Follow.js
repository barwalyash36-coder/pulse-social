const mongoose = require('mongoose');

const followSchema = new mongoose.Schema(
  {
    follower_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Follower user is required'],
    },
    following_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Following user is required'],
      index: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Prevent duplicate follow relationships at the database level
followSchema.index({ follower_id: 1, following_id: 1 }, { unique: true });

// Prevent self-following at the schema level
followSchema.pre('validate', function preventSelfFollow(next) {
  if (this.follower_id && this.following_id && this.follower_id.equals(this.following_id)) {
    return next(new Error('Users cannot follow themselves'));
  }
  return next();
});

module.exports = mongoose.model('Follow', followSchema);
