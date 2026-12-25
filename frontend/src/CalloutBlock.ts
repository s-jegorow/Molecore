import { appState } from './state'
import { BLOCK_COLORS, uid } from './utils'

const CALLOUT_COLOR_ORDER = ['black', 'blue', 'red', 'orange', 'green', 'purple', 'pink', 'lightgray']

const DEFAULT_COLOR = 'black'

export default class CalloutBlock {
  private api: any
  private block: any
  private data: { fk: string; items: number; color: string }
  private wrapper: HTMLElement | null = null
  private isNew: boolean

  static get toolbox() {
    return {
      title: 'Callout',
      icon: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3" stroke="currentColor" stroke-width="2"/><path stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M7 8h10M7 12h6"/></svg>',
    }
  }

  static get enableLineBreaks() { return false }
  static get isReadOnlySupported() { return true }

  constructor({ data, api, block }: any) {
    this.api = api
    this.block = block
    this.isNew = !data?.fk
    const isCopy = !this.isNew && getCalloutHeader(data.fk) !== null
    this.data = {
      fk:    this.isNew || isCopy ? uid('callout') : data.fk,
      items: data?.items ?? (this.isNew ? 1 : 0),
      color: data?.color || DEFAULT_COLOR,
    }
  }

  render(): HTMLElement {
    this.wrapper = document.createElement('div')
    this.wrapper.classList.add('callout-block-header')
    this.wrapper.contentEditable = 'false'

    this.wrapper.setAttribute('data-callout-fk', this.data.fk)
    this.wrapper.setAttribute('data-callout-items', String(this.data.items))
    this.wrapper.setAttribute('data-callout-color', this.data.color)

    this.applyColor()

    this.wrapper.innerHTML = ''

    return this.wrapper
  }

  rendered() {
    if (!this.isNew) return
    this.isNew = false

    setTimeout(() => {
      const index = this.api.blocks.getBlockIndex(this.block.id)
      this.api.blocks.insert('paragraph', {}, undefined, index + 1, true)
      this.api.caret.setToBlock(index + 1)
    }, 0)
  }

  async save(): Promise<{ fk: string; items: number; color: string }> {
    const items = this.wrapper
      ? parseInt(this.wrapper.getAttribute('data-callout-items') || '0', 10)
      : this.data.items
    return {
      fk: this.data.fk,
      items: items - await this.countUnsavedMembers(items),
      color: this.data.color,
    }
  }

  private async countUnsavedMembers(items: number): Promise<number> {
    const members: HTMLElement[] = []
    let next = this.block.holder.nextElementSibling
    while (next && members.length < items) {
      members.push(next)
      next = next.nextElementSibling
    }

    // editorjs drops empty headings on save, so don't count them
    let unsaved = 0
    for (const member of members) {
      const block = this.api.blocks.getBlockByElement(member)
      const saved = await block?.save()
      if (saved && !(await block.validate(saved.data))) unsaved++
    }
    return unsaved
  }

  static validate(data: any): boolean {
    return !!data.fk
  }

  renderSettings(): HTMLElement {
    const wrapper = document.createElement('div')
    wrapper.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;padding:8px;'

    CALLOUT_COLOR_ORDER.forEach(name => {
      const colors = BLOCK_COLORS[name]
      const btn = document.createElement('button')
      btn.style.cssText = `
        width:28px;height:28px;border-radius:4px;
        border:2px solid ${colors.border};background:${colors.bg};
        cursor:pointer;transition:transform .1s ease;
      `
      btn.title = name.charAt(0).toUpperCase() + name.slice(1)
      if (this.data.color === name) {
        btn.style.transform = 'scale(1.15)'
        btn.style.boxShadow = '0 0 0 2px rgba(33,150,243,.3)'
      }
      btn.addEventListener('pointerdown', (e: Event) => {
        e.preventDefault()
        this.data.color = name
        this.applyColor()
        if (this.wrapper) {
          this.wrapper.setAttribute('data-callout-color', name)
        }
        setTimeout(() => applyCalloutForeignKeys(), 50)
        wrapper.querySelectorAll('button').forEach(b => {
          ;(b as HTMLElement).style.transform = ''
          ;(b as HTMLElement).style.boxShadow = ''
        })
        btn.style.transform = 'scale(1.15)'
        btn.style.boxShadow = '0 0 0 2px rgba(33,150,243,.3)'
      }, true)
      wrapper.appendChild(btn)
    })

    return wrapper
  }

  static get sanitize() { return {} }

