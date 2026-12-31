import type { Line } from '../content/acts/index.ts'

/** 對白沒寫表情時用的那一張。 */
export const CALM = '平常'

/** 誰的哪個表情用哪張圖：public/portraits/<人>/<檔名>.png。 */
export const PORTRAITS: Record<string, Record<string, string>> = {
  yu8: { [CALM]: 'calm', 愣住: 'stunned', 認真: 'earnest' },
  mom: { [CALM]: 'calm', 低頭: 'down', 停住: 'pause' },
  yu: { [CALM]: 'calm', 認真: 'earnest', 忍痛: 'pain' },
  cheng: { [CALM]: 'calm' },
  luo: { [CALM]: 'calm' },
  bo: { [CALM]: 'calm' },
  dou: { [CALM]: 'calm' },
  ma: { [CALM]: 'calm' },
  thief: { [CALM]: 'calm' },
  // 他定案時就沒有「平常」這張：平常就是一臉得意
  ch9: { [CALM]: 'smug', 得意: 'smug', 心虛: 'guilty', 不服: 'defiant' },
}

/** 同一個人的不同年紀共用半身像。 */
const SAME: Record<string, string> = { yu13rag: 'yu', yu13: 'yu', ch13: 'cheng', cheng16: 'cheng', boPick: 'bo' }

/** 一句話用哪張圖；沒有這個人就是 null。exact 是 false 時，圖上的神情和寫的不一樣，要另外用字交代。 */
export function portraitOf({ speaker, face }: Pick<Line, 'speaker' | 'face'>): { file: string; exact: boolean } | null {
  const who = speaker === null ? '' : SAME[speaker] ?? speaker
  const faces = PORTRAITS[who]
  if (!faces) return null
  const wanted = faces[face ?? CALM]
  return { file: `${who}/${wanted ?? faces[CALM]}`, exact: !!wanted }
}

/** 圖上一點放大成幾個 CSS 像素。螢幕上一定是整數點，否則像素會大小不一。 */
export function portraitScale(width: number, height: number, density: number): number {
  const wanted = Math.max(1, Math.min(height / 330, width / 560))
  return Math.max(1, Math.round(wanted * density)) / density
}

/**
 * 對話框左邊的半身像。全部的圖一開始就載入、疊在同一個位置，換人只是換哪一張看得見，
 * 不會等圖，也不會空一格。
 */
export class PortraitView {
  private readonly images = new Map<string, HTMLImageElement>()
  private shown: HTMLImageElement | null = null

  constructor(place: HTMLElement, screen: HTMLElement) {
    for (const [who, faces] of Object.entries(PORTRAITS)) {
      for (const name of new Set(Object.values(faces))) {
        const file = `${who}/${name}`
        const image = new Image()
        image.alt = ''
        image.decoding = 'sync'
        image.draggable = false
        // 載不到就當作沒有這張圖，退回名字旁邊的小字
        image.addEventListener('error', () => { this.images.delete(file); image.remove() })
        image.src = `${import.meta.env.BASE_URL}portraits/${file}.png`
        this.images.set(file, image)
        place.append(image)
      }
    }
    new ResizeObserver(() => {
      place.parentElement!.style.setProperty('--dot', `${portraitScale(screen.clientWidth, screen.clientHeight, devicePixelRatio)}px`)
    }).observe(screen)
  }

  /** 換成這句話的人與表情。回傳有沒有圖、圖上的神情對不對得上。 */
  show(line: Pick<Line, 'speaker' | 'face'>): { any: boolean; exact: boolean } {
    const portrait = portraitOf(line)
    const image = (portrait && this.images.get(portrait.file)) ?? null
    if (image !== this.shown) {
      this.shown?.classList.remove('on')
      image?.classList.add('on')
      this.shown = image
    }
    return { any: !!image, exact: !!image && portrait!.exact }
  }
}
