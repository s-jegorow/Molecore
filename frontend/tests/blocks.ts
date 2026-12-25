import type { Locator, Page } from '@playwright/test'
import type { FakeBackend } from './fakeBackend'

export function paragraph(text: string) {
  return { type: 'paragraph', data: { text } }
}

export function callout(name: string, items: number) {
  return { type: 'callout', data: { fk: `callout-${name}`, items, color: 'blue' } }
}

export function block(page: Page, index: number): Locator {
  return page.locator('#editor .ce-block').nth(index)
}

export async function dragBlock(page: Page, from: number, to: number): Promise<void> {
  await block(page, to).hover({ position: { x: 200, y: 3 } })
  await block(page, from).hover({ position: { x: 200, y: 3 } })
  const settingsButton = page.locator('.ce-toolbar__settings-btn')
  await settingsButton.waitFor()
  const handle = (await settingsButton.boundingBox())!
  const target = (await block(page, to).boundingBox())!

  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2)
  await page.mouse.down()
  await page.mouse.move(target.x + 200, target.y + target.height / 2, { steps: 8 })
  await page.mouse.move(target.x + 200, target.y + target.height * 0.6, { steps: 4 })
  await page.mouse.up()
}

export function outline(backend: FakeBackend): string[] {
  return backend.blocks.map(({ type, data }) =>
    type === 'callout' ? `callout (${data.items})` : data.text.replace(/<[^>]*>/g, '')
  )
}
