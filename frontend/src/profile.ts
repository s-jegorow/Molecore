import { getToken } from './auth'
import { API_URL, getPreferences, updatePreferences, downloadExport } from './api'
import { Modal } from './Modal'
import { initNotionImporter, openNotionImporter } from './notionImport'
import { showNotepadTab, hideNotepadTab } from './notepad'
import { showToolboxTab, hideToolboxTab } from './toolbox'
import { showTimerTab, hideTimerTab } from './timer'
import { showTodoTab, hideTodoTab } from './todo'
import { showCalendarTab, hideCalendarTab } from './calendar'
import { refreshSidebar } from './sidebar'

const SIDE_TABS = [
  { chip: 'notepad-chip',  pref: 'notepad_enabled',     show: showNotepadTab,  hide: hideNotepadTab },
  { chip: 'todo-chip',     pref: 'todo_enabled',        show: showTodoTab,     hide: hideTodoTab },
  { chip: 'timer-chip',    pref: 'focus_timer_enabled', show: showTimerTab,    hide: hideTimerTab },
  { chip: 'calendar-chip', pref: 'calendar_enabled',    show: showCalendarTab, hide: hideCalendarTab },
  { chip: 'toolbox-chip',  pref: 'toolbox_enabled',     show: showToolboxTab,  hide: hideToolboxTab },
]

export function initProfileModal(): void {
  const settingsModal = document.getElementById('settings-modal')!
  settingsModal.querySelector('.modal-close')?.addEventListener('click', closeProfileModal)
  settingsModal.addEventListener('click', (e) => {
    if (e.target === settingsModal) closeProfileModal()
  })

  document.getElementById('cleanup-uploads-btn')?.addEventListener('click', handleCleanupUploads)

  const exportBtn = document.getElementById('export-btn') as HTMLButtonElement
  exportBtn.addEventListener('click', () => handleExport(exportBtn))

  initNotionImporter()
  document.getElementById('notion-importer-btn')?.addEventListener('click', () => {
    closeProfileModal()
    openNotionImporter()
  })

  SIDE_TABS.forEach(tab => {
    const chip = document.getElementById(tab.chip)!
    chip.addEventListener('click', async () => {
      const active = chip.classList.toggle('active')
      await updatePreferences({ [tab.pref]: active })
      if (active) tab.show()
      else tab.hide()
    })
  })

  const dashboardToggle = document.getElementById('dashboard-toggle') as HTMLInputElement
  dashboardToggle.addEventListener('change', async () => {
    await updatePreferences({ dashboard_enabled: dashboardToggle.checked })
    refreshSidebar()
  })

  const grainToggle = document.getElementById('grain-toggle') as HTMLInputElement
  grainToggle.addEventListener('change', async () => {
    await updatePreferences({ grain_enabled: grainToggle.checked })
    applyGrain(grainToggle.checked)
  })

  const bookmarklet = document.getElementById('clip-bookmarklet') as HTMLAnchorElement
  bookmarklet.href = `javascript:location.href='${window.location.origin}/?clip='+encodeURIComponent(location.href)`
  bookmarklet.addEventListener('click', (e) => e.preventDefault())

  getPreferences().then(prefs => {
    SIDE_TABS.forEach(tab => {
      const enabled = prefs[tab.pref] ?? false
      document.getElementById(tab.chip)!.classList.toggle('active', enabled)
      if (enabled) tab.show()
    })
    dashboardToggle.checked = prefs.dashboard_enabled ?? true
    grainToggle.checked = prefs.grain_enabled ?? false
    applyGrain(grainToggle.checked)
    applyHeaderSize(prefs.header_size ?? 'm')
    applyPageWidth(prefs.page_width ?? 'l')
  })

  document.querySelectorAll<HTMLElement>('[data-header-size]').forEach(chip => {
    chip.addEventListener('click', async () => {
      const size = chip.dataset.headerSize!
      applyHeaderSize(size)
      await updatePreferences({ header_size: size })
    })
  })

  document.querySelectorAll<HTMLElement>('[data-page-width]').forEach(chip => {
    chip.addEventListener('click', async () => {
      const width = chip.dataset.pageWidth!
      applyPageWidth(width)
      await updatePreferences({ page_width: width })
    })
  })
}

function applyHeaderSize(size: string): void {
  document.body.classList.remove('header-s', 'header-l')
  if (size !== 'm') document.body.classList.add(`header-${size}`)
  document.querySelectorAll<HTMLElement>('[data-header-size]').forEach(chip => {
    chip.classList.toggle('active', chip.dataset.headerSize === size)
  })
}

function applyPageWidth(width: string): void {
  document.body.classList.remove('width-s', 'width-m')
  if (width !== 'l') document.body.classList.add(`width-${width}`)
  document.querySelectorAll<HTMLElement>('[data-page-width]').forEach(chip => {
    chip.classList.toggle('active', chip.dataset.pageWidth === width)
  })
}

async function handleExport(button: HTMLButtonElement): Promise<void> {
  button.disabled = true
  button.textContent = 'Exporting...'
  try {
    const blob = await downloadExport()
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `molecore-export-${new Date().toISOString().slice(0, 10)}.zip`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch (error: any) {
    console.error('Export failed:', error)
    await Modal.error(error?.message || 'Export failed.')
  } finally {
    button.disabled = false
    button.textContent = 'Download'
  }
}

function applyGrain(enabled: boolean): void {
  document.body.classList.toggle('grain-enabled', enabled)
}

function closeProfileModal(): void {
  document.getElementById('settings-modal')?.classList.remove('active')
}

async function handleCleanupUploads(): Promise<void> {
  const confirmed = await Modal.confirm(
    'Are you sure you want to clean up unused files? This will permanently delete files that are no longer referenced in any page.',
    'Clean Up Files'
  )
  if (!confirmed) return

  closeProfileModal()

  try {
    const token = await getToken()
    const response = await fetch(`${API_URL}/api/cleanup-uploads`, {
      method: 'POST',
      headers: {
        ...(token && { 'Authorization': `Bearer ${token}` })
      }
    })

    if (!response.ok) {
      throw new Error('Cleanup failed')
    }

    const result = await response.json()
    await Modal.success(
      `Files deleted: ${result.deleted_count}\nSpace freed: ${result.space_freed}`,
      'Cleanup Complete'
    )
  } catch (error) {
    console.error('Cleanup error:', error)
    await Modal.error('Failed to clean up files. Please try again.')
  }
}
