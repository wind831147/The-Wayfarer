import * as THREE from 'three'

export interface Clip { cols: number[]; ms: number[]; loop: boolean }
/** 一張圖集：每格多大、腳底中央在哪、哪個方向在第幾列、每個動作用哪幾欄。 */
export interface Atlas {
  cell: [w: number, h: number]
  anchor: [x: number, y: number]
  rows: Record<string, number>
  clips: Record<string, Clip>
  /** 提燈的人：每個方向、每一欄，燈籠頂端中央在單格裡的位置。 */
  lamp?: Record<string, [x: number, y: number][]>
  texture: THREE.Texture
}

const url = (path: string) => `${import.meta.env.BASE_URL}${path}`
const loaded = new Map<string, { atlas: Atlas | null }>()
const textures = new Map<string, THREE.Texture>()

/** public/ 裡的一張像素圖。載入前是空的，載完自己出現。 */
export function pixelTexture(path: string): THREE.Texture {
  let tex = textures.get(path)
  if (!tex) {
    tex = new THREE.TextureLoader().load(url(path))
    tex.colorSpace = THREE.SRGBColorSpace
    tex.magFilter = THREE.NearestFilter
    tex.minFilter = THREE.LinearMipmapLinearFilter
    textures.set(path, tex)
  }
  return tex
}

/** 開始載入一張圖集，同一張只載一次。載好之前 atlas 是 null，畫的人先不要畫。 */
export function loadAtlas(name: string): { atlas: Atlas | null } {
  const known = loaded.get(name)
  if (known) return known
  const slot: { atlas: Atlas | null } = { atlas: null }
  loaded.set(name, slot)
  const path = `characters/${name}`
  Promise.all([fetch(url(`${path}.json`)).then((r) => r.json() as Promise<Omit<Atlas, 'texture'>>), new THREE.ImageLoader().loadAsync(url(`${path}.png`))]).then(([data, image]) => {
    const texture = new THREE.Texture(image)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.magFilter = THREE.NearestFilter
    texture.minFilter = THREE.LinearMipmapLinearFilter
    slot.atlas = { ...data, texture }
  }, () => { loaded.delete(name) })
  return slot
}
