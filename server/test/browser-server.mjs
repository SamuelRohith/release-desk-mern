import mongoose from 'mongoose'
import { MongoMemoryServer } from 'mongodb-memory-server'
import app from '../src/app.js'

const mongo = await MongoMemoryServer.create()
await mongoose.connect(mongo.getUri('release_desk_browser_test'))
const server = app.listen(4179, '127.0.0.1')

async function stop() {
  await new Promise(resolve => server.close(resolve))
  await mongoose.disconnect()
  await mongo.stop()
}

for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, stop)
