export interface SkillDef {
  id: string
  name: string
  /** 消耗的氣。 */
  cost: number
  description: string
  /** strike：照攻擊的規則打，只是更重；break：造成傷害並取消敵人的蓄力、重擊或架盾；heal：依最大體力比例回復。 */
  effect: { kind: 'strike'; power: number } | { kind: 'break'; power: number } | { kind: 'heal'; ratio: number }
}

export const SKILLS: Record<string, SkillDef> = {
  surge: { id: 'surge', name: '沉手', cost: 2, description: '重重打一下', effect: { kind: 'strike', power: 1.7 } },
  disrupt: { id: 'disrupt', name: '破勢', cost: 2, description: '打斷蓄力、重擊、架盾', effect: { kind: 'break', power: 1.2 } },
  renew: { id: 'renew', name: '調息', cost: 3, description: '回復四成體力', effect: { kind: 'heal', ratio: 0.4 } },
}
