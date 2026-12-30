import type { Battle } from './battle.ts'
import type { Command } from './types.ts'

/** 自動行走時的打法，也是平衡測試中「看懂預告的玩家」。不會擅自用掉玩家的道具。 */
export function readTheEnemy(battle: Battle): Command {
  const { intent, hero } = battle
  const danger = hero.hp / hero.stats.hp
  if (intent !== 'heavy' && danger < 0.45 && battle.can('renew')) return 'renew'
  // 重擊通常值得防（換看破）；快撐不住時直接打斷
  if (intent === 'heavy') return danger < 0.25 && battle.can('disrupt') ? 'disrupt' : 'defend'
  if (intent === 'brace') return battle.can('disrupt') ? 'disrupt' : 'defend'
  return 'attack'
}
