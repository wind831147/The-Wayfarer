import type { Flags, Line } from './types.ts'

/** 條件裡的每一個旗標都是指定的值；沒有條件就一定成立。空字串是「還沒記下」。 */
export function meets(flags: Flags, when: Flags | undefined): boolean {
  return Object.entries(when ?? {}).every(([name, value]) => (flags[name] ?? '') === value)
}

/** 依旗標留下這次要說的句子。 */
export function linesFor(lines: Line[], flags: Flags): Line[] {
  return lines.filter((line) => meets(flags, line.when))
}
