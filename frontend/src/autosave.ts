import { ConflictError, isOwnVersion, updatePage } from './api'
import { getHeaderPosition } from './headerPosition'
import { Modal } from './Modal'
import { loadPage } from './pages'
import { appState } from './state'
import type { Page, PageUpdate } from './types'

let saveTimer: number | null = null
let dirtyPageId: number | null = null
let saveInFlight: Promise<void> | null = null
let lastSavedSnapshot = ''
let savedTime: number | null = null
let savedTitle = ''
// saves without an answer yet, so we recognize our own version later
let sentTimes: number[] = []
let saveFailed = false
let outdatedPageId: number | null = null

export function setSyncIndicator(status: 'idle' | 'ok' | 'error') {
  const el = document.getElementById('sync-indicator')
  if (!el) return
  el.classList.remove('sync-idle', 'sync-ok', 'sync-error')
  el.classList.add(`sync-${status}`)
  el.title = status === 'ok' ? 'Saved' : status === 'error' ? 'Save failed' : 'Not yet saved'
}

function clearSaveTimer(): void {
  if (saveTimer !== null) {
    clearTimeout(saveTimer)
    saveTimer = null
  }
}

export function discardPendingSave(): void {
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

export async function markAsSaved(page: Page): Promise<void> {
  savedTime = page.content.time ?? null
  savedTitle = page.title
  sentTimes = []
  lastSavedSnapshot = await currentSnapshot()
}

export function isOutdated(page: Page): boolean {
  return (page.content.time ?? null) !== savedTime || page.title !== savedTitle
}

export async function saveTitle(pageId: number, title: string): Promise<void> {
  if (title === savedTitle) return
  await updatePage(pageId, { title })
  if (appState.currentPageId === pageId) savedTitle = title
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
      // lets the server notice if someone else saved in between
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

export async function saveBeforeLeaving(): Promise<boolean> {
  await savePending(false, true)
  outdatedPageId = null
  return !saveFailed || confirmLeaveUnsaved()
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

export async function scheduleAutoSave(): Promise<void> {
  if (appState.isDemo || isReadOnly()) return
  const pageId = appState.currentPageId
  if (!pageId) return
  if (Date.now() > appState.suppressIdleUntil) setSyncIndicator('idle')
  dirtyPageId = pageId
  clearSaveTimer()
  saveTimer = window.setTimeout(() => { flushSave() }, 2000)
}
