import { ConflictError, getPage, getPages, isOwnVersion, updatePage, deletePage, getPreferences, uploadFile } from './api'
import { setActivePage, refreshSidebar } from './ui'
import { appState } from './state'
import type { PageUpdate } from './types'
import { Modal } from './Modal'
import { initCalloutObserver } from './CalloutBlock'
import { getHeaderPosition, initHeaderPosition, setHeaderPosition, stopRepositioning } from './headerPosition'

async function buildBreadcrumbs(pageId: number) {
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
          loadPage(item.id)
        })
        breadcrumbsContainer.appendChild(link)
      }
    })
  } catch (error) {
    console.error('Failed to build breadcrumbs:', error)
  }
}

function updateDeleteButtonVisibility(isHomePage: boolean) {
  const deleteBtn = document.getElementById('delete-btn')
  const favoriteBtn = document.getElementById('favorite-btn')
  if (deleteBtn) deleteBtn.style.display = isHomePage ? 'none' : 'flex'
  if (favoriteBtn) favoriteBtn.style.display = isHomePage ? 'none' : ''
}

function updateFavoriteButton(isFavorite: boolean) {
  const favoriteBtn = document.getElementById('favorite-btn')
  if (!favoriteBtn) return

  favoriteBtn.classList.toggle('is-favorite', isFavorite)
  favoriteBtn.title = isFavorite ? 'Remove from favorites' : 'Add to favorites'
}

function updateHeaderImage(headerPath: string | null | undefined) {
  const header = document.querySelector('header')
  if (!header) return

  header.dataset.image = headerPath || ''
  header.classList.toggle('has-image', !!headerPath)
  if (headerPath) {
    header.style.backgroundImage = `url('${headerPath}')`
  } else {
    header.style.backgroundImage = ''
    stopRepositioning()
  }
}

let loadSeq = 0

export async function loadPage(pageId: number, options: { skipSave?: boolean } = {}) {
  const seq = ++loadSeq
  if (appState.isDemo) {
    const welcomeScreen = document.getElementById('welcome-screen')
    const appContent = document.getElementById('app-content')
    if (welcomeScreen) welcomeScreen.style.display = 'none'
    if (appContent) appContent.classList.add('active')
  }

  if (!options.skipSave) {
    await savePending(false, true)
    outdatedPageId = null
    if (saveFailed && !(await confirmLeaveUnsaved())) {
      if (appState.currentPageId) setActivePage(appState.currentPageId)
      return
    }
    if (seq !== loadSeq) return
  }
  discardPendingSave()

  try {
    const page = await getPage(pageId)
    if (seq !== loadSeq) return

    setSyncIndicator('ok')
    appState.suppressIdleUntil = Date.now() + 800
    appState.currentPageId = null

    if (appState.editor) {
      await appState.editor.isReady
      await appState.editor.clear()
      await appState.editor.render(page.content)

      initCalloutObserver()
    }
    if (seq !== loadSeq) return

    const pageTitleInput = document.getElementById('page-title') as HTMLTextAreaElement
    if (pageTitleInput) {
      pageTitleInput.value = page.title
      resizeTitle(pageTitleInput)
      setTitleColor(pageTitleInput, parseTitleColor((page.content as any)?.title_color))
    }

    stopRepositioning()
    setHeaderPosition((page.content as any)?.header_position)

    appState.currentPageId = pageId
    savedTime = page.content.time ?? null
    savedTitle = page.title
    sentTimes = []
    lastSavedSnapshot = await currentSnapshot()

    if (appState.editor && appState.undoManager) {
      appState.undoManager.clear()
      await appState.undoManager.captureState()
      window.dispatchEvent(new CustomEvent('undoStateChanged'))
    }

    setActivePage(pageId)

    await buildBreadcrumbs(pageId)

    updateFavoriteButton(page.is_favorite)

    updateHeaderImage(page.header)

    updateDeleteButtonVisibility(page.page_type === 'home')

  } catch (error) {
    console.error('Failed to load page:', error)
    if (appState.isOffline) {
      await Modal.error('This page is not available offline yet. Open it once while online.')
    }
  }
}