  private applyColor() {
    if (!this.wrapper) return
    const c = BLOCK_COLORS[this.data.color] || BLOCK_COLORS[DEFAULT_COLOR]
    this.wrapper.style.background = c.bg
    this.wrapper.style.color = c.text
  }
}

const headerPositions = new Map<string, number>()
let fixingHeaderFk: string | null = null
let draggedBlock: Element | null = null
let draggedFromIdx = -1
let droppedOnEdge = false
let pasteSpot: { before: Element | null; after: Element | null; path: string } | null = null
const knownBlocks = new WeakSet<Element>()

function pathOf(el: Element | null | undefined): string[] {
  const path = el?.getAttribute('data-callout-path')
  return path ? path.split(' ') : []
}

function isInCallout(el: Element | null | undefined, fk: string): boolean {
  return pathOf(el).includes(fk)
}

function headerFkOf(el: Element | null | undefined): string | null {
  return el?.querySelector('.callout-block-header')?.getAttribute('data-callout-fk') || null
}

export function getCalloutMembers(blockEl: Element): Element[] {
  const fk = headerFkOf(blockEl)
  if (!fk) return []
  return Array.from(document.querySelectorAll('.ce-block')).filter(b => isInCallout(b, fk))
}

function getHeaderIdx(fk: string): number {
  const blocks = Array.from(document.querySelectorAll('.ce-block'))
  return blocks.findIndex(b => headerFkOf(b) === fk)
}

function getNextChildToMove(fk: string, currentHeaderIdx: number, movedDown: boolean): number {
  const blocks = Array.from(document.querySelectorAll('.ce-block'))
  const children: number[] = []
  blocks.forEach((b, i) => {
    if (i !== currentHeaderIdx && isInCallout(b, fk)) {
      children.push(i)
    }
  })

  if (children.every((ci, i) => ci === currentHeaderIdx + 1 + i)) return -1

  if (movedDown) {
    const childrenAbove = children.filter(ci => ci < currentHeaderIdx)
    return childrenAbove.length > 0 ? childrenAbove[childrenAbove.length - 1] : -1
  } else {
    for (let i = children.length - 1; i >= 0; i--) {
      if (children[i] !== currentHeaderIdx + 1 + i) return children[i]
    }
    return -1
  }
}

function adoptDropPosition(blocks: Element[], dragged: Element) {
  const fk = headerFkOf(dragged)
  const group = fk ? blocks.filter(b => b === dragged || isInCallout(b, fk)) : [dragged]
  const first = blocks.indexOf(group[0])
  const last = blocks.indexOf(group[group.length - 1])

  const before = blocks[first - 1]
  const beforeFk = headerFkOf(before)
  const insideBefore = beforeFk ? [...pathOf(before), beforeFk] : pathOf(before)
  const insideAfter = pathOf(blocks[last + 1])
  let newAncestors: string[] = []
  while (
    newAncestors.length < Math.min(insideBefore.length, insideAfter.length) &&
    insideBefore[newAncestors.length] === insideAfter[newAncestors.length]
  ) {
    newAncestors.push(insideBefore[newAncestors.length])
  }

  const movedDown = blocks.indexOf(dragged) > draggedFromIdx
  if (movedDown && !droppedOnEdge) newAncestors = insideBefore

  const oldAncestorCount = pathOf(dragged).length
  group.forEach(el => {
    const path = [...newAncestors, ...pathOf(el).slice(oldAncestorCount)]
    if (path.length > 0) el.setAttribute('data-callout-path', path.join(' '))
    else el.removeAttribute('data-callout-path')
  })
}

function adoptPastedBlocks() {
  if (!pasteSpot) return
  let block = pasteSpot.before?.nextElementSibling
  while (block && block !== pasteSpot.after) {
    if (!knownBlocks.has(block)) block.setAttribute('data-callout-path', pasteSpot.path)
    block = block.nextElementSibling
  }
}

function countReplacedBlocks(blocks: Element[], headerIdx: number, items: number, storedItems: number): number {
  // unknown blocks in a member's place replaced it (like / or convert), so they stay in the callout
  let limit = storedItems
  while (items < limit) {
    const next = blocks[headerIdx + items + 1]
    if (!next || knownBlocks.has(next)) break
    const nestedItems = next.querySelector('.callout-block-header')?.getAttribute('data-callout-items')
    limit += parseInt(nestedItems || '0', 10)
    items++
  }
  return items
}

