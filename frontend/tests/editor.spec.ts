import { expect, test } from '@playwright/test'
import { block, outline, paragraph } from './blocks'
import { FakeBackend } from './fakeBackend'

const LINK = 'see <a href="https://old.test">this page</a>'

test('typing is saved', async ({ page }) => {
  const backend = new FakeBackend([paragraph('hello')])
  await backend.open(page)

  await block(page, 0).click()
  await page.keyboard.press('End')
  await page.keyboard.type(' world')

  await expect.poll(() => outline(backend)).toEqual(['hello world'])
})

test('link can be edited and removed', async ({ page }) => {
  const backend = new FakeBackend([paragraph(LINK)])
  await backend.open(page)

  await page.locator('#editor a').click()
  await page.locator('.link-popover input').fill('new.test')
  await page.keyboard.press('Enter')
  await expect.poll(() => backend.blocks[0].data.text).toContain('href="https://new.test"')

  await page.locator('#editor a').click()
  await page.getByTitle('Remove link').click()
  await expect.poll(() => backend.blocks[0].data.text).toBe('see this page')
})

test('link opens directly in read mode', async ({ page, context }) => {
  await context.route('https://old.test/**', route => route.fulfill({ body: 'old page' }))
  await new FakeBackend([paragraph(LINK)]).open(page)

  await page.locator('#readmode-btn').click()
  await expect(page.locator('body')).toHaveClass(/read-mode/)
  const popup = page.waitForEvent('popup')
  await page.locator('#editor a').click()
  expect((await popup).url()).toBe('https://old.test/')
})

test('text color can be reset', async ({ page }) => {
  const backend = new FakeBackend([paragraph('colorful')])
  await backend.open(page)

  await block(page, 0).locator('.ce-paragraph').dblclick({ position: { x: 20, y: 10 } })
  await page.locator('.ce-inline-toolbar [data-item-name="color"]').click()
  await page.getByTitle('Red', { exact: true }).click()
  await expect.poll(() => backend.blocks[0].data.text).toContain('color: rgb(224, 49, 49)')

  await block(page, 0).locator('.ce-paragraph').dblclick({ position: { x: 20, y: 10 } })
  await page.locator('.ce-inline-toolbar [data-item-name="color"]').click()
  await page.getByTitle('Default', { exact: true }).click()
  await expect.poll(() => backend.blocks[0].data.text).toBe('colorful')
})

test('asks which version to keep if the page was changed somewhere else', async ({ page }) => {
  const backend = new FakeBackend([paragraph('mine')])
  await backend.open(page)

  backend.page.content = { time: 2, blocks: [paragraph('theirs')] }
  await block(page, 0).click()
  await page.keyboard.press('End')
  await page.keyboard.type('!')

  await page.getByRole('button', { name: 'Keep mine' }).click()
  await expect.poll(() => outline(backend)).toEqual(['mine!'])
})
