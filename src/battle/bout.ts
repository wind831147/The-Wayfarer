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
    const when = intent === 'charge' ? 'charge' : intent === 'brace' ? 'shield' : null
    return when && (this.bout.chatty || !this.said.has(when)) ? this.shout(when) : null
  }

  /** intent 是這一回合開始時他擺出的動作。 */
  judge(intent: Intent, command: Command, events: BattleEvent[]): Verdict {
    const shift = events.find((e) => e.kind === 'phase')
    const end = events.at(-1)
    const called = end?.kind === 'end' && end.called
    const answer = command === 'defend' || command === 'disrupt' ? command : 'attack'
    const results = this.bout.results[intent]
    const calm = command === 'renew' && intent !== 'heavy' ? this.bout.calm : undefined
    const last = events.find((e) => e.kind === 'hit' && e.hp === 0)
    // 被撞飛的那一句本來就是輸的樣子，不用換
    const felled = last?.kind === 'hit' && (last.by === 'hero' ? this.bout.won : intent === 'heavy' && command !== 'defend' ? null : this.bout.lost)
    const text = felled || (shift?.kind === 'phase' ? shift.line : calm ?? results?.[answer] ?? results?.attack ?? '')
    return { text, shout: called ? this.shout('limit') : shift ? this.shout('phase') : this.react(intent, command, events) }
  }

  private react(intent: Intent, command: Command, events: BattleEvent[]): string | null {
    const guarded = command === 'defend'
    if (intent === 'charge' && guarded) return this.shout(this.said.has('early') ? 'earlyAgain' : 'early')
    if (intent === 'brace' && command === 'attack' && !this.said.has('braced')) return this.shout('braced')
    if (events.some((e) => e.kind === 'broken')) return this.said.has('broken') ? null : this.shout('broken')
    if (this.bout.shouts.hurt && intent !== 'heavy' && events.some((e) => e.kind === 'hit' && e.by === 'hero' && !e.guarded)) return this.shout('hurt')
    if (intent !== 'heavy' || !events.some((e) => e.kind === 'hit' && e.by === 'enemy')) return null
    return this.shout(guarded ? 'blocked' : 'heavy')
  }

  private shout(when: BoutShout): string | null {
    this.said.add(when)
    return this.bout.shouts[when] ?? null
  }
}
