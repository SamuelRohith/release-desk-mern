import { mkdir } from 'node:fs/promises'
import { test, expect } from '@playwright/test'

test('board is usable by keyboard at phone width', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Issue board' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Report issue' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('Filter by status')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('Filter by severity')).toBeFocused()
  expect(await page.locator('body').evaluate(body => body.scrollWidth)).toBeLessThanOrEqual(375)
})

test('capture the release board and issue detail', async ({ page }) => {
  test.skip(process.env.RELEASE_DESK_SCREENSHOTS !== '1', 'Run with RELEASE_DESK_SCREENSHOTS=1 to refresh documentation images.')
  await page.setViewportSize({ width: 1200, height: 800 })
  const demoIssues = [
    { title: 'CSV export skips the final row', steps: 'Export a three-row report and compare the last line with the results table.', severity: 'high' },
    { title: 'Empty search resets selected filters', steps: 'Set the status filter and clear the search box.', severity: 'medium' },
    { title: 'Settings link wraps on narrow screens', steps: 'Open settings at a viewport width of 375 pixels.', severity: 'low' }
  ]
  for (const [index, issue] of demoIssues.entries()) {
    const created = await page.request.post('/api/issues', { data: issue })
    expect(created.ok()).toBeTruthy()
    if (index) {
      const { id } = await created.json()
      const updated = await page.request.patch('/api/issues/' + id, { data: { status: index === 1 ? 'in_progress' : 'resolved' } })
      expect(updated.ok()).toBeTruthy()
    }
  }
  await mkdir('docs/screenshots', { recursive: true })
  await page.goto('/')
  await page.getByLabel('Filter by status').selectOption('open')
  await page.getByLabel('Filter by status').selectOption('')
  const issue = page.getByRole('button', { name: demoIssues[0].title, exact: true })
  await expect(issue).toBeVisible()
  await page.screenshot({ path: 'docs/screenshots/board.png', fullPage: true })
  await issue.click()
  await expect(page.getByRole('heading', { name: demoIssues[0].title })).toBeVisible()
  await page.screenshot({ path: 'docs/screenshots/detail.png', fullPage: true })
})
