import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'

export function isPasswordWithinBcryptLimit(password) {
  return typeof password === 'string' && Buffer.byteLength(password, 'utf8') <= 72
}

export function isValidEmailAddress(email) {
  if (typeof email !== 'string' || /\s/.test(email)) return false

  const atIndex = email.indexOf('@')
  const lastDotIndex = email.lastIndexOf('.')

  return atIndex > 0
    && atIndex === email.lastIndexOf('@')
    && lastDotIndex > atIndex + 1
    && lastDotIndex < email.length - 1
}

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required.'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters.'],
      maxlength: [80, 'Name cannot exceed 80 characters.'],
    },
    email: {
      type: String,
      required: [true, 'Email is required.'],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: [254, 'Email is too long.'],
      validate: {
        validator: isValidEmailAddress,
        message: 'Enter a valid email address.',
      },
    },
    password: {
      type: String,
      required: [true, 'Password is required.'],
      minlength: [8, 'Password must be at least 8 characters.'],
      validate: {
        validator: isPasswordWithinBcryptLimit,
        message: 'Password cannot exceed 72 UTF-8 bytes.',
      },
      select: false,
    },
  },
  { timestamps: true, toJSON: { transform: hidePassword }, toObject: { transform: hidePassword } },
)

function hidePassword(document, result) {
  delete result.password
  delete result.__v
  return result
}

userSchema.pre('save', async function hashPassword() {
  if (this.isModified('password')) {
    try {
      this.password = await bcrypt.hash(this.password, 12)
    } catch (error) {
      error.message = `Failed to hash user password: ${error.message}`
      throw error
    }
  }
})

export default mongoose.model('User', userSchema)
