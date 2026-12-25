import { getPage, getPages, updatePage, deletePage, getPreferences } from './api'
import {
  discardPendingSave,
  flushSave,
  hasPendingSave,
  isOutdated,
  markAsSaved,
  saveBeforeLeaving,
  scheduleAutoSave,
  setSyncIndicator,
} from './autosave'
import { buildBreadcrumbs } from './breadcrumbs'
import { initCalloutObserver } from './CalloutBlock'
import { setupDragScroll } from './dragScroll'
import { setupHeaderRemoval, setupHeaderUpload, updateHeaderImage } from './headerImage'
import { initHeaderPosition, setHeaderPosition, stopRepositioning } from './headerPosition'
import { Modal } from './Modal'
import { setupPageTitleHandler, setupTitleColorPicker, showPageTitle } from './pageTitle'
import { refreshSidebar, setActivePage } from './sidebar'
import { appState } from './state'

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
    if (!(await saveBeforeLeaving())) {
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

    showPageTitle(page.title, (page.content as any)?.title_color)

    stopRepositioning()
    setHeaderPosition((page.content as any)?.header_position)

    appState.currentPageId = pageId
    await markAsSaved(page)

    if (appState.editor && appState.undoManager) {
      appState.undoManager.clear()
      await appState.undoManager.captureState()
      window.dispatchEvent(new CustomEvent('undoStateChanged'))
    }

    setActivePage(pageId)

    await buildBreadcrumbs(pageId, loadPage)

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
    if (isOutdated(page)) await loadPage(pageId)
  } catch (error) {
    console.error('Failed to check for a newer version:', error)
  }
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
