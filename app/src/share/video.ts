/* The Wrapped as a video: 1080 × 1920 MP4, made on the device, nothing uploaded.

   Every screen of the player (interludes and pages) is painted in stages, in
   reading order: the headline, then the picture, then the small print; a
   guess gets answered, a redaction comes off, the shout gets quieter. Those
   stills are then put in motion on a canvas the way the player moves: stages
   fade in one after another, the camera pushes in slowly while a page holds,
   pages slide on, and an interlude flies at you onto its own page. WebCodecs
   encodes the frames (via Mediabunny, which also writes the MP4), so a minute
   of video takes well under a minute on a phone. */

import { leafPainter, makeHost, savesViaSystemSheet, type ExportMode, type ExportResult } from './export'
import { shareFiles, storeApp } from '../native'

export const VW = 1080
export const VH = 1920
const FPS = 30
/* the page's own colour fills the whole 9:16 frame, like any phone video; the
   page sits on it as large as it goes while its masthead and colophon stay
   clear of the edges (a phone's own bars cover the very top and bottom) */
const LW = 1000
const LX = (VW - LW) / 2

export interface VideoScreen { html: string; int: boolean; leaf: number }

/** Whether this device can make the video at all (WebCodecs + H.264 at 1080p). */
export async function canMakeVideo(): Promise<boolean> {
  if (typeof VideoEncoder === 'undefined') return false
  try {
    const { canEncodeVideo } = await import('mediabunny')
    return await canEncodeVideo('avc', { width: VW, height: VH })
  } catch {
    return false
  }
}

/* ── stages ────────────────────────────────────────────────────── */

const DECOR = '.wa-mast, .patch-wrap, .wa-colo, .wi-rain, .wi-ambient, .wi-steam'
/* containers whose children arrive one at a time */
const ONE_BY_ONE = '.wi-chat, .wi-notifs, .wi-pack, .wi-set, .wi-type'

function parts(root: HTMLElement): HTMLElement[] {
  let kids = [...root.children].filter((c) => !c.matches(DECOR)) as HTMLElement[]
  while (kids.length === 1 && kids[0].children.length > 1 && !kids[0].matches('.wi')) kids = [...kids[0].children] as HTMLElement[]
  return kids
}

/** The steps a screen builds in. Step 0 is applied first; each step adds to the last. */
function stagesOf(wa: HTMLElement): (() => void)[] {
  const hide = (el: HTMLElement) => { el.style.visibility = 'hidden' }
  const show = (el: HTMLElement) => { el.style.visibility = '' }
  const wi = wa.querySelector<HTMLElement>('.wi')
  const groups: HTMLElement[][] = []
  if (wi) {
    for (const p of parts(wi)) {
      /* a thread, a stack, a set-up: the container first, then each of its children */
      const list = p.matches(ONE_BY_ONE) ? p : p.querySelector<HTMLElement>(ONE_BY_ONE)
      if (list !== p) groups.push([p])
      if (list) for (const c of list.children) groups.push([c as HTMLElement])
    }
    /* a video opens on a finished picture: the first two beats land together */
    if (groups.length > 2) groups.splice(0, 2, [...groups[0], ...groups[1]])
  } else {
    const kids = parts(wa)
    /* reading order, in at most three beats: the headline, the picture, the rest */
    if (kids.length <= 3) for (const k of kids) groups.push([k])
    else groups.push([kids[0]], kids.slice(1, Math.ceil(kids.length / 2)), kids.slice(Math.ceil(kids.length / 2)))
  }
  const steps: (() => void)[] = groups.map((g, i) => {
    if (i) for (const el of g) hide(el)
    return () => g.forEach(show)
  })
  /* the trick each interlude plays, played */
  const q = (s: string) => wa.querySelector<HTMLElement>(s)
  if (q('.wi-opts')) steps.push(() => {
    wi!.classList.add('is-answered')
    const right = q('.wi-opt[data-ok="1"]')
    right?.classList.add('is-right', 'is-answer')
    const v = q('.wi-verdict')
    if (v) v.textContent = v.dataset.yes ?? ''
  })
  if (q('.wi-drum')) steps.push(() => { q('.wi-drum')!.classList.add('is-done'); q('.wi-hold-l')!.style.visibility = 'hidden' })
  if (q('.wi-frame')) steps.push(() => { q('.wi-frame')!.style.rotate = '0deg' })
  if (q('.wi-bar')) steps.push(() => wa.querySelectorAll('.wi-bar').forEach((b) => b.classList.add('wv-off')))
  if (q('.wi-loud')) steps.push(() => { q('.wi-loud')!.style.setProperty('--v', '3'); wi!.classList.add('is-quiet') })
  return steps
}

