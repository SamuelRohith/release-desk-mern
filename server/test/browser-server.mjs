import mongoose from 'mongoose'
import { MongoMemoryServer } from 'mongodb-memory-server'
import app from '../src/app.js'

export default async function startBrowserTestServer() {
  const mongo = await MongoMemoryServer.create()
  let server
  try {
    await mongoose.connect(mongo.getUri('release_desk_browser_test'))
    await new Promise((resolve, reject) => {
      server = app.listen(Number(process.env.RELEASE_DESK_TEST_PORT), '127.0.0.1', resolve)
      server.once('error', reject)
    })
  } catch (error) {
    await mongoose.disconnect()
    await mongo.stop()
    throw error
  }
  return async () => {
    await new Promise(resolve => server.close(resolve))
    await mongoose.disconnect()
    await mongo.stop()
  }
}
