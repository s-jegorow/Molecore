export type PopupColor = {
  name: string
  value: string
}

let popup: HTMLElement | null = null

function closeColorPopup(): void {
  popup?.remove()
  popup = null
  document.removeEventListener('click', closeOnOutsideClick)
}

function closeOnOutsideClick(e: MouseEvent): void {
  if (!popup?.contains(e.target as Node)) closeColorPopup()
}

export function showColorPopup(colors: PopupColor[], onSelect: (color: string) => void): void {
  const selection = window.getSelection()
  if (!selection || selection.rangeCount === 0) return

  const range = selection.getRangeAt(0)
  if (!range.toString()) return

  closeColorPopup()
  popup = document.createElement('div')
  popup.className = 'color-popup'

  colors.forEach(({ name, value }) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'color-popup-btn'
    button.title = name
    if (value) {
      button.style.background = value
      button.style.borderColor = value
    } else {
      button.textContent = '×'
    }

    button.addEventListener('click', () => {
      onSelect(value)
      closeColorPopup()
    })
    popup!.appendChild(button)
  })

  const rect = range.getBoundingClientRect()
  popup.style.top = `${rect.bottom + window.scrollY + 5}px`
  popup.style.left = `${rect.left + window.scrollX}px`
  document.body.appendChild(popup)

  setTimeout(() => document.addEventListener('click', closeOnOutsideClick), 100)
}
