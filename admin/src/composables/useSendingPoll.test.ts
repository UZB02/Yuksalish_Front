import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { useSendingPoll } from './useSendingPoll'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

function setup(initial: boolean, tick: () => Promise<void>) {
  const active = ref(initial)
  const w = mount(
    defineComponent({
      setup() {
        useSendingPoll(active, tick, 5000)
        return () => h('div')
      },
    }),
  )
  return { active, w }
}

describe('useSendingPoll', () => {
  it('faol bo`lsa har 5 s da chaqiradi, faol bo`lmasa to`xtaydi', async () => {
    const tick = vi.fn(async () => {})
    const { active } = setup(true, tick)
    await vi.advanceTimersByTimeAsync(5000)
    expect(tick).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(5000)
    expect(tick).toHaveBeenCalledTimes(2)
    active.value = false
    await nextTick()
    await vi.advanceTimersByTimeAsync(20000)
    expect(tick).toHaveBeenCalledTimes(2)
  })

  it('boshida faol emas: chaqirmaydi; keyin yoqilsa boshlaydi', async () => {
    const tick = vi.fn(async () => {})
    const { active } = setup(false, tick)
    await vi.advanceTimersByTimeAsync(15000)
    expect(tick).not.toHaveBeenCalled()
    active.value = true
    await nextTick()
    await vi.advanceTimersByTimeAsync(5000)
    expect(tick).toHaveBeenCalledTimes(1)
  })

  it("komponent yo'qolganda to'xtaydi", async () => {
    const tick = vi.fn(async () => {})
    const { w } = setup(true, tick)
    w.unmount()
    await vi.advanceTimersByTimeAsync(20000)
    expect(tick).not.toHaveBeenCalled()
  })

  it('oldingi chaqiruv tugamaguncha yangisi boshlanmaydi', async () => {
    let release: () => void = () => {}
    const tick = vi.fn(() => new Promise<void>((r) => (release = r)))
    setup(true, tick)
    await vi.advanceTimersByTimeAsync(15000)
    expect(tick).toHaveBeenCalledTimes(1)
    release()
    await vi.advanceTimersByTimeAsync(5000)
    expect(tick).toHaveBeenCalledTimes(2)
  })
})
