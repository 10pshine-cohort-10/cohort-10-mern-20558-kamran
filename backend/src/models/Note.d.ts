import type { Model, Types } from 'mongoose'

export interface NoteDocument {
  _id: Types.ObjectId
  title: string
  content: string
  user: Types.ObjectId
  createdAt: Date
  updatedAt: Date
}

declare const Note: Model<NoteDocument>
export default Note
