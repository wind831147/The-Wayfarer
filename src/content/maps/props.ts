import type { PropKind, Pt } from './types.ts'

interface PropDef {
  /** 會阻擋移動的格子（相對 at 的位移）；空陣列代表可穿過。 */
  solid: Pt[]
  /** 渲染方式：sprite 為像素立牌，structure 為 3D 模型。 */
  render: 'sprite' | 'structure'
}

function block(w: number, d: number): Pt[] {
  const cells: Pt[] = []
  for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) cells.push([x, z])
  return cells
}

const ONE = block(1, 1)

export const PROP_DEFS: Record<PropKind, PropDef> = {
  tree: { solid: ONE, render: 'sprite' },
  pine: { solid: ONE, render: 'sprite' },
  palm: { solid: ONE, render: 'sprite' },
  rock: { solid: ONE, render: 'sprite' },
  bush: { solid: ONE, render: 'sprite' },
  sunflower: { solid: ONE, render: 'sprite' },
  pumpkin: { solid: ONE, render: 'sprite' },
  flower: { solid: [], render: 'sprite' },
  tuft: { solid: [], render: 'sprite' },
  mushroom: { solid: [], render: 'sprite' },
  house: { solid: block(4, 3), render: 'structure' },
  lighthouse: { solid: block(3, 3), render: 'structure' },
  windmill: { solid: block(3, 3), render: 'structure' },
  torii: { solid: [[-2, 0], [2, 0]], render: 'structure' },
  crystal: { solid: ONE, render: 'structure' },
  lantern: { solid: ONE, render: 'structure' },
}
