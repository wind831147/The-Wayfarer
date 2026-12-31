import type { Zone } from './types.ts'

/** 這個位置在不在範圍裡。 */
export const inZone = ([[x, z], [w, d]]: Zone, px: number, pz: number): boolean => px >= x && px < x + w && pz >= z && pz < z + d
