const dns = require('dns');
const mongoose = require('mongoose');

/**
 * Connect to MongoDB Atlas (or configured MONGO_URI) using Mongoose.
 * @param {string} [uri] - Optional connection string override (used in tests).
 * @returns {Promise<typeof mongoose>}
 */
async function connectDB(uri) {
  const mongoUri = uri || process.env.MONGO_URI;
  if (!mongoUri) {
    throw new Error('MONGO_URI environment variable is not defined.');
  }

  // Ensure SRV lookups for mongodb+srv:// succeed on networks where local DNS refuses SRV queries
  if (mongoUri.startsWith('mongodb+srv://')) {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
  }

  mongoose.set('strictQuery', true);
  const conn = await mongoose.connect(mongoUri);
  return conn;
}

module.exports = { connectDB };
