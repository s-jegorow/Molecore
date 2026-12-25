import { showColorPopup } from './colorPopup'
import { findInRange, unwrapElement } from './utils'

const COLORS = [
  { name: 'Remove', value: '' },
  { name: 'Yellow', value: '#ffd93d' },
  { name: 'Orange', value: '#ffb74d' },
  { name: 'Red', value: '#ff6b6b' },
  { name: 'Pink', value: '#f06292' },
  { name: 'Purple', value: '#ba68c8' },
  { name: 'Blue', value: '#64b5f6' },
  { name: 'Teal', value: '#4db6ac' },
  { name: 'Green', value: '#81c784' },
  { name: 'Gray', value: '#bdbdbd' }
]

export default class HighlightTool {
  private button: HTMLButtonElement | null = null

  static get isInline() {
    return true
  }

  static get sanitize() {
    return {
      mark: {
        style: true,
        class: true
      }
    }
  }

  render() {
    this.button = document.createElement('button')
    this.button.type = 'button'
    this.button.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 16 16">
        <path d="M3 2h10v2H3z" fill="currentColor"/>
        <path d="M4 5h8l-1 9H5z" fill="#ffd93d" stroke="currentColor" stroke-width="1"/>
        <path d="M6 14h4v2H6z" fill="currentColor"/>
      </svg>
    `
    this.button.classList.add('ce-inline-tool')

    this.button.addEventListener('click', () => {
      showColorPopup(COLORS, color => this.applyHighlight(color))
    })

    return this.button
  }

  applyHighlight(color: string) {
    const selection = window.getSelection()
    if (!selection || selection.rangeCount === 0) return

    const range = selection.getRangeAt(0)

    if (!color) {
      findInRange(range, 'mark').forEach(unwrapElement)
      return
    }

    const mark = document.createElement('mark')
    mark.style.backgroundColor = color
    mark.style.padding = '2px 0'
    mark.style.borderRadius = '2px'
    mark.style.color = '#000000'
    mark.appendChild(range.extractContents())
    range.insertNode(mark)

    selection.removeAllRanges()
    selection.addRange(range)
  }

  surround(_range: Range) {
  }

  checkState() {
    return false
  }

  static get title() {
    return 'Highlight'
  }
}