export function applyCalloutForeignKeys(): boolean {
  try {
    let blockArray = Array.from(document.querySelectorAll('.ce-block'))

    // editorjs only moves the dragged block, so we drag the callout children along ourselves
    const editor = appState.editor
    if (!fixingHeaderFk && editor) {
      for (let idx = 0; idx < blockArray.length; idx++) {
        const fk = headerFkOf(blockArray[idx])
        if (!fk) continue

        const prevIdx = headerPositions.get(fk)
        headerPositions.set(fk, idx)

        if (prevIdx === undefined || prevIdx === idx) continue
        if (draggedBlock && draggedBlock !== blockArray[idx]) continue

        const movedDown = idx > prevIdx

        let moveCount = 0
        for (let attempt = 0; attempt < 50; attempt++) {
          const hIdx = getHeaderIdx(fk)
          if (hIdx < 0) break
          const childIdx = getNextChildToMove(fk, hIdx, movedDown)
          if (childIdx < 0) break
          editor.blocks.move(childIdx < hIdx ? hIdx : hIdx + 1, childIdx)
          moveCount++
        }

        const finalIdx = getHeaderIdx(fk)
        if (finalIdx >= 0) headerPositions.set(fk, finalIdx)

        if (moveCount > 0) {
          fixingHeaderFk = fk
          setTimeout(() => { fixingHeaderFk = null }, 500)
          blockArray = Array.from(document.querySelectorAll('.ce-block'))
          break
        }
        // moveCount 0 = header just shifted because something got inserted above, no real drag
      }
    }

    if (draggedBlock && blockArray.includes(draggedBlock) && blockArray.indexOf(draggedBlock) !== draggedFromIdx) {
      adoptDropPosition(blockArray, draggedBlock)
      draggedBlock = null
    }

    adoptPastedBlocks()

    blockArray.forEach((block, idx) => {
      const header = block.querySelector('.callout-block-header') as HTMLElement
      if (!header) return
      const fk = header.getAttribute('data-callout-fk')
      if (!fk || !header.hasAttribute('data-callout-marked')) return
      const storedItems = parseInt(header.getAttribute('data-callout-items') || '0', 10)
      let newItems = 0
      for (let i = idx + 1; i < blockArray.length; i++) {
        if (isInCallout(blockArray[i], fk)) newItems = i - idx
      }
      newItems = countReplacedBlocks(blockArray, idx, newItems, storedItems)
      if (newItems !== storedItems) setCalloutItems(header, newItems)
    })

    blockArray.forEach(block => {
      block.removeAttribute('data-callout-fk')
      block.removeAttribute('data-callout-color')
      block.removeAttribute('data-callout-path')
      block.removeAttribute('data-callout-parent-color')
      block.removeAttribute('data-callout-last')
    })

    let applied = false
    blockArray.forEach((block, idx) => {
      const header = block.querySelector('.callout-block-header') as HTMLElement
      if (!header) return
      const fk = header.getAttribute('data-callout-fk')
      const items = parseInt(header.getAttribute('data-callout-items') || '0', 10)
      const color = header.getAttribute('data-callout-color') || 'black'
      if (!fk) return
      header.setAttribute('data-callout-marked', '')
      for (let i = 1; i <= items; i++) {
        const child = blockArray[idx + i] as HTMLElement | undefined
        if (!child) break
        const outerColor = child.getAttribute('data-callout-color')
        if (outerColor) child.setAttribute('data-callout-parent-color', outerColor)
        const outerPath = child.getAttribute('data-callout-path')
        child.setAttribute('data-callout-path', outerPath ? `${outerPath} ${fk}` : fk)
        child.setAttribute('data-callout-fk', fk)
        child.setAttribute('data-callout-color', color)
        applied = true
      }
    })

    blockArray.forEach((block, idx) => {
      const fk = block.getAttribute('data-callout-fk')
      if (fk && !isInCallout(blockArray[idx + 1], fk)) {
        block.setAttribute('data-callout-last', '')
      }
    })

    blockArray.forEach(block => knownBlocks.add(block))

    return applied
  } catch (e) {
    console.error('applyCalloutForeignKeys error:', e)
    return false
  }
}

function handleDragStart(event: DragEvent) {
  const target = event.target as HTMLElement
  if (!target.closest?.('.codex-editor')) return
  const blocks = Array.from(document.querySelectorAll('.ce-block'))
  const currentIdx = appState.editor?.blocks.getCurrentBlockIndex() ?? -1
  const block = target.closest('.ce-block') || blocks[currentIdx]
  if (!block) return

  const previous = block.previousElementSibling
  const header = previous?.querySelector('.callout-block-header')
  const isOnlyLine = header?.getAttribute('data-callout-items') === '1' && !headerFkOf(block)
  draggedBlock = isOnlyLine ? previous! : block
  draggedFromIdx = blocks.indexOf(draggedBlock)
  if (appState.dragDrop) appState.dragDrop.startBlock = draggedFromIdx
}

