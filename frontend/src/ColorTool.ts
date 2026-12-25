import { showColorPopup } from './colorPopup'
import { SPAN_SANITIZE, findInRange, unwrapElement } from './utils'

const COLORS = [
  { name: 'Default', value: '' },
  { name: 'Black', value: '#000000' },
  { name: 'Gray', value: '#495057' },
  { name: 'Red', value: '#e03131' },
  { name: 'Orange', value: '#fd7e14' },
  { name: 'Yellow', value: '#fab005' },
  { name: 'Green', value: '#2b8a3e' },
  { name: 'Teal', value: '#0ca678' },
  { name: 'Blue', value: '#1971c2' },
  { name: 'Indigo', value: '#4c6ef5' },
  { name: 'Purple', value: '#7048e8' },
  { name: 'Pink', value: '#d6336c' }
]

export default class ColorTool {
  private button: HTMLButtonElement | null = null

  static get isInline() {
    return true
  }

  static get sanitize() {
    return { ...SPAN_SANITIZE }
  }

  render() {
    this.button = document.createElement('button')
    this.button.type = 'button'
    this.button.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 16 16">
        <path d="M8 2L4 14h2l1-3h6l1 3h2L12 2H8zm0 3.5L9.5 9h-3L8 5.5z" fill="currentColor"/>
        <rect x="2" y="14" width="12" height="2" fill="#ff6b6b"/>
      </svg>
    `
    this.button.classList.add('ce-inline-tool')

    this.button.addEventListener('click', () => {
      showColorPopup(COLORS, color => this.applyColor(color))
    })

    return this.button
  }

  applyColor(color: string) {
    const selection = window.getSelection()
    if (!selection || selection.rangeCount === 0) return

    const range = selection.getRangeAt(0)

    if (!color) {
      findInRange(range, 'span[style*="color"]').forEach(unwrapElement)
      return
    }

    const span = document.createElement('span')
    span.style.color = color
    span.appendChild(range.extractContents())
    range.insertNode(span)

    selection.removeAllRanges()
    selection.addRange(range)
  }

  surround(_range: Range) {
  }

  checkState() {
    return false
  }

  static get title() {
    return 'Color'
  }
}
