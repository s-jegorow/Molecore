import EditorJS from '@editorjs/editorjs'
import { UndoManager } from './UndoManager'

class AppState {
  currentPageId: number | null = null
  editor: EditorJS | null = null
  undoManager: UndoManager | null = null
  isDemo: boolean = false
  isOffline: boolean = false
  suppressIdleUntil: number = 0
}

export const appState = new AppState()
