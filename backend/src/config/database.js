import mongoose from 'mongoose'

export default async function connectDatabase() {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is required')
  }

  try {
    await mongoose.connect(process.env.MONGODB_URI)
  } catch (error) {
    error.message = `MongoDB connection failed: ${error.message}`
    throw error
  }
}