export async function navigateToHomePage(): Promise<void> {
  if (appState.isDemo) {
    const welcomeScreen = document.getElementById('welcome-screen')
    const appContent = document.getElementById('app-content')
    if (welcomeScreen) welcomeScreen.style.display = ''
    if (appContent) appContent.classList.remove('active')
    return
  }

  try {
    const [allPages, prefs] = await Promise.all([getPages(), getPreferences().catch(() => ({}))])
    const dashboardEnabled = (prefs as any).dashboard_enabled ?? true

    if (dashboardEnabled) {
      const homePage = allPages.find(p => p.page_type === 'home')
      if (homePage) {
        await loadPage(homePage.id)
        return
      }
    }

    const firstFavorite = allPages.find(p => p.is_favorite && !p.parent_id)
    const firstPage = allPages.find(p => p.page_type !== 'home' && !p.parent_id)
    const target = firstFavorite || firstPage || allPages.find(p => p.page_type === 'home')
    if (target) await loadPage(target.id)
  } catch (error) {
    console.error('Failed to load home page:', error)
  }
}

function setSyncIndicator(status: 'idle' | 'ok' | 'error') {
  const el = document.getElementById('sync-indicator')
  if (!el) return
  el.classList.remove('sync-idle', 'sync-ok', 'sync-error')
  el.classList.add(`sync-${status}`)
  el.title = status === 'ok' ? 'Saved' : status === 'error' ? 'Save failed' : 'Not yet saved'
}

let saveTimer: number | null = null
let dirtyPageId: number | null = null
let saveInFlight: Promise<void> | null = null
let lastSavedSnapshot = ''
let savedTime: number | null = null
let savedTitle = ''
let sentTimes: number[] = []
let saveFailed = false
let outdatedPageId: number | null = null

function clearSaveTimer(): void {
  if (saveTimer !== null) {
    clearTimeout(saveTimer)
    saveTimer = null
  }
}

function discardPendingSave(): void {
  clearSaveTimer()
  dirtyPageId = null
  saveFailed = false
}

function confirmLeaveUnsaved(): Promise<boolean> {
  return Modal.confirm(
    'Your last changes could not be saved. If you leave this page now, they are lost.',
    'Leave without saving?'
  )
}

function isReadOnly(): boolean {
  return appState.editor?.readOnly.isEnabled ?? false
}

async function currentSnapshot(): Promise<string> {
  if (!appState.editor || isReadOnly()) return ''
  const content = await appState.editor.save()
  const titleInput = document.getElementById('page-title') as HTMLTextAreaElement | null
  return JSON.stringify({
    blocks: content.blocks,
    title: titleInput?.value || 'Untitled',
    color: titleInput?.dataset.titleColor || '',
    position: getHeaderPosition()
  })
}

async function saveNow(pageId: number, keepalive: boolean, overwrite = false): Promise<void> {
  try {
    const editor = appState.editor!
    await editor.isReady
    const content = await editor.save()
    const pageTitleInput = document.getElementById('page-title') as HTMLTextAreaElement
    const title = pageTitleInput?.value || 'Untitled'
    const titleColor = pageTitleInput?.dataset.titleColor || ''
    if (titleColor) (content as any).title_color = titleColor
    const headerPosition = getHeaderPosition()
    if (headerPosition) (content as any).header_position = headerPosition

    const snapshot = JSON.stringify({ blocks: content.blocks, title, color: titleColor, position: headerPosition })
    if (snapshot !== lastSavedSnapshot) {
      const data: PageUpdate = { content }
      if (title !== savedTitle) data.title = title
      if (!overwrite) data.base_time = savedTime

      sentTimes.push(content.time!)
      await updatePage(pageId, data, { keepalive })
      sentTimes = []
      savedTime = content.time ?? null
      savedTitle = title
      lastSavedSnapshot = snapshot
    }
    saveFailed = false
    setSyncIndicator('ok')
  } catch (error) {
    if (error instanceof ConflictError) {
      await resolveConflict(pageId)
      return
    }

    console.error('Auto-save failed:', error)
    setSyncIndicator('error')
    if (appState.currentPageId !== pageId) return
    saveFailed = true
    dirtyPageId = pageId
    clearSaveTimer()
    saveTimer = window.setTimeout(() => { flushSave() }, 5000)
  }
}

