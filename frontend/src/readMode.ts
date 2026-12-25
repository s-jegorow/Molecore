import { flushSave, hasSaveFailed, rememberSavedState } from './autosave'
import { stopRepositioning } from './headerPosition'
import { Modal } from './Modal'
import { appState } from './state'

export function initReadMode() {
  const readModeBtn = document.getElementById('readmode-btn')
  let isReadMode = appState.isOffline || localStorage.getItem('readMode') === 'true'

  async function applyReadMode() {
    document.body.classList.toggle('read-mode', isReadMode)
    if (isReadMode) stopRepositioning()
    if (readModeBtn) {
      readModeBtn.classList.toggle('active', isReadMode)
      readModeBtn.title = isReadMode ? 'Edit Mode (⌘⇧R)' : 'Read Mode (⌘⇧R)'
    }

    if (appState.editor) {
      try {
        await appState.editor.isReady
        await appState.editor.readOnly.toggle(isReadMode)
      } catch (error) {
        console.error('Failed to toggle read mode:', error)
      }
    }
  }

  async function toggleReadMode() {
    if (appState.isOffline) return

    if (!isReadMode) {
      const focused = document.activeElement as HTMLElement | null
      focused?.blur()

      await flushSave(false, true)
      if (hasSaveFailed()) {
        await Modal.error('Your last changes could not be saved yet. Please try again in a moment.')
        return
      }
    }

    isReadMode = !isReadMode
    localStorage.setItem('readMode', String(isReadMode))
    await applyReadMode()
    if (!isReadMode) await rememberSavedState()
  }

  if (isReadMode) {
    applyReadMode()
  }

  readModeBtn?.addEventListener('click', toggleReadMode)

  document.addEventListener('keydown', (e: KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.code === 'KeyR') {
      e.preventDefault()
      toggleReadMode()
    }
  })
}
