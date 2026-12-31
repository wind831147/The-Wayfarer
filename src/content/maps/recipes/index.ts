import type { MapRecipe } from '../types.ts'
import { autumn } from './autumn.ts'
import { spring } from './spring.ts'
import { summer } from './summer.ts'
import { winter } from './winter.ts'
import { wulingBamboo } from './wuling-bamboo.ts'
import { wulingTown } from './wuling-town.ts'

export const MAPS: Record<string, MapRecipe> = { 'wuling-town': wulingTown, 'wuling-bamboo': wulingBamboo, spring, summer, autumn, winter }
