import { saveTitle, scheduleAutoSave } from './autosave'
import { appState } from './state'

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

export function showPageTitle(title: string, color: unknown): void {
  const titleInput = document.getElementById('page-title') as HTMLTextAreaElement
  titleInput.value = title
  resizeTitle(titleInput)
  setTitleColor(titleInput, parseTitleColor(color))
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
      await saveTitle(pageId, newTitle)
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

function applyTitleColorIndicator(color: string): void {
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

export function setupTitleColorPicker(): void {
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