async function resolveConflict(pageId: number): Promise<void> {
  setSyncIndicator('error')
  if (await isOwnVersion(pageId, sentTimes) || await Modal.askKeepMine('This page')) {
    await saveNow(pageId, false, true)
  } else {
    discardPendingSave()
    outdatedPageId = pageId
  }
}

async function savePending(keepalive: boolean, force: boolean): Promise<void> {
  clearSaveTimer()
  if (saveInFlight) await saveInFlight
  if (force && appState.currentPageId) dirtyPageId = appState.currentPageId
  if (dirtyPageId === null) return
  const pageId = dirtyPageId
  dirtyPageId = null
  if (appState.isDemo || !appState.editor || isReadOnly() || pageId !== appState.currentPageId) return

  saveInFlight = saveNow(pageId, keepalive).finally(() => {
    saveInFlight = null
  })
  await saveInFlight
}

export async function flushSave(keepalive = false, force = false): Promise<void> {
  await savePending(keepalive, force)
  if (outdatedPageId === null) return

  const pageId = outdatedPageId
  outdatedPageId = null
  await loadPage(pageId, { skipSave: true })
}

export function hasPendingSave(): boolean {
  return dirtyPageId !== null || saveInFlight !== null
}

export function hasSaveFailed(): boolean {
  return saveFailed
}

export async function rememberSavedState(): Promise<void> {
  if (lastSavedSnapshot === '') lastSavedSnapshot = await currentSnapshot()
  await appState.undoManager?.captureState()
}

async function refreshCurrentPage(): Promise<void> {
  const pageId = appState.currentPageId
  if (!pageId || appState.isDemo || appState.isOffline) return

  if (hasPendingSave()) {
    await flushSave()
    return
  }

  try {
    const page = await getPage(pageId, { skipCache: true })
    if (appState.currentPageId !== pageId || hasPendingSave()) return

    const isOutdated = (page.content.time ?? null) !== savedTime || page.title !== savedTitle
    if (isOutdated) await loadPage(pageId)
  } catch (error) {
    console.error('Failed to check for a newer version:', error)
  }
}

export async function scheduleAutoSave(): Promise<void> {
  if (appState.isDemo || isReadOnly()) return
  const pageId = appState.currentPageId
  if (!pageId) return
  if (Date.now() > appState.suppressIdleUntil) setSyncIndicator('idle')
  dirtyPageId = pageId
  clearSaveTimer()
  saveTimer = window.setTimeout(() => { flushSave() }, 2000)
}

export function setupHeaderUpload(): void {
  const headerElement = document.querySelector('header')
  headerElement?.addEventListener('dblclick', async (e) => {
    if ((e.target as HTMLElement).closest('#page-title, button')) return
    if (!appState.currentPageId) return
    if (appState.isDemo) return

    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.addEventListener('change', async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0]
      if (!file) return
      const pageId = appState.currentPageId
      if (!pageId) return

      try {
        const headerPath = await uploadFile(file, 'header')
        await updatePage(pageId, { header: headerPath })
        if (appState.currentPageId === pageId) {
          updateHeaderImage(headerPath)
          setHeaderPosition('')
          scheduleAutoSave()
        }
      } catch (error: any) {
        console.error('Failed to upload header:', error)
        await Modal.error(error?.message || 'Failed to upload header image.')
      }
    })
    input.click()
  })
}

function setupHeaderRemoval(): void {
  document.getElementById('header-remove-btn')?.addEventListener('click', async () => {
    const pageId = appState.currentPageId
    if (!pageId) return

    try {
      await updatePage(pageId, { header: '' })
      if (appState.currentPageId === pageId) {
        updateHeaderImage('')
        setHeaderPosition('')
        scheduleAutoSave()
      }
    } catch (error) {
      console.error('Failed to remove header:', error)
      await Modal.error('Failed to remove header image.')
    }
  })
}

