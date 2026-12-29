import type { MapRecipe } from '../../world/types.ts'
import { autumn } from './autumn.ts'
import { spring } from './spring.ts'
import { summer } from './summer.ts'
import { winter } from './winter.ts'

export const MAPS: Record<string, MapRecipe> = { spring, summer, autumn, winter }
