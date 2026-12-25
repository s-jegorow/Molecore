import { searchPages } from './api'
import { closeMobileMenu, getPagePath } from './sidebar'
import type { PageSelectCallback, SearchResult } from './types'

let searchSeq = 0

export function initSearch(onPageSelect: PageSelectCallback): void {
  const searchInput = document.getElementById('search-input') as HTMLInputElement
  const searchResults = document.getElementById('search-results')!
  let searchTimer: number | null = null

  searchInput.addEventListener('input', () => {
    const query = searchInput.value.trim()
    if (searchTimer !== null) clearTimeout(searchTimer)
    searchTimer = window.setTimeout(() => runSearch(query, onPageSelect), 200)
  })

  document.addEventListener('click', (e) => {
    if (!searchInput.contains(e.target as Node) && !searchResults.contains(e.target as Node)) {
      searchResults.innerHTML = ''
    }
  })
}

export function clearSearch(): void {
  const searchInput = document.getElementById('search-input') as HTMLInputElement
  const searchResults = document.getElementById('search-results')!
  searchInput.value = ''
  searchResults.innerHTML = ''
}

async function runSearch(query: string, onPageSelect: PageSelectCallback) {
  const searchResults = document.getElementById('search-results')!
  const seq = ++searchSeq
  if (!query) {
    searchResults.innerHTML = ''
    return
  }

  let results: SearchResult[]
  try {
    results = await searchPages(query)
  } catch (error) {
    console.error('Search failed:', error)
    return
  }
  if (seq !== searchSeq) return

  if (results.length === 0) {
    searchResults.innerHTML = '<div class="search-no-results">No results found</div>'
    return
  }

  searchResults.innerHTML = ''
  results.forEach(({ id, title: pageTitle, snippet }) => {
    const resultItem = document.createElement('div')
    resultItem.className = 'search-result-item'

    const title = document.createElement('div')
    title.className = 'search-result-title'
    title.textContent = pageTitle

    const path = document.createElement('div')
    path.className = 'search-result-path'
    path.textContent = getPagePath(id) || pageTitle

    resultItem.appendChild(title)
    resultItem.appendChild(path)

    if (snippet) {
      const snippetEl = document.createElement('div')
      snippetEl.className = 'search-result-snippet'
      snippetEl.textContent = snippet
      resultItem.appendChild(snippetEl)
    }

    resultItem.addEventListener('click', () => {
      closeMobileMenu()
      onPageSelect(id)
      clearSearch()
    })

    searchResults.appendChild(resultItem)
  })
}
