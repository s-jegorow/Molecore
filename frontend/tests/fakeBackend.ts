import type { Page as BrowserPage, Route } from '@playwright/test'

type Block = { type: string; data: Record<string, any> }

type NotePage = {
  id: number
  title: string
  content: { time?: number; blocks: Block[] }
  parent_id: number | null
  page_type: string
  is_favorite: boolean
  icon: string | null
  header: string | null
}

function createPage(id: number, title: string, page_type: string, blocks: Block[] = []): NotePage {
  return {
    id,
    title,
    page_type,
    content: { time: 1, blocks },
    parent_id: null,
    is_favorite: false,
    icon: null,
    header: null,
  }
}

function fakeToken(nonce: string): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const now = Math.floor(Date.now() / 1000)
  return `${encode({ alg: 'none' })}.${encode({ sub: 'test', nonce, iat: now, exp: now + 3600 })}.x`
}

async function fakeKeycloak(browserPage: BrowserPage): Promise<void> {
  let nonce = ''

  await browserPage.route('**/keycloak/**', async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/auth')) {
      nonce = url.searchParams.get('nonce')!
      const redirect = `${url.searchParams.get('redirect_uri')}#state=${url.searchParams.get('state')}&code=test`
      await route.fulfill({
        contentType: 'text/html',
        body: `<script>location.replace(${JSON.stringify(redirect)})</script>`,
      })
      return
    }

    const token = fakeToken(nonce)
    await route.fulfill({ json: { access_token: token, refresh_token: token, id_token: token } })
  })
}

export class FakeBackend {
  page: NotePage
  private pages: NotePage[]

  constructor(blocks: Block[]) {
    this.page = createPage(1, 'Test page', 'home', blocks)
    this.pages = [this.page, createPage(2, 'Notepad', 'notepad'), createPage(3, 'Todos', 'todo')]
  }

  get blocks(): Block[] {
    return this.page.content.blocks
  }

  async open(browserPage: BrowserPage): Promise<void> {
    await fakeKeycloak(browserPage)
    await browserPage.route('**/api/**', route => this.handle(route))
    await browserPage.goto('/')
    await browserPage.locator('.page-item.active').waitFor({ state: 'attached' })
  }

  private async handle(route: Route): Promise<void> {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/api/', '')
    const id = Number(path.replace('pages/', ''))
    const page = this.pages.find(p => p.id === id || p.page_type === path)

    if (path === 'pages') {
      await route.fulfill({ json: [this.page] })
    } else if (!page) {
      await route.fulfill({ json: path === 'preferences' ? {} : [] })
    } else if (request.method() === 'PUT') {
      const { base_time, ...changes } = request.postDataJSON()
      if (base_time !== undefined && base_time !== page.content.time) {
        await route.fulfill({ status: 409, json: {} })
        return
      }
      Object.assign(page, changes)
      await route.fulfill({ json: page })
    } else {
      await route.fulfill({ json: page })
    }
  }
}
