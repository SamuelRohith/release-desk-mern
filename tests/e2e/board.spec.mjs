import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'

async function fillReport(page) {
  const title = 'Export row missing ' + randomUUID()
  await page.goto('/')
  await page.getByRole('button', { name: 'Report issue', exact: true }).click()
  await page.getByLabel('Title', { exact: true }).fill(title)
  await page.getByLabel('Reproduction steps').fill('Export two rows and compare the downloaded file.')
  await page.getByLabel('Severity', { exact: true }).selectOption('high')
  return title
}

test('report, resolve, filter and reopen a defect', async ({ page }) => {
  const title = await fillReport(page)
  await page.getByRole('button', { name: 'Save issue' }).click()
  const openIssue = page.getByRole('button', { name: title, exact: true })
  await openIssue.click()
  const status = page.getByLabel('Status', { exact: true })
  const save = page.getByRole('button', { name: 'Save status' })
  const back = page.getByRole('button', { name: 'Back to board' })
  await status.selectOption('resolved')
  await save.click()
  await expect(page.getByRole('status').filter({ hasText: /saved|updated|resolved/i }).first()).toBeVisible()
  await back.click()
  await page.getByLabel('Filter by status').selectOption('open')
  await expect(openIssue).toHaveCount(0)
  await page.getByLabel('Filter by status').selectOption('resolved')
  await page.getByLabel('Filter by severity').selectOption('high')
  await openIssue.click()
  await expect(status).toHaveValue('resolved')
  await status.selectOption('open')
  await save.click()
  await expect(page.getByRole('status').filter({ hasText: /saved|updated|open/i }).first()).toBeVisible()
  await back.click()
  await page.reload()
  await page.getByLabel('Filter by status').selectOption('open')
  await openIssue.click()
  await expect(status).toHaveValue('open')
})

test('failed create preserves input and allows one successful retry', async ({ page }) => {
  const title = await fillReport(page)
  let failNext = true
  await page.route('**/api/issues', async route => {
    if (route.request().method() === 'POST' && failNext) {
      failNext = false
      await route.fulfill({ status: 500, json: { error: 'Could not save issue.' } })
    } else {
      await route.continue()
    }
  })
  const save = page.getByRole('button', { name: 'Save issue' })
  await save.click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue(title)
  await expect(page.getByLabel('Reproduction steps')).toHaveValue('Export two rows and compare the downloaded file.')
  await save.click()
  await expect(page.getByRole('button', { name: title, exact: true })).toBeVisible()
  const response = await page.request.get('/api/issues')
  expect(response.ok()).toBeTruthy()
  expect((await response.json()).filter(issue => issue.title === title)).toHaveLength(1)
})
