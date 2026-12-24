import { getNotepad } from './api'
import { PanelSaver } from './PanelSaver'

let notepadContent: string = ''
let isOpen = false

const saver = new PanelSaver({
  name: 'Your notepad',
  errorElementId: 'notepad-save-error',
  getBlocks: () => notepadContent.split('\n').map(line => ({ type: 'paragraph', data: { text: line } })),
  reload: loadNotepad
})

export function initNotepad() {
  const tab = document.getElementById('notepad-tab')
  const panel = document.getElementById('notepad-panel')
  const closeBtn = document.getElementById('notepad-close')
  const textarea = document.getElementById('notepad-textarea') as HTMLTextAreaElement

  if (!tab || !panel || !textarea) return

  tab.addEventListener('click', () => {
    if (isOpen) {
      closeNotepad()
    } else {
      openNotepad()
    }
  })

  if (closeBtn) {
    closeBtn.addEventListener('click', closeNotepad)
  }

  textarea.addEventListener('input', () => {
    notepadContent = textarea.value
    saver.schedule(1000)
  })

  loadNotepad()
}

async function loadNotepad() {
  try {
    const notepad = await getNotepad()
    if (saver.hasUnsavedChanges()) return

    saver.setPage(notepad)
    const blocks = notepad.content?.blocks || []
    notepadContent = blocks
      .filter((b: any) => b.type === 'paragraph')
      .map((b: any) => b.data?.text || '')
      .join('\n')

    const textarea = document.getElementById('notepad-textarea') as HTMLTextAreaElement
    if (textarea) {
      textarea.value = notepadContent
    }
  } catch (e) {
    console.error('Failed to load notepad:', e)
  }
}

function openNotepad() {
  const panel = document.getElementById('notepad-panel')
  const tab = document.getElementById('notepad-tab')
  if (panel) panel.classList.add('open')
  if (tab) tab.classList.add('open')
  isOpen = true
  const textarea = document.getElementById('notepad-textarea') as HTMLTextAreaElement
  if (textarea) textarea.focus()
}

function closeNotepad() {
  const panel = document.getElementById('notepad-panel')
  const tab = document.getElementById('notepad-tab')
  if (panel) panel.classList.remove('open')
  if (tab) tab.classList.remove('open')
  isOpen = false
}

export function showNotepadTab() {
  const tab = document.getElementById('notepad-tab')
  if (tab) tab.style.display = 'flex'
}

export function hideNotepadTab() {
  const tab = document.getElementById('notepad-tab')
  if (tab) tab.style.display = 'none'
  closeNotepad()
}
