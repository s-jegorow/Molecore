import { FFmpeg } from '@ffmpeg/ffmpeg'
import { toBlobURL } from '@ffmpeg/util'
export { fetchFile } from '@ffmpeg/util'

let ffmpeg: FFmpeg | null = null
let loaded = false
let progressCallback: ((pct: number) => void) | null = null
let held = false
const waiting: Array<() => void> = []

function acquire(): Promise<void> {
  if (!held) {
    held = true
    return Promise.resolve()
  }
  return new Promise(resolve => waiting.push(resolve))
}

export async function getFFmpeg(onProgress?: (pct: number) => void): Promise<FFmpeg> {
  await acquire()
  progressCallback = onProgress || null
  if (!ffmpeg) {
    ffmpeg = new FFmpeg()
    ffmpeg.on('progress', ({ progress }) => {
      progressCallback?.(Math.max(0, Math.min(99, Math.round(progress * 100))))
    })
  }
  if (!loaded) {
    const base = 'https://unpkg.com/@ffmpeg/core-st@0.12.6/dist/esm'
    await ffmpeg.load({
      coreURL: await toBlobURL(`${base}/ffmpeg-core.js`, 'text/javascript'),
      wasmURL: await toBlobURL(`${base}/ffmpeg-core.wasm`, 'application/wasm'),
    })
    loaded = true
  }
  return ffmpeg
}

export async function releaseFFmpeg(): Promise<void> {
  if (!held) return
  progressCallback = null
  if (ffmpeg && loaded) {
    try {
      const entries = await ffmpeg.listDir('/')
      for (const entry of entries) {
        if (!entry.isDir) await ffmpeg.deleteFile(`/${entry.name}`)
      }
    } catch (error) {
      console.error('FFmpeg cleanup failed:', error)
    }
  }
  const next = waiting.shift()
  if (next) next()
  else held = false
}

export function safeExt(file: File, fallback: string): string {
  const ext = (file.name.split('.').pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '')
  return ext && ext !== file.name.toLowerCase() ? ext : fallback
}
