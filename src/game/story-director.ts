import type { ChapterDef, StoryBeat, StoryTrigger } from '../content/types.ts'

/** 決定某個事件該播哪一段劇情，並記住已經播過的段落。 */
export class StoryDirector {
  /** 已播完的 beat id；日後存檔直接存這份。 */
  readonly seen = new Set<string>()

  /**
   * 依 beats 順序找第一段「條件符合且沒播過」的劇情。
   * 對話（talk）全部播過後，重複最後一段符合條件的；其他事件只播一次。
   */
  pick(chapter: ChapterDef, trigger: StoryTrigger): StoryBeat | null {
    const matches = chapter.beats.filter((b) => sameTrigger(b.trigger, trigger) && (b.requires ?? []).every((id) => this.seen.has(id)))
    return matches.find((b) => !this.seen.has(b.id)) ?? (trigger.on === 'talk' ? (matches.at(-1) ?? null) : null)
  }

  finish(beat: StoryBeat): void {
    this.seen.add(beat.id)
  }
}

function sameTrigger(a: StoryTrigger, b: StoryTrigger): boolean {
  if (a.on === 'waypoint' && b.on === 'waypoint') return a.name === b.name
  if (a.on === 'talk' && b.on === 'talk') return a.npc === b.npc
  if ((a.on === 'battle' && b.on === 'battle') || (a.on === 'win' && b.on === 'win')) return a.enemy === b.enemy
  return a.on === b.on
}
