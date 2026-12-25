import { FFmpeg } from '@ffmpeg/ffmpeg'
import coreURL from '@ffmpeg/core?url'
import wasmURL from '@ffmpeg/core/wasm?url'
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
    await ffmpeg.load({ coreURL, wasmURL })
    loaded = true
  }
  return ffmpeg
}

export async function runFFmpeg(ffmpeg: FFmpeg, args: string[]): Promise<void> {
  const exitCode = await ffmpeg.exec(args)
  if (exitCode !== 0) throw new Error(`FFmpeg failed with exit code ${exitCode}`)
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

export function videoCodecArgs(ext: string): string[] {
  // vp9 is the default for webm but crashes the browser tab, vp8 works
  return ext === 'webm' ? ['-c:v', 'libvpx', '-b:v', '2M'] : []
}

export function safeExt(file: File, fallback: string): string {
  const ext = (file.name.split('.').pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '')
  return ext && ext !== file.name.toLowerCase() ? ext : fallback
}
