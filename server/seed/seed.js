require('dotenv').config();
const bcrypt = require('bcrypt');
const mongoose = require('mongoose');
const { connectDB } = require('../config/db');
const User = require('../models/User');
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const Like = require('../models/Like');
const Follow = require('../models/Follow');

const DEMO_USERS = [
  {
    username: 'aarav_dev',
    display_name: 'Aarav Mehta',
    email: 'aarav@pulse.demo',
    bio: 'Full-stack builder shipping clean APIs & minimal interfaces.',
  },
  {
    username: 'maya_ux',
    display_name: 'Maya Lin',
    email: 'maya@pulse.demo',
    bio: 'Product designer obsessed with typography, spacing, and warm palettes.',
  },
  {
    username: 'liam_codes',
    display_name: 'Liam Carter',
    email: 'liam@pulse.demo',
    bio: 'Node.js, MongoDB, and late-night espresso.',
  },
  {
    username: 'zara_writes',
    display_name: 'Zara Khan',
    email: 'zara@pulse.demo',
    bio: 'Tech writer documenting developer tools and creative workflows.',
  },
  {
    username: 'dev_pulse',
    display_name: 'Pulse Team',
    email: 'team@pulse.demo',
    bio: 'Official updates and community highlights from Pulse.',
  },
];

/**
 * Reset and seed the database with realistic demo users, posts, comments, likes, and follows.
 * @returns {Promise<{ users: number, posts: number, comments: number, likes: number, follows: number }>}
 */
async function seedDatabase() {
  await Promise.all([
    Follow.deleteMany({}),
    Like.deleteMany({}),
    Comment.deleteMany({}),
    Post.deleteMany({}),
    User.deleteMany({}),
  ]);

  const demoPasswordHash = await bcrypt.hash('DemoPass123!', 10);

  const createdUsers = await User.insertMany(
    DEMO_USERS.map((u) => ({
      ...u,
      password_hash: demoPasswordHash,
    }))
  );

  const [aarav, maya, liam, zara, pulse] = createdUsers;

  const createdPosts = await Post.insertMany([
    {
      user_id: pulse._id,
      content: 'Welcome to Pulse — a distraction-free space for builders, designers, and writers.',
    },
    {
      user_id: maya._id,
      content: 'Warm off-white backgrounds (#F8F7F4) reduce eye strain far better than pure #FFFFFF.',
    },
    {
      user_id: aarav._id,
      content: 'Just finished wiring up HttpOnly JWT cookies with MongoDB compound indexes. Zero N+1 queries!',
    },
    {
      user_id: liam._id,
      content: 'Hot take: vanilla JavaScript + clean CSS custom properties can out-ship most heavy SPA setups.',
    },
    {
      user_id: zara._id,
      content: 'Writing good error messages is underrated UX. Clear feedback turns frustration into trust.',
    },
    {
      user_id: aarav._id,
      content: 'Tip: Always enable unique compound indexes in Mongoose before relying on upsert/toggle logic.',
    },
  ]);

  const createdComments = await Comment.insertMany([
    {
      post_id: createdPosts[0]._id,
      user_id: aarav._id,
      text: 'Excited to be here! Love the clean editorial direction.',
    },
    {
      post_id: createdPosts[1]._id,
      user_id: zara._id,
      text: 'Totally agree — Warm Paper + Obsidian dark mode is a great pairing.',
    },
    {
      post_id: createdPosts[2]._id,
      user_id: liam._id,
      text: 'HttpOnly cookies + SameSite=Lax is the way to go.',
    },
    {
      post_id: createdPosts[3]._id,
      user_id: maya._id,
      text: '100%. Fast load times and zero build-step headaches.',
    },
  ]);

  const createdLikes = await Like.insertMany([
    { user_id: aarav._id, post_id: createdPosts[0]._id },
    { user_id: maya._id, post_id: createdPosts[0]._id },
    { user_id: liam._id, post_id: createdPosts[1]._id },
    { user_id: zara._id, post_id: createdPosts[2]._id },
    { user_id: maya._id, post_id: createdPosts[2]._id },
    { user_id: aarav._id, post_id: createdPosts[3]._id },
  ]);

  const createdFollows = await Follow.insertMany([
    { follower_id: aarav._id, following_id: maya._id },
    { follower_id: aarav._id, following_id: pulse._id },
    { follower_id: maya._id, following_id: aarav._id },
    { follower_id: maya._id, following_id: zara._id },
    { follower_id: liam._id, following_id: aarav._id },
    { follower_id: zara._id, following_id: maya._id },
  ]);

  return {
    users: createdUsers.length,
    posts: createdPosts.length,
    comments: createdComments.length,
    likes: createdLikes.length,
    follows: createdFollows.length,
  };
}

async function runCliSeed() {
  const hasForceFlag = process.argv.includes('--force-demo');
  const allowEnv = process.env.ALLOW_DEMO_SEED === 'true';

  if (!hasForceFlag || !allowEnv) {
    console.error(
      'Demo seeding is disabled by default to protect real user data. Pass ALLOW_DEMO_SEED=true and --force-demo only if you intentionally want demo records.'
    );
    process.exit(1);
  }

  try {
    await connectDB();
    const summary = await seedDatabase();
    console.log('Database seeded successfully:', summary);
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error('Seed failed:', err.message);
    await mongoose.disconnect();
    process.exit(1);
  }
}

if (require.main === module) {
  runCliSeed();
}

module.exports = { seedDatabase };
