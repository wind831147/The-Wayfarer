/** 用振盪器與雜訊合成的聲音。只求聽得出是什麼，之後換成錄音時只改這個檔。 */

/** at 是第幾秒開始；to 是滑到多高。 */
interface Tone { hz: number; to?: number; at?: number; time: number; loud: number; type?: OscillatorType }
interface Hiss { at?: number; time: number; loud: number; hz: number; to?: number; q?: number }
interface Recipe { tones?: Tone[]; hisses?: Hiss[] }

/** 走調的竹哨：起音帶氣，尾巴往下掉。 */
const blow = (loud: number): Recipe => ({
  tones: [{ hz: 1720, to: 1890, time: 0.12, loud }, { hz: 1890, to: 1610, at: 0.1, time: 0.55, loud }, { hz: 3790, to: 3300, at: 0.1, time: 0.4, loud: loud * 0.18 }],
  hisses: [{ time: 0.6, loud: loud * 0.5, hz: 2600, q: 1.2 }],
})
const RECIPES: Record<string, Recipe> = {
  drip: { tones: [{ hz: 620, to: 1500, time: 0.09, loud: 0.34 }, { hz: 980, to: 1900, at: 0.11, time: 0.07, loud: 0.12 }] },
  pour: { hisses: [{ time: 0.34, loud: 0.13, hz: 900, to: 1900, q: 3 }], tones: [{ hz: 500, to: 950, time: 0.3, loud: 0.06 }] },
  cup: { tones: [{ hz: 2100, time: 0.12, loud: 0.13 }, { hz: 3180, time: 0.08, loud: 0.07 }], hisses: [{ at: 0.05, time: 0.25, loud: 0.05, hz: 1300, q: 2 }] },
  // 那一關最大聲
  snap: { hisses: [{ time: 0.05, loud: 0.9, hz: 2400, q: 0.7 }, { at: 0.05, time: 0.12, loud: 0.5, hz: 900, q: 0.8 }], tones: [{ hz: 210, to: 90, time: 0.1, loud: 0.5, type: 'triangle' }] },
  blow: { hisses: [{ time: 0.3, loud: 0.22, hz: 700, to: 300, q: 0.7 }] },
  rooster: { tones: [{ hz: 520, to: 700, time: 0.16, loud: 0.1, type: 'sawtooth' }, { hz: 720, to: 760, at: 0.2, time: 0.16, loud: 0.11, type: 'sawtooth' }, { hz: 860, to: 900, at: 0.4, time: 0.36, loud: 0.13, type: 'sawtooth' }, { hz: 900, to: 480, at: 0.76, time: 0.5, loud: 0.1, type: 'sawtooth' }] },
  caught: { tones: [{ hz: 190, to: 120, time: 0.4, loud: 0.3, type: 'triangle' }], hisses: [{ time: 0.2, loud: 0.1, hz: 500, q: 0.8 }] },
  cough: { hisses: [{ time: 0.12, loud: 0.2, hz: 760, q: 1.4 }, { at: 0.2, time: 0.14, loud: 0.14, hz: 640, q: 1.4 }] },
  paper: { hisses: [{ time: 0.09, loud: 0.16, hz: 3600, q: 0.8 }, { at: 0.13, time: 0.16, loud: 0.12, hz: 2900, q: 0.8 }] },
  rustle: { hisses: [{ time: 0.16, loud: 0.13, hz: 3200, q: 0.8 }, { at: 0.12, time: 0.12, loud: 0.09, hz: 2400, q: 0.8 }] },
  // 竹竿：中空，短促
  knock: { tones: [{ hz: 640, to: 520, time: 0.07, loud: 0.34, type: 'triangle' }, { hz: 1280, to: 1100, time: 0.05, loud: 0.14 }], hisses: [{ time: 0.03, loud: 0.2, hz: 2000, q: 1 }] },
  bump: { tones: [{ hz: 260, to: 120, time: 0.13, loud: 0.5, type: 'triangle' }], hisses: [{ time: 0.04, loud: 0.2, hz: 1000, q: 1 }] },
  breath: { hisses: [{ time: 0.9, loud: 0.08, hz: 500, to: 260, q: 0.9 }] },
  abacus: { hisses: [0, 0.09, 0.2, 0.27].map((at) => ({ at, time: 0.025, loud: 0.16, hz: 3400, q: 1.6 })) },
  bark: { tones: [0, 0.22, 0.6].map((at) => ({ hz: 330, to: 190, at, time: 0.11, loud: 0.22, type: 'sawtooth' as const })), hisses: [0, 0.22, 0.6].map((at) => ({ at, time: 0.09, loud: 0.16, hz: 900, q: 0.8 })) },
  pig: { tones: [{ hz: 260, to: 620, time: 0.22, loud: 0.12, type: 'sawtooth' }, { hz: 520, to: 210, at: 0.24, time: 0.2, loud: 0.12, type: 'sawtooth' }] },
  // 踩在濕土上，越來越近
  steps: { hisses: [0, 0.34, 0.68, 1.02].map((at, i) => ({ at, time: 0.1, loud: 0.1 + i * 0.07, hz: 420, q: 0.9 })) },
  swish: { hisses: [{ time: 0.2, loud: 0.14, hz: 900, to: 2200, q: 1.6 }] },
  spill: { hisses: [{ time: 0.1, loud: 0.4, hz: 1200, q: 0.7 }, { at: 0.1, time: 0.45, loud: 0.18, hz: 3000, to: 1800, q: 0.7 }], tones: [{ hz: 180, to: 80, time: 0.14, loud: 0.4, type: 'triangle' }] },
  shout: { tones: [{ hz: 430, to: 620, time: 0.09, loud: 0.07, type: 'triangle' }, { hz: 640, to: 560, at: 0.1, time: 0.12, loud: 0.08, type: 'triangle' }] },
  wind: { hisses: [{ time: 2.4, loud: 0.16, hz: 260, to: 520, q: 6 }, { at: 0.5, time: 2.2, loud: 0.12, hz: 430, to: 250, q: 9 }], tones: [{ hz: 208, to: 176, at: 0.4, time: 2, loud: 0.05 }] },
  whistle: blow(0.2),
  'whistle-far': blow(0.055),
}

