import * as THREE from 'three'

/** 全專案統一的像素密度：1 格 = 24 像素。改這裡會影響所有貼圖。 */
export const PPU = 24

export function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return [canvas, canvas.getContext('2d')!]
}

export function toTexture(canvas: HTMLCanvasElement, repeat = false): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.magFilter = THREE.NearestFilter // 近看保持硬邊像素
  tex.minFilter = THREE.LinearMipmapLinearFilter // 遠看避免閃爍
  tex.anisotropy = 4
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  return tex
}
