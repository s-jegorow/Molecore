import { addProtocol, isSafeUrl } from './utils'

const SAVE_ICON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>'
const OPEN_ICON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>'
const REMOVE_ICON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>'

let popover: HTMLElement | null = null

export function openLink(url: string): void {
  if (isSafeUrl(url)) window.open(url, '_blank', 'noopener,noreferrer')
}

function closePopover(): void {
  popover?.remove()
  popover = null
}

function closeOnOutsideEvent(e: Event): void {
  if (!popover?.contains(e.target as Node)) closePopover()
}

function removeLink(link: HTMLAnchorElement): void {
  const parent = link.parentNode
  link.replaceWith(...link.childNodes)
  parent?.normalize()
}

function saveLink(link: HTMLAnchorElement, value: string): void {
  const url = value.trim()
  if (!url) removeLink(link)
  else if (url !== link.getAttribute('href')) link.href = addProtocol(url)
}

function createButton(title: string, icon: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.title = title
  button.innerHTML = icon
  button.addEventListener('click', () => {
    onClick()
    closePopover()
  })
  return button
}

export function showLinkPopover(link: HTMLAnchorElement): void {
  closePopover()

  const input = document.createElement('input')
  input.type = 'text'
  input.value = link.getAttribute('href') || ''
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      saveLink(link, input.value)
      closePopover()
    } else if (e.key === 'Escape') {
      closePopover()
    }
  })

  popover = document.createElement('div')
  popover.className = 'link-popover'
  popover.append(
    input,
    createButton('Save link', SAVE_ICON, () => saveLink(link, input.value)),
    createButton('Open link', OPEN_ICON, () => openLink(link.href)),
    createButton('Remove link', REMOVE_ICON, () => removeLink(link))
  )
  document.body.appendChild(popover)

  const rect = link.getBoundingClientRect()
  const left = Math.min(rect.left, window.innerWidth - popover.offsetWidth - 8)
  const top = Math.min(rect.bottom + 6, window.innerHeight - popover.offsetHeight - 8)
  popover.style.left = `${Math.max(8, left)}px`
  popover.style.top = `${top}px`
}

export function initLinkPopover(): void {
  document.addEventListener('pointerdown', closeOnOutsideEvent, true)
  document.addEventListener('keydown', closeOnOutsideEvent, true)
  document.querySelector('main')?.addEventListener('scroll', closePopover)
}
