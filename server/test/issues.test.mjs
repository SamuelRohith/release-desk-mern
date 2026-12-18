import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import mongoose from 'mongoose'
import { MongoMemoryServer } from 'mongodb-memory-server'
import request from 'supertest'
import app from '../src/app.js'

let mongo
const api = request(app)
const path = '/api/issues'
const valid = { title: 'Export drops the last row', steps: 'Export a report containing two rows.', severity: 'high' }
const create = (overrides = {}) => api.post(path).send({ ...valid, ...overrides }).expect(201)
const assertError = ({ body }) => assert.ok(typeof body.error === 'string' && body.error.trim())

before(async () => {
  mongo = await MongoMemoryServer.create()
  await mongoose.connect(mongo.getUri('release_desk_test'))
})
beforeEach(async () => {
  for (const collection of Object.values(mongoose.connection.collections)) {
    await collection.deleteMany({})
  }
})
after(async () => {
  await mongoose.disconnect()
  await mongo?.stop()
})

test('create normalizes and persists the issue', async () => {
  const { body } = await create({ title: '  Export fails  ' })
  assert.match(body.id, /^[a-f\d]{24}$/i)
  assert.equal(body.status, 'open')
  assert.equal(body.title, 'Export fails')
  assert.ok(Number.isFinite(Date.parse(body.createdAt)))
  assert.ok(Number.isFinite(Date.parse(body.updatedAt)))
  const stored = await Promise.all(Object.values(mongoose.connection.collections).map(
    collection => collection.findOne({ _id: new mongoose.Types.ObjectId(body.id) })
  ))
  assert.ok(stored.some(row => row?.title === body.title && row?.steps === valid.steps))
  const detail = await api.get(path + '/' + body.id).expect(200)
  assert.deepEqual(detail.body, body)
})

test('resolve and reopen preserve the report', async () => {
  const { body: issue } = await create()
  const url = path + '/' + issue.id
  for (const status of ['in_progress', 'resolved', 'open']) {
    await api.patch(url).send({ status }).expect(200)
    const { body } = await api.get(url).expect(200)
    assert.equal(body.status, status)
    for (const key of ['id', 'title', 'steps', 'severity', 'createdAt']) {
      assert.equal(body[key], issue[key])
    }
  }
})

test('filters combine severity and status', async () => {
  const first = await create()
  await create({ severity: 'low' })
  const closed = await create()
  await api.patch(path + '/' + closed.body.id).send({ status: 'resolved' }).expect(200)
  const { body } = await api.get(path).query({ severity: 'high', status: 'open' }).expect(200)
  assert.deepEqual(body.map(issue => issue.id), [first.body.id])
  const empty = await api.get(path).query({ severity: 'medium' }).expect(200)
  assert.deepEqual(empty.body, [])
})

test('invalid creates are rejected without saving anything', async () => {
  for (const overrides of [{ title: '  ' }, { title: 12 }, { steps: 'short' },
    { severity: 'urgent' }, { status: 'resolved' }, { owner: 'me' }]) {
    assertError(await api.post(path).send({ ...valid, ...overrides }).expect(400))
  }
  assertError(await api.post(path).set('Content-Type', 'application/json').send('{').expect(400))
  assert.deepEqual((await api.get(path).expect(200)).body, [])
})

test('bad updates and lookups return actionable JSON errors', async () => {
  const { body: issue } = await create()
  const url = path + '/' + issue.id
  for (const change of [{}, { status: 'done' }, { status: 'resolved', title: 'overwrite' }]) {
    assertError(await api.patch(url).send(change).expect(400))
  }
  assert.deepEqual((await api.get(url).expect(200)).body, issue)
  assertError(await api.get(path + '/invalid').expect(400))
  const missing = path + '/' + new mongoose.Types.ObjectId()
  assertError(await api.get(missing).expect(404))
  assertError(await api.patch(missing).send({ status: 'open' }).expect(404))
  assertError(await api.get(path).query({ severity: 'urgent' }).expect(400))
})

test('list ordering is stable and timestamp changes are persisted', async () => {
  const first = (await create({ title: 'First issue' })).body
  const second = (await create({ title: 'Second issue' })).body
  const sorted = (await api.get(path).expect(200)).body
  assert.deepEqual(sorted.map(issue => issue.id), [second.id, first.id])
  const changed = (await api.patch(path + '/' + first.id).send({ status: 'resolved' }).expect(200)).body
  assert.equal(changed.createdAt, first.createdAt)
  assert.ok(Date.parse(changed.updatedAt) >= Date.parse(first.updatedAt))
  assertError(await api.get(path).query({ unknown: 'open' }).expect(400))
})

test('enforces the maximum field lengths', async () => {
  await create({ title: 'x'.repeat(100), steps: 'y'.repeat(2000) })
  assertError(await api.post(path).send({ ...valid, title: 'x'.repeat(101) }).expect(400))
  assertError(await api.post(path).send({ ...valid, steps: 'y'.repeat(2001) }).expect(400))
})

async function withApiProcess(check) {
  const entry = fileURLToPath(new URL('../src/index.js', import.meta.url))
  const child = spawn(process.execPath, [entry], {
    env: { ...process.env, MONGODB_URI: mongo.getUri('release_desk_test'), PORT: '0', HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'inherit']
  })
  const done = once(child, 'exit')
  const lines = createInterface({ input: child.stdout })
  try {
    const [line] = await once(lines, 'line', { signal: AbortSignal.timeout(10000) })
    const url = line.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]
    assert.ok(url, 'API must announce its listening address')
    return await check(request(url))
  } finally {
    lines.close()
    child.kill()
    await done
  }
}

test('issue content and status survive an API process restart', async () => {
  const issue = await withApiProcess(async live => {
    const { body } = await live.post(path).send(valid).expect(201)
    const saved = await live.patch(path + '/' + body.id).send({ status: 'resolved' }).expect(200)
    return saved.body
  })
  await withApiProcess(async live => {
    const { body } = await live.get(path + '/' + issue.id).expect(200)
    assert.deepEqual(body, issue)
  })
})
