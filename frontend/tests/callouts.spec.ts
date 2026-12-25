import { expect, test } from '@playwright/test'
import { block, callout, dragBlock, outline, paragraph } from './blocks'
import { FakeBackend } from './fakeBackend'

test('new callout starts with an empty line', async ({ page }) => {
  const backend = new FakeBackend([paragraph(''), paragraph('after')])
  await backend.open(page)

  await block(page, 0).click()
  await expect(block(page, 0).locator('.ce-paragraph')).toBeFocused()
  await page.keyboard.press('/')
  await page.locator('.ce-popover--opened .ce-popover__container').waitFor()
  await page.keyboard.type('callout')
  await page.locator('.ce-popover--opened [data-item-name="callout"]').click()
  await expect(page.locator('#editor .ce-block')).toHaveCount(3)
  await expect(block(page, 1).locator('.ce-paragraph')).toBeFocused()
  await page.keyboard.type('inside')

  await expect.poll(() => outline(backend)).toEqual(['callout (1)', 'inside', 'after'])
})

test('callout can be dragged into another callout', async ({ page }) => {
  const backend = new FakeBackend([
    callout('a', 2), paragraph('a1'), paragraph('a2'),
    paragraph('between'),
    callout('b', 2), paragraph('b1'), paragraph('b2'),
  ])
  await backend.open(page)

  await dragBlock(page, 4, 1)

  await expect.poll(() => outline(backend)).toEqual([
    'callout (5)', 'callout (2)', 'b1', 'b2', 'a1', 'a2', 'between',
  ])
  await expect(block(page, 2)).toHaveAttribute('data-callout-path', 'callout-a callout-b')
})

test('blocks can be dragged in and out of a callout', async ({ page }) => {
  const backend = new FakeBackend([
    callout('a', 2), paragraph('a1'), paragraph('a2'),
    paragraph('below'), paragraph('end'),
  ])
  await backend.open(page)

  await dragBlock(page, 3, 1)
  await expect.poll(() => outline(backend)).toEqual(['callout (3)', 'below', 'a1', 'a2', 'end'])

  await dragBlock(page, 1, 4)
  await expect.poll(() => outline(backend)).toEqual(['callout (2)', 'a1', 'a2', 'end', 'below'])
})

test('first line can be moved inside its callout', async ({ page }) => {
  const backend = new FakeBackend([callout('a', 2), paragraph('a1'), paragraph('a2'), paragraph('end')])
  await backend.open(page)

  await dragBlock(page, 1, 2)

  await expect.poll(() => outline(backend)).toEqual(['callout (2)', 'a2', 'a1', 'end'])
})

test('callout with a single line is dragged as a whole', async ({ page }) => {
  const backend = new FakeBackend([
    callout('green', 1), paragraph('green text'),
    callout('blue', 1), paragraph('blue text'),
    paragraph('end'),
  ])
  await backend.open(page)

  await dragBlock(page, 3, 1)

  await expect.poll(() => outline(backend)).toEqual(['callout (3)', 'callout (1)', 'blue text', 'green text', 'end'])
})

test('callout dropped on the last line of another callout lands inside', async ({ page }) => {
  const backend = new FakeBackend([
    callout('blue', 1), paragraph('blue text'),
    callout('green', 1), paragraph('green text'),
    paragraph('end'),
  ])
  await backend.open(page)

  await dragBlock(page, 1, 3)

  await expect.poll(() => outline(backend)).toEqual(['callout (3)', 'green text', 'callout (1)', 'blue text', 'end'])
})

test('callout keeps its blocks when something is dragged down into it', async ({ page }) => {
  const backend = new FakeBackend([paragraph('above'), callout('a', 2), paragraph('a1'), paragraph('a2'), paragraph('end')])
  await backend.open(page)

  await dragBlock(page, 0, 2)

  await expect.poll(() => outline(backend)).toEqual(['callout (3)', 'a1', 'above', 'a2', 'end'])
})

test('new lines stay in the callout', async ({ page }) => {
  const backend = new FakeBackend([callout('a', 1), paragraph('first'), paragraph('below')])
  await backend.open(page)

  await block(page, 1).click()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await page.keyboard.type('second')

  await expect.poll(() => outline(backend)).toEqual(['callout (2)', 'first', 'second', 'below'])
})