function resizeTitle(titleInput: HTMLTextAreaElement): void {
  titleInput.style.height = 'auto'
  titleInput.style.height = `${titleInput.scrollHeight}px`
}

export function setupPageTitleHandler(): void {
  const pageTitleInput = document.getElementById('page-title') as HTMLTextAreaElement
  if (!pageTitleInput) return

  pageTitleInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') e.preventDefault()
  })

  pageTitleInput.addEventListener('input', () => {
    if (pageTitleInput.value.includes('\n')) {
      pageTitleInput.value = pageTitleInput.value.replace(/\n/g, ' ')
    }
    resizeTitle(pageTitleInput)
  })

  window.addEventListener('resize', () => resizeTitle(pageTitleInput))

  pageTitleInput.addEventListener('blur', async () => {
    const pageId = appState.currentPageId
    if (!pageId) return

    const newTitle = pageTitleInput.value || 'Untitled'

    try {
      if (newTitle !== savedTitle) {
        await updatePage(pageId, { title: newTitle })
        if (appState.currentPageId === pageId) savedTitle = newTitle
      }
      const pageItems = document.querySelectorAll(`[data-page-id="${pageId}"]`)
      pageItems.forEach(pageItem => {
        const titleEl = pageItem.querySelector('.page-title')
        if (titleEl) {
          titleEl.textContent = newTitle
        }
      })
    } catch (error) {
      console.error('Failed to update title:', error)
    }
  })
}

export function setupFavoriteButton(): void {
  const favoriteBtn = document.getElementById('favorite-btn')
  favoriteBtn?.addEventListener('click', async () => {
    if (!appState.currentPageId) return

    try {
      const page = await getPage(appState.currentPageId)
      if (page.page_type === 'home') return

      const isFavorite = !page.is_favorite

      await updatePage(appState.currentPageId, { is_favorite: isFavorite })
      updateFavoriteButton(isFavorite)
      await refreshSidebar()
    } catch (error) {
      console.error('Failed to toggle favorite:', error)
    }
  })
}

function setupDeleteButton(): void {
  const deleteBtn = document.getElementById('delete-btn')
  deleteBtn?.addEventListener('click', async () => {
    if (!appState.currentPageId) return

    const { confirmed, checked: cascade } = await Modal.confirmWithCheckbox(
      'Are you sure you want to delete this page? This action cannot be undone. If you keep the subpages, they will be moved to the top level.',
      'Also delete all subpages',
      'Delete Page'
    )
    if (!confirmed) return

    try {
      await deletePage(appState.currentPageId, cascade)
      discardPendingSave()
      appState.currentPageId = null
      await refreshSidebar()
      await navigateToHomePage()
    } catch (error: any) {
      console.error('Failed to delete page:', error)
      const errorMessage = error?.message || 'Failed to delete page. Please try again.'
      await Modal.error(errorMessage)
    }
  })
}

function setupLogoHandler(): void {
  const logoElement = document.querySelector('.logo')
  logoElement?.addEventListener('click', async (e) => {
    e.preventDefault()
    await navigateToHomePage()
  })
}

function setupPageBlockAutoSave(): void {
  window.addEventListener('pageBlockCreated', async () => {
    await new Promise(resolve => setTimeout(resolve, 100))
    await scheduleAutoSave()
    await flushSave()
    await refreshSidebar()
  })
}

function setupPageBlockNavigation(): void {
  window.addEventListener('navigateToPage', (e: any) => {
    const pageId = e.detail?.pageId
    if (pageId) {
      loadPage(pageId)
    }
  })
}

export function setupPageEventListeners(): void {
  setupHeaderUpload()
  setupHeaderRemoval()
  setupPageTitleHandler()
  setupFavoriteButton()
  setupDeleteButton()
  setupLogoHandler()
  setupPageBlockAutoSave()
  setupPageBlockNavigation()
  setupTitleColorPicker()
  initHeaderPosition(scheduleAutoSave)
  setupDragScroll()
  setupUnloadSave()
}

function setupUnloadSave(): void {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushSave(true, true)
    else refreshCurrentPage()
  })
  window.addEventListener('beforeunload', (e) => {
    if (!hasPendingSave()) return
    flushSave(true)
    e.preventDefault()
    e.returnValue = ''
  })
}

