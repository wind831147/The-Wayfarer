import type { Pt, Tone } from '../maps/index.ts'

/** 旗標：劇情記下的事。值一律是文字，名稱與值見規格的 07-flags-items.md。 */
export type Flags = Record<string, string>
/** 面向：s 是面對鏡頭。 */
export type Face = 'n' | 'e' | 's' | 'w'
/** 長方形範圍：[西北角, 寬深]，單位是格。 */
export type Zone = [at: Pt, size: Pt]

/** 對白的一格。speaker 為角色 id；null 代表旁白與動作。 */
export interface Line {
  speaker: string | null
  text: string
  /** 表情，字要和規格裡括號內的一樣。 */
  face?: string
  /** 這些旗標都是這個值才說這一格，用來依條件換一句。 */
  when?: Flags
}

/** 一段對白，會停住操作。 */
export interface Passage {
  id: string
  lines: Line[]
}

/** 站在場上的人。 */
export interface Stand {
  /** 角色 id，同一關裡也用它來指這個人。 */
  who: string
  at: Pt
  face?: Face
  /** 換一套造型，是 render 的 PEOPLE 裡的名字。 */
  look?: string
  /** 手上提著亮著的燈籠。 */
  lamp?: boolean
  /** 這一關開始時還沒到場，用 put 才上場。 */
  away?: boolean
  /** 只聽得到聲音，不畫出來。 */
  unseen?: boolean
}

/** 身體的姿勢；站著以外的都由步驟指定。 */
export type Pose = 'breathe' | 'stand' | 'crouch' | 'sit' | 'guard' | 'lunge' | 'bow' | 'busy' | 'draw' | 'pour'

/** 走不出去的地方。踏進範圍就退回來，冒一行浮字。 */
export interface Fence {
  zone: Zone
  /** 反過來：不能走出這個範圍。 */
  keep?: boolean
  who: string
  text: string
}

/** 走近後按一下的點：調查、說話、收杯子都是。 */
export interface Point {
  id: string
  /** 玩家要站的那一格。 */
  at?: Pt
  /** 跟著一個人，用來說話。和 at 擇一。 */
  who?: string
  /** 東西本身在哪一格、離地多高；不寫就是和 at 同一格的地上。記號浮在它上面，離它近也算走到旁邊。 */
  on?: [x: number, z: number, y: number]
  /** 按鍵上的字。 */
  label: string
  /** 這些點都做過才會出現。 */
  after?: string[]
  /** 旗標是這樣才出現。 */
  when?: Flags
  /** 目前任務要做的，但不靠按過沒有來算完成，由 when 決定什麼時候不用再做。 */
  must?: boolean
  /** 可以一直按。不寫就是按過就不見。 */
  again?: boolean
  /** 不看也能往下走的東西：走近才亮光點、才有按鍵。 */
  quiet?: boolean
  steps: Step[]
}

/** 選項的一項。steps 做完，寫了 again 就回來再選一次。 */
export interface Option {
  text: string
  steps: Step[]
  again?: boolean
  /** 選過就不再出現。 */
  once?: boolean
  /** 旗標是這樣才出現。 */
  when?: Flags
  /** 解謎的正解：選錯三次以後，前面多一個小點。 */
  right?: boolean
}

/** 目標下面的空格，問到一件寫上一件。 */
export interface Note { flag: string; name: string; text: string }

/** 帶路的人停下來的地方。 */
export type Stop =
  /** 停燈：頓一下、舉燈、光圈變大，圈裡不能動。被看見就退回 back。 */
  | { kind: 'lantern'; at: Pt; back: Pt; hint?: string }
  /** 照路：站在石階底下等，等他踏下最後一階才走。不判定。half 是走到一半的浮字。 */
  | { kind: 'stairs'; at: Pt; half?: string }

/** 鏡頭。沒寫的部分照平常走路的鏡頭。 */
export interface CameraView {
  shot?: 'field' | 'wide' | 'battle'
  /** 對準哪一格；不寫就跟著主角。 */
  look?: Pt
  dist?: number
  /** 霧從幾格外開始、幾格外全白。 */
  fog?: [near: number, far: number]
  /** 幾秒移過去，0 是直接切。 */
  seconds?: number
}

/** 原地對練的一回合：對手做了什麼、選防禦或攻擊各會怎樣。 */
export interface DrillRound {
  tell: string
  /** 對手的動作：打過來、停在遠處、轉一圈。 */
  foe: 'swing' | 'away' | 'spin'
  defend: { text: string; /** 不算，這回合再來一次。 */ redo?: boolean }
  attack: { text: string; /** 會撞到；again 是之前已經撞過時的字。 */ bump?: boolean; again?: string }
}

