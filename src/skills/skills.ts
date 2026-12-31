export interface SkillDef {
  id: string
  name: string
  /** 消耗的氣。 */
  cost: number
  description: string
  /** break：造成傷害並取消敵人的蓄力、重擊或架盾；heal：依最大體力比例回復。 */
  effect: { kind: 'break'; power: number } | { kind: 'heal'; ratio: number }
}

export const SKILLS: Record<string, SkillDef> = {
  disrupt: { id: 'disrupt', name: '破勢', cost: 2, description: '搶先出手，打斷蓄力、重擊或架盾', effect: { kind: 'break', power: 1.2 } },
  renew: { id: 'renew', name: '調息', cost: 3, description: '慢慢吸一口氣，回復四成體力', effect: { kind: 'heal', ratio: 0.4 } },
}