/* ── timing ────────────────────────────────────────────────────── */

/* paced to be read, not skimmed: a page holds long enough to read it through
   once the last piece has landed */
const FADE = 0.3
const DUR_PAGE = 3.4
const DUR_INT = 2.2
const MOVE = 0.55
const END = 2
/* the shortest gap between two pieces landing, and the reading time after the last */
const GAP = 0.4
const READ_PAGE = 2.1
const READ_INT = 1.3

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const easeIn = (t: number) => t * t * t

interface Shot { stages: ImageBitmap[]; times: number[]; ground: string; dur: number; int: boolean; leaf: number }

/* the stages land in the first part of a screen's time, the rest is for reading */
function plan(n: number, int: boolean): { times: number[]; dur: number } {
  const dur = int ? DUR_INT : DUR_PAGE
  const span = dur - (int ? READ_INT : READ_PAGE)
  const gap = n > 1 ? Math.max(GAP, span / (n - 1)) : 0
  return { times: Array.from({ length: n }, (_, i) => i * gap), dur: Math.max(dur, (n - 1) * gap + (int ? READ_INT : READ_PAGE)) }
}

/* ── the run ───────────────────────────────────────────────────── */

export async function makeWrappedVideo(screens: VideoScreen[], onProgress: (p: number) => void, signal?: AbortSignal): Promise<Blob> {
  const { Output, Mp4OutputFormat, BufferTarget, CanvasSource, QUALITY_HIGH } = await import('mediabunny')
  const host = makeHost()
  host.style.width = '688px'
  host.innerHTML = screens.map((s) => `<div class="wv-leaf">${s.html}</div>`).join('')
  const leaves = [...host.querySelectorAll<HTMLElement>('.wv-leaf > .wa')]
  /* painted through a bare wrapper the leaf's own size: the rasterizer lays
     its paper under whatever it is handed, which would cover the leaf's ground */
  const frames = leaves.map((l) => l.parentElement!)
  try {
    const steps = leaves.map(stagesOf)
    const timing = steps.map((st, k) => plan(st.length, screens[k].int))
    const total = timing.reduce((s, t) => s + t.dur, 0) + MOVE * (screens.length - 1) + END
    const grounds = leaves.map((l) => getComputedStyle(l).backgroundColor)
    for (const f of frames) f.style.cssText = 'width:688px;display:block'
    const paint = await leafPainter(frames, LW)
    const scratch = document.createElement('canvas')
    const leafH = Math.round((leaves[0].offsetHeight * LW) / leaves[0].offsetWidth)
    const LY = Math.round((VH - leafH) / 2)

    /* paint one screen's stages, on demand, and let go of the ones behind */
    const shots = new Map<number, Shot>()
    const shot = async (k: number): Promise<Shot> => {
      const have = shots.get(k)
      if (have) return have
      const stages: ImageBitmap[] = []
      for (const apply of steps[k]) {
        if (signal?.aborted) throw new DOMException('Stopped', 'AbortError')
        apply()
        await paint(frames[k], scratch)
        stages.push(await createImageBitmap(scratch))
      }
      const s = { stages, times: timing[k].times, ground: grounds[k], dur: timing[k].dur, int: screens[k].int, leaf: screens[k].leaf }
      shots.set(k, s)
      for (const [j, old] of shots) if (j < k - 1) { old.stages.forEach((b) => b.close()); shots.delete(j) }
      return s
    }

    const canvas = document.createElement('canvas')
    canvas.width = VW
    canvas.height = VH
    const g = canvas.getContext('2d')!
    const target = new BufferTarget()
    const out = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target })
    const src = new CanvasSource(canvas, { codec: 'avc', bitrate: QUALITY_HIGH, keyFrameInterval: 2 })
    out.addVideoTrack(src, { frameRate: FPS })
    await out.start()

    /* one screen, at local time u, placed by x (px), scale and alpha */
    const draw = (s: Shot, u: number, x: number, scale: number, alpha: number) => {
      g.save()
      g.globalAlpha = alpha
      g.translate(VW / 2 + x, VH / 2)
      /* the slow push while a page holds; it carries on through the move out.
         Small, because the page fills the frame and its margins are all there is */
      const push = 1 + 0.02 * Math.min(1, u / s.dur)
      g.scale(scale * push, scale * push)
      g.translate(-VW / 2, -VH / 2)
      g.fillStyle = s.ground
      g.fillRect(-VW, -VH, VW * 3, VH * 3)
      let i = 0
      while (i + 1 < s.times.length && u >= s.times[i + 1]) i++
      g.drawImage(s.stages[i], LX, LY, LW, leafH)
      const next = s.stages[i + 1]
      if (next) {
        const f = (u - (s.times[i + 1] - FADE)) / FADE
        if (f > 0) { g.globalAlpha = alpha * Math.min(1, f); g.drawImage(next, LX, LY, LW, leafH) }
      }
      g.restore()
    }

    let frame = 0
    const emit = async () => {
      await src.add(frame / FPS, 1 / FPS)
      frame++
      if (frame % 10 === 0) onProgress(Math.min(0.99, frame / FPS / total))
    }

    for (let k = 0; k < screens.length; k++) {
      const s = await shot(k)
      /* the hold: stages land one after another */
      for (let u = 0; u < s.dur; u += 1 / FPS) {
        draw(s, u, 0, 1, 1)
        await emit()
      }
      if (k === screens.length - 1) {
        for (let u = 0; u < END; u += 1 / FPS) { draw(s, s.dur + u, 0, 1, 1); await emit() }
        break
      }
      /* the move to the next screen */
      const n = await shot(k + 1)
      const reveal = s.int && !n.int && s.leaf === n.leaf
      for (let u = 0; u < MOVE; u += 1 / FPS) {
        const p = u / MOVE
        g.clearRect(0, 0, VW, VH)
        if (reveal) {
          const e = ease(p)
          draw(n, 0, 0, 0.92 + 0.08 * e, 1)
          draw(s, s.dur, 0, 1 + 0.6 * easeIn(p), 1 - easeIn(p))
        } else {
          const e = ease(p)
          draw(s, s.dur, -VW * e, 1, 1)
          draw(n, 0, VW * (1 - e), 1, 1)
        }
        await emit()
      }
    }

    await out.finalize()
    for (const s of shots.values()) s.stages.forEach((b) => b.close())
    onProgress(1)
    return new Blob([target.buffer!], { type: 'video/mp4' })
  } finally {
    host.remove()
  }
}

/* ── out of the app ────────────────────────────────────────────── */

/** Share or save the finished video, the same ways the images go. The store
    apps' straight-to-Photos route takes images only, so there a video goes
    through the system sheet, where Save Video is one tap. */
export async function sendVideo(blob: Blob, baseName: string, mode: ExportMode): Promise<ExportResult> {
  const file = new File([blob], `${baseName}.mp4`, { type: 'video/mp4' })
  if (storeApp) {
    const ok = await shareFiles([file], baseName)
    return { ok, method: ok ? (mode === 'share' ? 'share' : 'save') : 'none', pages: 1 }
  }
  if (mode === 'share' || savesViaSystemSheet()) {
    if (!navigator.canShare?.({ files: [file] })) return { ok: false, method: 'none', pages: 1 }
    try {
      await navigator.share({ files: [file], title: baseName })
      return { ok: true, method: mode === 'share' ? 'share' : 'save', pages: 1 }
    } catch {
      return { ok: false, method: 'none', pages: 1 }
    }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
  return { ok: true, method: 'download', pages: 1 }
}