export class Sounds {
  on = true
  private context: AudioContext | null = null
  private noise: AudioBuffer | null = null

  constructor() {
    // 瀏覽器要等玩家第一次按鍵或點擊以後才准出聲；iPhone 要到手指放開才算
    for (const kind of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(kind, () => this.wake(), true)
  }

  private wake(): void {
    if (typeof AudioContext === 'undefined') return
    this.context ??= new AudioContext()
    this.resume()
  }

  /** 切走時安靜。 */
  sleep(): void {
    void this.context?.suspend().catch(() => {})
  }

  /** 切回來。iPhone 接完電話以後的狀態不是 suspended；叫不醒時，下一次碰到畫面會再叫一次。 */
  resume(): void {
    if (this.context && this.context.state !== 'running') void this.context.resume().catch(() => {})
  }

  play(id: string): void {
    const { context } = this
    const recipe = RECIPES[id]
    if (!this.on || !recipe || !context || context.state !== 'running') return
    const now = context.currentTime + 0.01
    for (const { hz, to = hz, at = 0, time, loud, type = 'sine' } of recipe.tones ?? []) {
      const osc = context.createOscillator()
      osc.type = type
      osc.frequency.setValueAtTime(hz, now + at)
      osc.frequency.exponentialRampToValueAtTime(to, now + at + time)
      this.envelope(osc, now + at, time, loud)
    }
    for (const { hz, to = hz, at = 0, time, loud, q = 1 } of recipe.hisses ?? []) {
      const source = context.createBufferSource()
      source.buffer = this.noise ??= this.makeNoise(context)
      source.loop = true
      const band = context.createBiquadFilter()
      band.type = 'bandpass'
      band.Q.value = q
      band.frequency.setValueAtTime(hz, now + at)
      band.frequency.exponentialRampToValueAtTime(to, now + at + time)
      source.connect(band)
      this.envelope(source, now + at, time, loud, band)
    }
  }

  /** 起音很短、慢慢收掉，沒有這段會有爆音。 */
  private envelope(source: AudioScheduledSourceNode, at: number, time: number, loud: number, from: AudioNode = source): void {
    const gain = this.context!.createGain()
    const attack = Math.min(0.25, time * 0.18)
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(loud, at + attack)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + time)
    from.connect(gain).connect(this.context!.destination)
    source.start(at)
    source.stop(at + time + 0.05)
  }

  private makeNoise(context: AudioContext): AudioBuffer {
    const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    return buffer
  }
}
