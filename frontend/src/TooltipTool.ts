import { SPAN_SANITIZE } from './utils'

export default class TooltipTool {
  private api: any
  private button: HTMLButtonElement | null = null
  private input: HTMLInputElement | null = null
  private range: Range | null = null
  private tooltipEl: HTMLElement | null = null
  private tag: string = 'SPAN'
  private class: string = 'cdx-tooltip'

  static get isInline() {
    return true
  }

  static get sanitize() {
    return { ...SPAN_SANITIZE }
  }

  static get title() {
    return 'Tooltip'
  }

  constructor({ api }: any) {
    this.api = api
  }

  render() {
    this.button = document.createElement('button')
    this.button.type = 'button'
    this.button.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>'
    this.button.classList.add(this.api.styles.inlineToolButton)
    return this.button
  }

  renderActions() {
    const wrapper = document.createElement('div')
    wrapper.classList.add('tooltip-tool-actions')

    const input = document.createElement('input')
    input.type = 'text'
    input.placeholder = 'Tooltip text...'
    input.classList.add('tooltip-tool-input')

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        this.applyTooltip(input.value)
      }
    })

    const applyBtn = document.createElement('button')
    applyBtn.type = 'button'
    applyBtn.textContent = '✓'
    applyBtn.classList.add('tooltip-tool-apply')
    applyBtn.addEventListener('click', () => this.applyTooltip(input.value))

    wrapper.appendChild(input)
    wrapper.appendChild(applyBtn)

    this.input = input
    return wrapper
  }

  surround() {
    if (this.tooltipEl) {
      this.unwrap(this.tooltipEl)
      this.api.inlineToolbar.close()
    } else {
      setTimeout(() => this.input?.focus(), 50)
    }
  }

  private applyTooltip(text: string) {
    if (!text.trim() || !this.range) return

    if (this.tooltipEl) {
      this.tooltipEl.dataset.tooltip = text.trim()
    } else {
      const span = document.createElement(this.tag)
      span.classList.add(this.class)
      span.dataset.tooltip = text.trim()
      span.appendChild(this.range.extractContents())
      this.range.insertNode(span)
    }

    this.api.inlineToolbar.close()
  }

  checkState(selection: Selection) {
    this.tooltipEl = this.api.selection.findParentTag(this.tag, this.class)
    this.range = selection.rangeCount > 0 ? selection.getRangeAt(0).cloneRange() : null
    this.button?.classList.toggle(this.api.styles.inlineToolButtonActive, !!this.tooltipEl)
    if (this.input) this.input.value = this.tooltipEl?.dataset.tooltip || ''
    return !!this.tooltipEl
  }

  private unwrap(el: HTMLElement) {
    const parent = el.parentNode
    if (!parent) return

    while (el.firstChild) {
      parent.insertBefore(el.firstChild, el)
    }
    parent.removeChild(el)
  }
}