function handleDrop(event: DragEvent) {
  const block = (event.target as HTMLElement).closest?.('.ce-block')
  droppedOnEdge = !!block && event.clientY > block.getBoundingClientRect().bottom - 16
}

function handleDragEnd() {
  setTimeout(() => { draggedBlock = null }, 1000)
}

const ENTER_BLOCK_TYPES = ['paragraph', 'header']

function getCalloutHeader(fk: string): HTMLElement | null {
  return document.querySelector(`.callout-block-header[data-callout-fk="${CSS.escape(fk)}"]`)
}

function setCalloutItems(header: HTMLElement, items: number) {
  header.setAttribute('data-callout-items', String(items))
  const headerBlock = header.closest('.ce-block') as HTMLElement | null
  if (headerBlock) {
    appState.editor?.blocks.getBlockByElement(headerBlock)?.dispatchChange()
  }
}

function handleCalloutEnter(event: KeyboardEvent) {
  if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return

  const editor = appState.editor
  const block = (event.target as HTMLElement).closest('.ce-block') as HTMLElement | null
  if (!editor || !block) return

  const fk = block.getAttribute('data-callout-fk')
  if (!fk) return

  const header = getCalloutHeader(fk)
  if (!header) return

  const nextBlock = block.nextElementSibling as HTMLElement | null
  if (isInCallout(nextBlock, fk)) return

  const blockType = editor.blocks.getBlockByElement(block)?.name || ''
  const path = block.getAttribute('data-callout-path') || fk
  const parentPath = path.split(' ').slice(0, -1).join(' ')
  const items = parseInt(header.getAttribute('data-callout-items') || '0', 10)
  const isEmpty = ENTER_BLOCK_TYPES.includes(blockType) && (block.textContent || '').trim() === ''

  if (isEmpty && items > 1) {
    event.preventDefault()
    event.stopPropagation()
    block.setAttribute('data-callout-path', parentPath)
    setCalloutItems(header, items - 1)
    applyCalloutForeignKeys()
    return
  }

  const insertedPath = isEmpty ? parentPath : path
  if (!insertedPath) return

  setTimeout(() => {
    const insertedBlock = block.nextElementSibling as HTMLElement | null
    if (!insertedBlock || insertedBlock === nextBlock) return
    insertedBlock.setAttribute('data-callout-path', insertedPath)
    applyCalloutForeignKeys()
  }, 20)
}

function handleCalloutPaste(event: ClipboardEvent) {
  const block = (event.target as HTMLElement).closest('.ce-block')
  const path = block?.getAttribute('data-callout-path')
  if (!block || !path) return

  pasteSpot = { before: block.previousElementSibling, after: block.nextElementSibling, path }
  setTimeout(() => { pasteSpot = null }, 1000)
}

let keydownTarget: Element | null = null

let observer: MutationObserver | null = null
let debounceTimer: ReturnType<typeof setTimeout> | null = null

export function initCalloutObserver() {
  if (observer) {
    observer.disconnect()
    observer = null
  }

  headerPositions.clear()
  fixingHeaderFk = null

  const redactor = document.querySelector('.codex-editor__redactor')
  if (!redactor) {
    setTimeout(initCalloutObserver, 200)
    return
  }

  observer = new MutationObserver(() => {
    if (debounceTimer) clearTimeout(debounceTimer)
    debounceTimer = setTimeout(() => {
      applyCalloutForeignKeys()
    }, 80)
  })

  observer.observe(redactor, { childList: true, subtree: true })

  document.removeEventListener('dragstart', handleDragStart)
  document.removeEventListener('drop', handleDrop, true)
  document.removeEventListener('dragend', handleDragEnd, true)
  document.addEventListener('dragstart', handleDragStart)
  document.addEventListener('drop', handleDrop, true)
  document.addEventListener('dragend', handleDragEnd, true)

  if (keydownTarget !== redactor) {
    keydownTarget?.removeEventListener('keydown', handleCalloutEnter as EventListener, true)
    keydownTarget?.removeEventListener('paste', handleCalloutPaste as EventListener, true)
    redactor.addEventListener('keydown', handleCalloutEnter as EventListener, true)
    redactor.addEventListener('paste', handleCalloutPaste as EventListener, true)
    keydownTarget = redactor
  }

  applyCalloutForeignKeys()

  // render() sometimes resolves before the dom is ready, so retry a few times
  setTimeout(() => applyCalloutForeignKeys(), 300)
  setTimeout(() => applyCalloutForeignKeys(), 800)
  setTimeout(() => applyCalloutForeignKeys(), 1500)
}
