import type { Flags, Line, Step } from '../../acts/index.ts'
import type { Pt } from '../../maps/index.ts'

/** 寫一關時常用的短寫法。 */
export const say = (id: string, ...lines: Line[]): Step => ({ do: 'say', passage: { id, lines } })
/** 某個人說的一句。後面可以再寫表情（一個詞），或旗標這樣才說。 */
export const said = (speaker: string | null) => (text: string, ...more: (string | Flags)[]): Line =>
  Object.assign({ speaker, text }, ...more.map((m) => (typeof m === 'string' ? { face: m } : { when: m })))
export const float = (who: string, text: string): Step => ({ do: 'float', who, text })
export const goal = (text: string): Step => ({ do: 'goal', text })
export const sound = (id: string): Step => ({ do: 'sound', id })
export const wait = (seconds: number): Step => ({ do: 'wait', seconds })
export const flag = (set: Flags): Step => ({ do: 'flag', set })
export const when = (is: Flags, then: Step[], other?: Step[]): Step => ({ do: 'when', is, then, ...(other ? { else: other } : {}) })
export const go = (who: string, stops: Pt[], more: Partial<Extract<Step, { do: 'move' }>> = {}): Step => ({ do: 'move', who, stops, ...more })
export const KEEP: Step = { do: 'keep' }