function setupDragScroll(): void {
  const main = document.querySelector('main')
  if (!main) return

  let rafId: number | null = null
  let scrollSpeed = 0

  const tick = () => {
    if (scrollSpeed !== 0) {
      main.scrollTop += scrollSpeed
      rafId = requestAnimationFrame(tick)
    } else {
      rafId = null
    }
  }

  document.addEventListener('dragover', (e) => {
    const rect = main.getBoundingClientRect()
    const zone = 80
    const maxSpeed = 14

    if (e.clientY > rect.bottom - zone) {
      scrollSpeed = maxSpeed * ((e.clientY - (rect.bottom - zone)) / zone)
    } else if (e.clientY < rect.top + zone) {
      scrollSpeed = -maxSpeed * (((rect.top + zone) - e.clientY) / zone)
    } else {
      scrollSpeed = 0
    }

    if (scrollSpeed !== 0 && rafId === null) rafId = requestAnimationFrame(tick)
    if (scrollSpeed === 0 && rafId !== null) { cancelAnimationFrame(rafId); rafId = null }
  })

  document.addEventListener('dragend', () => {
    scrollSpeed = 0
    if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null }
  })
}

const TITLE_COLORS = [
  { label: 'Default', value: '' },
  { label: 'Gray',    value: '#888888' },
  { label: 'Red',     value: '#e03e3e' },
  { label: 'Orange',  value: '#d9730d' },
  { label: 'Yellow',  value: '#c19a00' },
  { label: 'Green',   value: '#0f7b6c' },
  { label: 'Blue',    value: '#0b6e99' },
  { label: 'Purple',  value: '#6940a5' },
  { label: 'Pink',    value: '#ad1a72' },
  { label: 'White',   value: '#ffffff' },
]

export function applyTitleColorIndicator(color: string): void {
  const indicator = document.getElementById('title-color-indicator')
  if (indicator) indicator.style.background = color || 'var(--color-text-primary)'
}

function parseTitleColor(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw.toLowerCase()
  const m = raw.match(/^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/)
  if (!m) return ''
  return '#' + m.slice(1, 4).map(n => Math.min(255, parseInt(n, 10)).toString(16).padStart(2, '0')).join('')
}

function setTitleColor(titleInput: HTMLTextAreaElement, color: string): void {
  titleInput.dataset.titleColor = color
  titleInput.style.color = color
  applyTitleColorIndicator(color)
}

function setupTitleColorPicker(): void {
  const btn = document.getElementById('title-color-btn')
  const titleInput = document.getElementById('page-title') as HTMLTextAreaElement
  if (!btn || !titleInput) return

  btn.addEventListener('click', (e) => {
    e.stopPropagation()

    document.getElementById('title-color-popover')?.remove()

    const popover = document.createElement('div')
    popover.id = 'title-color-popover'
    popover.className = 'title-color-popover'

    TITLE_COLORS.forEach(({ label, value }) => {
      const swatch = document.createElement('button')
      swatch.className = 'title-color-swatch'
      swatch.title = label
      swatch.style.background = value || 'transparent'
      if (!value) {
        swatch.classList.add('title-color-swatch--default')
        swatch.textContent = '✕'
      }
      if ((titleInput.dataset.titleColor || '') === value) swatch.classList.add('active')

      swatch.addEventListener('click', (ev) => {
        ev.stopPropagation()
        setTitleColor(titleInput, value)
        popover.remove()
        scheduleAutoSave()
      })
      popover.appendChild(swatch)
    })

    document.body.appendChild(popover)

    const rect = btn.getBoundingClientRect()
    const popoverWidth = popover.getBoundingClientRect().width || 160
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - popoverWidth - 8))
    popover.style.top = `${rect.bottom + 6}px`
    popover.style.left = `${left}px`

    const close = (ev: MouseEvent) => {
      if (!popover.contains(ev.target as Node)) {
        popover.remove()
        document.removeEventListener('click', close)
      }
    }
    setTimeout(() => document.addEventListener('click', close), 0)
  })
}
