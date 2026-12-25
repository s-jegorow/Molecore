export function videoDropZone(id: string): string {
  return `
    <label class="toolbox-drop-zone">
      <input type="file" id="${id}" accept="video/*" style="display:none">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
        <polygon points="23 7 16 12 23 17 23 7"/>
        <rect x="1" y="5" width="15" height="14" rx="2"/>
      </svg>
      <span>Drop video or click to upload</span>
    </label>
  `
}

export function progressHTML(id: string): string {
  return `
    <div id="${id}" class="toolbox-progress" style="display:none">
      <div class="toolbox-progress-bar">
        <div class="toolbox-progress-fill" style="width:0%"></div>
      </div>
      <span class="toolbox-progress-label">Loading FFmpeg…</span>
    </div>
  `
}

export function setStatus(container: HTMLElement, id: string, msg: string, type: 'info' | 'error' | 'success' = 'info') {
  const el = container.querySelector<HTMLElement>(`#${id}`)
  if (!el) return
  el.textContent = msg
  el.className = `toolbox-status toolbox-status-${type}`
  el.style.display = msg ? 'block' : 'none'
}

export function showProgress(container: HTMLElement, id: string, pct: number, label?: string) {
  const wrap = container.querySelector<HTMLElement>(`#${id}`)
  if (!wrap) return
  wrap.style.display = 'block'
  const fill = wrap.querySelector<HTMLElement>('.toolbox-progress-fill')!
  const lbl = wrap.querySelector<HTMLElement>('.toolbox-progress-label')!
  fill.style.width = pct + '%'
  if (label) lbl.textContent = label
}

export function hideProgress(container: HTMLElement, id: string) {
  const el = container.querySelector<HTMLElement>(`#${id}`)
  if (el) el.style.display = 'none'
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function downloadCanvas(canvas: HTMLCanvasElement, filename: string) {
  canvas.toBlob(blob => {
    if (blob) downloadBlob(blob, filename)
  }, 'image/png')
}
