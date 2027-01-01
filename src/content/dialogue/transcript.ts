/** 說過的一句；speaker 是 null 就是旁白。 */
export interface Spoken { speaker: string | null; text: string }

/** 路上會重複的提醒（「還有杯子。」），這幾句之內說過就不再記。 */
const LATELY = 4

/** 一關裡說過的話，照順序。換到別關就清掉；不存檔。 */
export class Transcript {
  private part = ''
  private said: Spoken[] = []

  /** part 是哪一關。 */
  add(part: string, { speaker, text }: Spoken): void {
    if (part !== this.part) this.clear()
    this.part = part
    if (this.said.slice(-LATELY).some((s) => s.speaker === speaker && s.text === text)) return
    this.said.push({ speaker, text })
  }

  /** 這一關說過的；已經到了別關就是空的。 */
  of(part: string): readonly Spoken[] {
    return part === this.part ? this.said : []
  }

  clear(): void {
    this.said = []
  }
}
