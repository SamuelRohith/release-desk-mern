import express from 'express'
import mongoose from 'mongoose'
import { fileURLToPath } from 'node:url'
import Issue, { bounds, severities, statuses } from './issue.js'

const app = express()
const issues = express.Router()
const dist = fileURLToPath(new URL('../../client/dist/', import.meta.url))

class RequestError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function requireFields(value, fields) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(key => !fields.includes(key))) {
    throw new RequestError(400, 'Unexpected request fields.')
  }
}

function requireChoice(value, choices, field) {
  if (!choices.includes(value)) throw new RequestError(400, `Choose a valid ${field}.`)
  return value
}

function requireText(value, field) {
  const [min, max] = bounds[field]
  const trimmed = typeof value === 'string' ? value.trim() : ''
  if (trimmed.length < min || trimmed.length > max) {
    throw new RequestError(400, `${field === 'steps' ? 'Reproduction steps' : 'Title'} must contain ${min}–${max} characters.`)
  }
  return trimmed
}

function found(issue) {
  if (!issue) throw new RequestError(404, 'Issue not found.')
  return issue
}

app.disable('x-powered-by')
app.use(express.json({ limit: '16kb' }))

issues.param('id', (_req, _res, next, id) => {
  next(/^[a-f0-9]{24}$/i.test(id) ? undefined : new RequestError(400, 'Invalid issue ID.'))
})

issues.get('/', async (req, res) => {
  requireFields(req.query, ['status', 'severity'])
  const filter = {}
  if (req.query.status !== undefined) filter.status = requireChoice(req.query.status, statuses, 'status')
  if (req.query.severity !== undefined) filter.severity = requireChoice(req.query.severity, severities, 'severity')
  res.json(await Issue.find(filter).sort({ createdAt: -1, _id: -1 }))
})

issues.post('/', async (req, res) => {
  requireFields(req.body, ['title', 'steps', 'severity'])
  const issue = await Issue.create({
    title: requireText(req.body.title, 'title'),
    steps: requireText(req.body.steps, 'steps'),
    severity: requireChoice(req.body.severity, severities, 'severity')
  })
  res.location(`/api/issues/${issue.id}`).status(201).json(issue)
})

issues.get('/:id', async (req, res) => {
  res.json(found(await Issue.findById(req.params.id)))
})

issues.patch('/:id', async (req, res) => {
  requireFields(req.body, ['status'])
  const status = requireChoice(req.body.status, statuses, 'status')
  const issue = await Issue.findByIdAndUpdate(req.params.id, { $set: { status } }, {
    new: true, runValidators: true
  })
  res.json(found(issue))
})

app.use('/api/issues', issues)
app.use('/api', (_req, res) => res.status(404).json({ error: 'API route not found.' }))
app.use(express.static(dist))
app.use((_req, res) => res.status(404).send('Page not found.'))

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error)
  if (error instanceof RequestError) return res.status(error.status).json({ error: error.message })
  if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Malformed JSON.' })
  if (error.type === 'entity.too.large') return res.status(400).json({ error: 'Request body is too large.' })
  if (error instanceof mongoose.Error.ValidationError) return res.status(400).json({ error: 'Invalid issue data.' })
  console.error('API request failed', req.method, error.name, error.code ?? '')
  return res.status(500).json({ error: 'Something went wrong. Try again.' })
})

export default app
