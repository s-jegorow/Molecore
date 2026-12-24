import { ConflictError, isOwnVersion, updatePage } from './api'
import { Modal } from './Modal'
import { appState } from './state'
import type { EditorJSBlock, Page } from './types'

const RETRY_DELAY = 5000

interface PanelSaverOptions {
  name: string
  errorElementId: string
  getBlocks: () => EditorJSBlock[]
  reload: () => Promise<void>
}

export class PanelSaver {
  private options: PanelSaverOptions
  private pageId: number | null = null
  private savedTime: number | null = null
  private sentTimes: number[] = []
  private timer: number | null = null
  private isSaving = false

  constructor(options: PanelSaverOptions) {
    this.options = options

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        if (this.timer !== null) this.save(true)
      } else {
        this.refresh()
      }
    })

    window.addEventListener('beforeunload', (e) => {
      if (!this.hasUnsavedChanges()) return
      this.save(true)
      e.preventDefault()
      e.returnValue = ''
    })
  }

  setPage(page: Page): void {
    this.pageId = page.id
    this.savedTime = page.content?.time ?? null
  }

  hasUnsavedChanges(): boolean {
    return this.timer !== null || this.isSaving
  }

  schedule(delay: number): void {
    this.clearTimer()
    this.timer = window.setTimeout(() => this.save(), delay)
  }

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
  }

  private async refresh(): Promise<void> {
    if (this.isSaving || appState.isDemo || appState.isOffline) return
    if (this.timer !== null) await this.save()
    else await this.options.reload()
  }

  private async save(keepalive = false, overwrite = false): Promise<void> {
    if (this.isSaving) {
      this.schedule(500)
      return
    }
    this.clearTimer()

    if (this.pageId === null) {
      this.showError(true)
      return
    }

    this.isSaving = true
    const time = Date.now()
    this.sentTimes.push(time)
    try {
      await updatePage(this.pageId, {
        content: { time, blocks: this.options.getBlocks(), version: '2.28.2' },
        ...(!overwrite && { base_time: this.savedTime })
      }, { keepalive })
      this.savedTime = time
      this.sentTimes = []
      this.isSaving = false
      this.showError(false)
    } catch (error) {
      if (error instanceof ConflictError) {
        await this.resolveConflict()
        return
      }
      console.error(`Failed to save ${this.options.name}:`, error)
      this.isSaving = false
      this.showError(true)
      if (this.timer === null) this.schedule(RETRY_DELAY)
    }
  }

  private async resolveConflict(): Promise<void> {
    const isOwn = await isOwnVersion(this.pageId!, this.sentTimes)
    const keepMine = isOwn || await Modal.askKeepMine(this.options.name)
    this.isSaving = false
    if (keepMine) {
      await this.save(false, true)
    } else {
      this.clearTimer()
      this.showError(false)
      await this.options.reload()
    }
  }

  private showError(visible: boolean): void {
    const el = document.getElementById(this.options.errorElementId)
    if (el) el.hidden = !visible
  }
}
