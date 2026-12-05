import mongoose from 'mongoose'

const noteSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Title is required.'],
      trim: true,
      maxlength: [200, 'Title cannot exceed 200 characters.'],
    },
    content: {
      type: String,
      default: '',
      set: (value) => value ?? '',
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Note owner is required.'],
    },
  },
  { timestamps: true },
)

noteSchema.index({ user: 1, updatedAt: -1 })

export default mongoose.model('Note', noteSchema)
