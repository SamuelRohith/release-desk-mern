import mongoose from 'mongoose'

export const severities = ['low', 'medium', 'high']
export const statuses = ['open', 'in_progress', 'resolved']
export const bounds = { title: [3, 100], steps: [10, 2000] }

const issueSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, minlength: bounds.title[0], maxlength: bounds.title[1] },
  steps: { type: String, required: true, trim: true, minlength: bounds.steps[0], maxlength: bounds.steps[1] },
  severity: { type: String, required: true, enum: severities },
  status: { type: String, required: true, enum: statuses, default: 'open' }
}, {
  timestamps: true,
  toJSON: {
    transform(_document, result) {
      result.id = result._id.toString()
      delete result._id
      delete result.__v
    }
  }
})

export default mongoose.model('Issue', issueSchema)
