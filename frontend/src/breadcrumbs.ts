import { getPages } from './api'
import type { PageSelectCallback } from './types'

export async function buildBreadcrumbs(pageId: number, onPageSelect: PageSelectCallback): Promise<void> {
  const breadcrumbsContainer = document.getElementById('breadcrumbs')
  if (!breadcrumbsContainer) return

  try {
    const allPages = await getPages()
    const pageMap = new Map(allPages.map(p => [p.id, p]))

    const path: Array<{ id: number; title: string }> = []
    let currentId: number | null = pageId

    while (currentId !== null) {
      const page = pageMap.get(currentId)
      if (!page) break

      path.unshift({ id: page.id, title: page.title })
      currentId = page.parent_id
    }

    breadcrumbsContainer.innerHTML = ''
    path.forEach((item, index) => {
      const isLast = index === path.length - 1

      if (index > 0) {
        const sep = document.createElement('span')
        sep.className = 'breadcrumb-separator'
        sep.textContent = '/'
        breadcrumbsContainer.appendChild(sep)
      }

      if (isLast) {
        const span = document.createElement('span')
        span.className = 'breadcrumb-current'
        span.textContent = item.title
        breadcrumbsContainer.appendChild(span)
      } else {
        const link = document.createElement('a')
        link.href = '#'
        link.className = 'breadcrumb-link'
        link.dataset.pageId = String(item.id)
        link.textContent = item.title
        link.addEventListener('click', (e) => {
          e.preventDefault()
          onPageSelect(item.id)
        })
        breadcrumbsContainer.appendChild(link)
      }
    })
  } catch (error) {
    console.error('Failed to build breadcrumbs:', error)
  }
}
