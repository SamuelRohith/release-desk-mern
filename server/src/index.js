import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import mongoose from 'mongoose'
import app from './app.js'

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true })
const { MONGODB_URI, PORT = 3001, HOST = '127.0.0.1' } = process.env

try {
  if (!MONGODB_URI) throw new Error('Missing MongoDB configuration')
  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 })
  const server = app.listen(Number(PORT), HOST, () => {
    console.log(`Release Desk listening on http://${HOST}:${server.address().port}`)
  })
  server.on('error', async error => {
    console.error('Could not start HTTP server', error.code)
    await mongoose.disconnect()
    process.exitCode = 1
  })
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => server.close(() => void mongoose.disconnect()))
  }
} catch (error) {
  console.error(MONGODB_URI ? `Could not connect to MongoDB (${error.name}). Check the URI and database availability.` :
    'Set MONGODB_URI in server/.env before starting Release Desk.')
  process.exitCode = 1
}