/** 紙上的字，直排。rect 與 size 的單位是圖上的像素。 */
export interface Ink { text: string; rect: [x: number, y: number, w: number, h: number]; size: number; line: number }

/** 換成另一張紙：信的一頁、摺著的樣子。 */
export interface Sheet {
  /** public/props/paper/ 裡的圖。 */
  image: string
  /** 一格多大（像素）。 */
  size: [w: number, h: number]
  /** 圖是橫排好幾格時，用第幾格、一共幾格。 */
  frame?: [i: number, n: number]
  ink?: Ink[]
  /** 從另一張圖剪一塊浮在旁邊比對。from 的單位是 0..1，at 是放在這張紙的哪裡（像素）。 */
  match?: { image: string; from: [x: number, y: number, w: number, h: number]; at: [x: number, y: number, w: number, h: number] }
}

/** 全螢幕的圖，一格一格看。 */
export interface PictureDef {
  id: string
  title: string
  /** public/props/paper/ 裡的圖。 */
  image: string
  /** 停在那一格時說的話，area 是那一格在圖上的範圍（整張圖是 0..1）。最後一格是落款，沒看到就關，會自己移過去念完。
   *  寫 sheet 的那一格是另外一張紙，不用 area。next 是往下看的按鍵上的字。 */
  panels: { name: string; text: string; area?: [x: number, y: number, w: number, h: number]; sheet?: Sheet; next?: string }[]
  /** 看過這幾格才能關（從 0 算）。 */
  must: number[]
}

/**
 * 一關裡依序發生的一件事。沒註明「等」的都是馬上做完、接著下一件。
 * 要加新的一種：這裡加型別 → act-run.ts 的 begin() 接上 → 需要持續好幾格的寫成一個 Activity。
 */
