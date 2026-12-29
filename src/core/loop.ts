export const FIXED_DT = 1 / 60

/** 固定時間步長：邏輯永遠 60Hz，畫面依螢幕更新率內插，高刷螢幕不會變快。 */
export function startLoop(update: (dt: number) => void, render: (alpha: number, dt: number) => void): void {
  let last = performance.now()
  let acc = 0
  const frame = (now: number) => {
    const dt = Math.min(Math.max((now - last) / 1000, 0), 0.1)
    last = now
    acc += dt
    while (acc >= FIXED_DT) {
      update(FIXED_DT)
      acc -= FIXED_DT
    }
    render(acc / FIXED_DT, dt)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
