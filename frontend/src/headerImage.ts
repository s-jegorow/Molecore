import { updatePage, uploadFile } from './api'
import { scheduleAutoSave } from './autosave'
import { setHeaderPosition, stopRepositioning } from './headerPosition'
import { Modal } from './Modal'
import { appState } from './state'

export function updateHeaderImage(headerPath: string | null | undefined) {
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

export function setupHeaderRemoval(): void {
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