export type Step =
  /** 換目標文字；空字串是收起來。 */
  | { do: 'goal'; text: string }
  /** 播一段對白，等它播完。 */
  | { do: 'say'; passage: Passage }
  | { do: 'flag'; set: Flags }
  | { do: 'wait'; seconds: number }
  /** 場上的小物出現或消失。 */
  | { do: 'thing'; show?: string[]; hide?: string[] }
  /** 翻開的冊子浮在對話上方，不停住。image 是 public/props/paper/ 裡的圖；aside 是旁邊那頁直排的小字。都不寫是收起來。 */
  | { do: 'page'; image?: string; aside?: string }
  /** 一個人照路線走。wait 是等他走到；leave 是走到之後離場。 */
  | { do: 'move'; who: string; stops: Pt[]; speed?: number; face?: Face; wait?: boolean; leave?: boolean }
  /** 直接換位置，黑幕中或看不到的時候用。還沒到場的人也用它上場。 */
  | { do: 'put'; who: string; at: Pt; face?: Face; lamp?: boolean }
  /** 玩家自由走，等他走進範圍。 */
  | { do: 'reach'; zone: Zone }
  /** 頭上一行字，不停住操作。after 是幾秒後才出現。 */
  | { do: 'float'; who: string; text: string; after?: number }
  /** 你一句我一句的閒聊，用頭上的字，不停住操作。正戲一開口就不說了。 */
  | { do: 'chat'; lines: [who: string, text: string][] }
  /** 系統提示。touch 是用手指玩的人看到的寫法，stick 是手機上有搖桿的人看到的。until：walk、run 是走或跑了三步就收；數字是停留幾秒。after 是幾秒後才出現。 */
  | { do: 'hint'; text: string; touch?: string; stick?: string; until: 'walk' | 'run' | number; after?: number }
  /** 從現在起走不出去的地方，取代之前的。 */
  | { do: 'fence'; fences: Fence[] }
  /** 玩家自由走，把 need 裡的點都做完才往下。tally 是做完第幾個時多發生的事。until 是還要走進這裡才往下，done 是還要這些旗標，seconds 是還要過幾秒。
   *  count：目標下面畫一排小圖，做完一個亮一個。
   *  nudge：這麼久沒有進展，就做第一個條件成立的提醒。 */
  | { do: 'points'; points: Point[]; need: string[]; count?: 'cup' | 'leaf'; until?: Zone; done?: Flags; seconds?: number; nudge?: { seconds: number; hints: { when: Flags; steps: Step[] }[] }; tally?: Record<number, Step[]> }
  /** 選一個。 */
  | { do: 'choose'; ask: string; options: Option[] }
  /** 目標下面的空格；空陣列是收起來。 */
  | { do: 'notes'; notes: Note[] }
  /** 記下到這裡為止的旗標：中途離開，從這一關的開頭接著玩時還在。開頭要自己跳過做過的事。 */
  | { do: 'keep' }
  /** 從畫面外跑到主角旁邊。 */
  | { do: 'come'; who: string; speed: number }
  /** 按著方向繞圈，繞滿幾圈。at 是繞到第幾圈時多發生的事。 */
  | { do: 'scrub'; turns: number; at?: Record<number, Step[]> }
  /** 就地按一下。hold 是要按住幾秒；auto 是幾秒沒按就自己做。 */
  | { do: 'press'; label: string; hold?: number; auto?: number }
  /** 跟著一個人走，照她的路線與停的地方。route 要從主角站的地方開始，遠近是沿著它算的。handover 是幾秒後玩家才能動。
   *  她走完全程、主角也在 until 裡就做完；until 要大到不必走進她的燈光。 */
  | { do: 'follow'; who: string; route: Pt[]; stops: Stop[]; until: Zone; handover?: number; says: FollowSays }
  /** 跟著聲音按：她走到每個位置，變出小物，亮一下按鍵。數完就收。
   *  at 是她站的地方，在 over（倒進哪裡）的西邊，面向東倒。 */
  | { do: 'count'; who: string; spots: { at: Pt; over: Pt; thing: string }[]; words: string[]; label: string }
  /** 放開方向鍵站好幾秒。hint 要寫出「不要碰」，不然玩家會一直推、一直重來；touch 是用手指玩的人看到的寫法。 */
  | { do: 'stance'; hint: string; touch?: string; seconds: number; moved: string }
  /** 原地對練，不會輸。spill 是第一次撞到時發生的事，clean 是從頭到尾沒撞到，打完才發生。 */
  | { do: 'drill'; rounds: DrillRound[]; spill: Step[]; clean: Step[] }
  /** 賽跑：對方跑在前面，每個轉彎回頭喊一次。 */
  | { do: 'race'; who: string; route: Pt[]; calls: Pt[]; shout: string; until: Zone; ahead?: string; behind?: string }
  /** 看一張全螢幕的圖，等他關掉。 */
  | { do: 'picture'; picture: PictureDef }
  /** 就地比武，輸贏都往下走，只是記下不同的旗標。match 是用哪一場的規則（characters 的 MATCHES），不寫就照對手自己的。 */
  | { do: 'duel'; foe: string; match?: string; won: Flags; lost: Flags }
  /** 跟著圓圈慢慢吸氣、吐氣，做滿幾次才往下。做錯不扣，只是那一次不算。 */
  | { do: 'breathe'; times: number }
  /** 蓋滿畫面的一張圖，左下角一行字，過場用。image 是 public/props/field/ 裡的圖；不寫是收起來。 */
  | { do: 'card'; image?: string; text?: string }
  /** 拿到一樣留在身上的東西，之後選單看得到。 */
  | { do: 'gain'; keepsake: string }
  | { do: 'camera'; view: CameraView | null }
  /** 換造型：拿起水桶、撐著傘。不寫 look 是換回自己的。 */
  | { do: 'look'; who: string; look?: string; lamp?: boolean }
  | { do: 'pose'; who: string; pose: Pose; face?: Face }
  /** 主角家的窗亮起來或暗下去，夜裡才看得出來。 */
  | { do: 'home'; lit: boolean }
  /** 發一個聲音。 */
  | { do: 'sound'; id: string }
  /** 依旗標二選一。 */
  | { do: 'when'; is: Flags; then: Step[]; else?: Step[] }

/** 跟著走的時候會冒出來的話，說話的都是主角。 */
export interface FollowSays {
  /** 被看見時，依序各說一句。 */
  seen: string[]
  close: string
  ahead: string
  back: string
}

/** 場上的小物：茶盞、竹枝、翻倒的茶葉。只有樣子，不擋路。 */
export interface Thing {
  id: string
  kind: string
  at: Pt
  /** 一開始看不到，之後由步驟變出來。 */
  hidden?: boolean
}

/** 一關：同一張圖、同一個時刻。關與關之間會自動存檔，所以長的一關在換圖或換鏡頭的地方拆開。 */
export interface ActDef {
  id: string
  /** 只出現在存檔與開發畫面。 */
  title: string
  map: string
  /** 時刻與色調。 */
  tone: Tone
  /** 主角這一關的造型與開始的位置。 */
  hero: Stand
  cast: Stand[]
  things?: Thing[]
  /** 主角家的窗這一關開始時是暗的。 */
  dark?: boolean
  /** 這一關可不可以跑。 */
  run?: boolean
  /** 不能跑的關，第一次按跑步鍵時主角說的話。 */
  noRun?: string
  /** 緊接上一關，不用黑幕，主角與還在場上的人留在原地。只能用在同一張圖、同一個時刻。 */
  seamless?: boolean
  steps: Step[]
}
