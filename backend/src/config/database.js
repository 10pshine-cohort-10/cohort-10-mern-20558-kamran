import mongoose from 'mongoose'
import User from '../models/User.js'

export default async function connectDatabase() {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is required')
  }

  try {
    await mongoose.connect(process.env.MONGODB_URI)
    // Before rollout to an existing database, resolve duplicate emails so the unique index can be created.
    await User.init()
  } catch (error) {
    error.message = `MongoDB connection failed: ${error.message}`
    throw error
  }
}
