import { API_URL, invalidatePagesCache } from './api'
import { getToken } from './auth'
import { refreshSidebar } from './sidebar'

let selectedFile: File | null = null
let importing = false

function getElements() {
  return {
    overlay: document.getElementById('notion-importer-modal')!,
    form: document.getElementById('ni-body-form')!,
    logView: document.getElementById('ni-body-log')!,
    fileInput: document.getElementById('ni-file-input') as HTMLInputElement,
    dropzone: document.getElementById('ni-dropzone')!,
    dropLabel: document.getElementById('ni-dropzone-label')!,
    importBtn: document.getElementById('ni-import-btn') as HTMLButtonElement,
    parentIdInput: document.getElementById('ni-parent-id') as HTMLInputElement,
    log: document.getElementById('ni-log')!,
    spinner: document.getElementById('ni-spinner')!,
    progressLabel: document.getElementById('ni-progress-label')!,
    doneActions: document.getElementById('ni-done-actions')!,
  }
}

function selectFile(file: File | undefined): void {
  if (!file?.name.toLowerCase().endsWith('.zip')) return
  const { dropLabel, importBtn } = getElements()
  selectedFile = file
  dropLabel.textContent = file.name
  importBtn.disabled = false
}

export function initNotionImporter(): void {
  const { overlay, fileInput, dropzone, importBtn } = getElements()

  fileInput.addEventListener('change', () => selectFile(fileInput.files?.[0]))

  dropzone.addEventListener('click', () => fileInput.click())
  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault()
    dropzone.classList.add('ni-dropzone--over')
  })
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('ni-dropzone--over'))
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault()
    dropzone.classList.remove('ni-dropzone--over')
    selectFile(e.dataTransfer?.files[0])
  })

  for (const id of ['ni-close-btn', 'ni-cancel-btn', 'ni-done-btn']) {
    document.getElementById(id)?.addEventListener('click', closeNotionImporter)
  }
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeNotionImporter()
  })

  importBtn.addEventListener('click', runNotionImport)
}

export function openNotionImporter(): void {
  const { overlay, form, logView, fileInput, dropLabel, importBtn, parentIdInput } = getElements()

  selectedFile = null
  form.style.display = ''
  logView.style.display = 'none'
  fileInput.value = ''
  parentIdInput.value = ''
  importBtn.disabled = true
  dropLabel.innerHTML = 'Drop .zip here or <u>browse</u>'

  overlay.classList.add('active')
  overlay.setAttribute('aria-hidden', 'false')
}

function closeNotionImporter(): void {
  if (importing) return
  const { overlay } = getElements()
  overlay.classList.remove('active')
  overlay.setAttribute('aria-hidden', 'true')
}

async function runNotionImport(): Promise<void> {
  if (!selectedFile || importing) return
  const { form, logView, importBtn, parentIdInput, log, spinner, progressLabel, doneActions } = getElements()

  importing = true
  importBtn.disabled = true
  form.style.display = 'none'
  logView.style.display = ''
  doneActions.style.display = 'none'
  spinner.style.display = ''
  progressLabel.textContent = 'Importing…'
  log.textContent = ''

  try {
    const token = await getToken()
    const formData = new FormData()
    formData.append('zip_file', selectedFile)
    const parentId = parentIdInput.value.trim()
    if (parentId) formData.append('parent_id', parentId)

    const response = await fetch(`${API_URL}/api/import/notion`, {
      method: 'POST',
      headers: { ...(token && { Authorization: `Bearer ${token}` }) },
      body: formData,
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(data.detail || 'Unknown error')

    progressLabel.textContent = `Done, ${data.pages_created} page(s) imported`
    log.textContent = (data.log as string[]).join('\n')
    invalidatePagesCache()
    await refreshSidebar()
  } catch (error: any) {
    console.error('Notion import failed:', error)
    progressLabel.textContent = 'Import failed'
    log.textContent = error?.message || 'Unknown error'
  } finally {
    importing = false
    spinner.style.display = 'none'
    doneActions.style.display = ''
  }
}
