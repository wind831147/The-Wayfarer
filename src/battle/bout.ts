import type { BoutDef, BoutShout, Intent } from '../characters/index.ts'
import type { BattleEvent, Command } from './types.ts'

/** 一回合打完要說的：畫面下方的一句結果，以及對手有沒有喊話。 */
export interface Verdict { text: string; shout: string | null }

/** 比武時，把每一回合發生的事換成一句話。同一種錯犯第二次，喊的話不一樣。 */
export class BoutTalk {
  private readonly bout: BoutDef
  private readonly said = new Set<BoutShout>()

  constructor(bout: BoutDef) {
    this.bout = bout
  }

  open(): string | null {
    return this.shout('open')
  }

  /** 他擺出下一個動作時喊的話。 */
  brag(intent: Intent): string | null {
    return intent === 'charge' && !this.said.has('charge') ? this.shout('charge') : null
  }

  /** intent 是這一回合開始時他擺出的動作。 */
  judge(intent: Intent, command: Command, events: BattleEvent[]): Verdict {
    const shift = events.find((e) => e.kind === 'phase')
    const called = events.at(-1)?.kind === 'end' && !events.some((e) => e.kind === 'hit' && e.hp === 0)
    const text = shift?.kind === 'phase' ? shift.line : this.bout.results[intent]?.[command === 'defend' ? 'defend' : 'attack'] ?? ''
    return { text, shout: called ? this.shout('limit') : shift ? null : this.react(intent, command, events) }
  }

  private react(intent: Intent, command: Command, events: BattleEvent[]): string | null {
    const guarded = command === 'defend'
    if (intent === 'charge' && guarded) return this.shout(this.said.has('early') ? 'earlyAgain' : 'early')
    if (intent !== 'heavy' || !events.some((e) => e.kind === 'hit' && e.by === 'enemy')) return null
    return this.shout(guarded ? 'blocked' : 'heavy')
  }

  private shout(when: BoutShout): string | null {
    this.said.add(when)
    return this.bout.shouts[when] ?? null
  }
}
