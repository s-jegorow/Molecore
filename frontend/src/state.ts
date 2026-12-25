import EditorJS from '@editorjs/editorjs'
import type DragDrop from 'editorjs-drag-drop'
import { UndoManager } from './UndoManager'

class AppState {
  currentPageId: number | null = null
  editor: EditorJS | null = null
  undoManager: UndoManager | null = null
  dragDrop: DragDrop | null = null
  isDemo: boolean = false
  isOffline: boolean = false
  suppressIdleUntil: number = 0
}

export const appState = new AppState()
