import { describe, expect, it } from 'vitest'
import { CHAPTERS } from '../src/content/story.ts'
import type { ChapterDef, StoryBeat, StoryTrigger } from '../src/content/types.ts'
import { buildChapterMap, cellBeside, npcInRange } from '../src/game/chapter-map.ts'
import { Dialogue } from '../src/game/dialogue.ts'
import { StoryDirector } from '../src/game/story-director.ts'
import { blocksView } from '../src/world/game-map.ts'
import { Walker } from '../src/game/walker.ts'

const beat = (id: string, trigger: StoryTrigger, requires?: string[]): StoryBeat => ({ id, trigger, requires, lines: [{ speaker: null, text: '一二三四' }] })
const chapter = (beats: StoryBeat[]): ChapterDef => ({ id: 'c', number: 1, title: '', subtitle: '', mapId: 'spring', mood: '', npcs: [], enemies: [], beats })

describe('StoryDirector', () => {
  it('一般事件只播一次', () => {
    const d = new StoryDirector()
    const ch = chapter([beat('a', { on: 'waypoint', name: '橋' })])
    expect(d.pick(ch, { on: 'waypoint', name: '樹' })).toBeNull()
    d.finish(d.pick(ch, { on: 'waypoint', name: '橋' })!)
    expect(d.pick(ch, { on: 'waypoint', name: '橋' })).toBeNull()
  })

  it('NPC 依進度換台詞，說完後重複最後一段', () => {
    const d = new StoryDirector()
    const talk: StoryTrigger = { on: 'talk', npc: 'x' }
    const event = beat('event', { on: 'enter' })
    const ch = chapter([beat('first', talk), beat('after', talk, ['event']), event])
    d.finish(d.pick(ch, talk)!)
    expect(d.pick(ch, talk)?.id).toBe('first')
    d.finish(event)
    expect(d.pick(ch, talk)?.id).toBe('after')
    d.finish(d.pick(ch, talk)!)
    expect(d.pick(ch, talk)?.id).toBe('after')
    expect(d.pick(ch, { on: 'talk', npc: 'y' })).toBeNull()
  })
})

describe('Dialogue', () => {
  const two: StoryBeat = { id: 't', trigger: { on: 'enter' }, lines: [{ speaker: null, text: '一二三四' }, { speaker: null, text: '五' }] }

  it('先補完整句，再換句，最後結束', () => {
    const d = new Dialogue(two)
    d.update(0.05, false)
    expect(d.visible).toBe('一')
    d.advance()
    expect([d.visible, d.index]).toEqual(['一二三四', 0])
    d.advance()
    expect([d.visible, d.index]).toEqual(['', 1])
    d.advance()
    d.advance()
    expect(d.done).toBe(true)
  })

  it('手動時會等玩家，自動行走時會自己播完', () => {
    const manual = new Dialogue(two)
    const auto = new Dialogue(two)
    for (let i = 0; i < 600; i++) { manual.update(1 / 60, false); auto.update(1 / 60, true) }
    expect(manual.done).toBe(false)
    expect(auto.done).toBe(true)
  })
})

describe.each(CHAPTERS.flatMap((ch) => ch.npcs.map((npc) => ({ ch, npc, name: npc.character }))))('NPC $name', ({ ch, npc }) => {
  it('不會被前方的樹遮住', () => {
    const map = buildChapterMap(ch)
    expect(map.props.filter((p) => blocksView(p.kind, p.x, p.z, npc.at))).toEqual([])
  })

  it('可以從起點走到旁邊並對話', () => {
    const map = buildChapterMap(ch)
    const walker = new Walker(map, map.recipe.spawn)
    expect(npcInRange(walker, [npc])).toBeNull()
    expect(walker.goTo(cellBeside(walker, npc)!)).toBe(true)
    for (let i = 0; walker.following && i < 6000; i++) walker.update(1 / 60, null, 7)
    expect(npcInRange(walker, [npc])).toBe(npc)
    expect(new StoryDirector().pick(ch, { on: 'talk', npc: npc.character })).not.toBeNull()
  })
})
