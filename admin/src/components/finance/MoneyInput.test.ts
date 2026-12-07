import { afterEach, describe, expect, it } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import MoneyInput from './MoneyInput.vue'

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
let wrapper: VueWrapper | null = null
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

function mountInput(props: Record<string, unknown> = {}) {
  wrapper = mount(MoneyInput, {
    props: {
      modelValue: null,
      'onUpdate:modelValue': (v: number | null) => wrapper!.setProps({ modelValue: v }),
      ...props,
    },
    global: { plugins: [i18n] },
    attachTo: document.body,
  })
  return wrapper
}
const input = (w: VueWrapper) => w.find('input').element as HTMLInputElement
const lastEmit = (w: VueWrapper) => {
  const e = w.emitted('update:modelValue')
  return e ? e[e.length - 1]![0] : undefined
}
async function type(w: VueWrapper, raw: string, caret = raw.length) {
  const el = input(w)
  el.focus()
  el.value = raw
  el.setSelectionRange(caret, caret)
  await w.find('input').trigger('input')
}
/** Hammasini belgilab joylaydi (almashtiradi) */
async function paste(w: VueWrapper, text: string) {
  const el = input(w)
  el.focus()
  el.setSelectionRange(0, el.value.length)
  await w.find('input').trigger('paste', { clipboardData: { getData: () => text } })
}

describe('MoneyInput', () => {
  it('raqam kiritilganda "3 500 000" ko`rinadi, v-model butun son', async () => {
    const w = mountInput()
    await type(w, '3500000')
    expect(input(w).value).toBe('3 500 000')
    expect(lastEmit(w)).toBe(3_500_000)
  })

  it('bo`sh qiymat null beradi; tashqi qiymat ko`rinishga o`tadi', async () => {
    const w = mountInput({ modelValue: 1_200_000 })
    expect(input(w).value).toBe('1 200 000')
    await type(w, '')
    expect(lastEmit(w)).toBeNull()
    await w.setProps({ modelValue: 7_000_000 })
    expect(input(w).value).toBe('7 000 000')
  })

  it('harf va belgilar tashlanadi, bosh nollar olinadi', async () => {
    const w = mountInput()
    await type(w, '12ab3')
    expect(input(w).value).toBe('123')
    await type(w, '0007')
    expect(input(w).value).toBe('7')
    expect(lastEmit(w)).toBe(7)
  })

  it('joylash: "3.500.000" va "3,500,000 so`m" tozalanadi', async () => {
    const w = mountInput()
    await paste(w, '3.500.000')
    expect(lastEmit(w)).toBe(3_500_000)
    expect(input(w).value).toBe('3 500 000')
    await paste(w, '3,500,000 so`m')
    expect(lastEmit(w)).toBe(3_500_000)
    await paste(w, "2 000 000 so'm")
    expect(input(w).value).toBe('2 000 000')
  })

  it('joylash: manfiy va kasr rad etiladi, qiymat o`zgarmaydi', async () => {
    const w = mountInput({ modelValue: 5000 })
    await paste(w, '-100')
    expect(input(w).value).toBe('5 000')
    expect(w.find('[data-testid="money-error"]').text()).toContain('manfiy')
    await paste(w, '1500.50')
    expect(input(w).value).toBe('5 000')
    expect(w.find('[data-testid="money-error"]').text()).toContain('Kasr')
  })

  it('"." "," "-" tugmalari bloklanadi va izoh beradi', async () => {
    const w = mountInput({ modelValue: 5000 })
    const ev = new InputEvent('beforeinput', {
      data: ',',
      inputType: 'insertText',
      cancelable: true,
    })
    input(w).dispatchEvent(ev)
    expect(ev.defaultPrevented).toBe(true)
    await w.vm.$nextTick()
    expect(w.find('[data-testid="money-error"]').text()).toContain('butun')
    const neg = new InputEvent('beforeinput', {
      data: '-',
      inputType: 'insertText',
      cancelable: true,
    })
    input(w).dispatchEvent(neg)
    expect(neg.defaultPrevented).toBe(true)
    const digit = new InputEvent('beforeinput', {
      data: '7',
      inputType: 'insertText',
      cancelable: true,
    })
    input(w).dispatchEvent(digit)
    expect(digit.defaultPrevented).toBe(false)
  })

  it('0 va max dan katta: xato matni (qiymat baribir uzatiladi, ota tekshiradi)', async () => {
    const w = mountInput()
    await type(w, '0')
    expect(w.find('[data-testid="money-error"]').text()).toContain('0 dan katta')
    expect(w.find('input').attributes('aria-invalid')).toBe('true')
    await type(w, '100000001')
    expect(lastEmit(w)).toBe(100_000_001)
    expect(w.find('[data-testid="money-error"]').text()).toContain('100 000 000')
    await type(w, '100000000')
    expect(w.find('[data-testid="money-error"]').exists()).toBe(false)
  })

  it('max prop: standart 100 mln, berilsa o`sha chegara', async () => {
    const w = mountInput({ max: 500_000 })
    await type(w, '500001')
    expect(w.find('[data-testid="money-error"]').text()).toContain('500 000')
    await type(w, '500000')
    expect(w.find('[data-testid="money-error"]').exists()).toBe(false)
  })

  it('min=0 bo`lsa 0 to`g`ri (kassa sanog`i)', async () => {
    const w = mountInput({ min: 0 })
    await type(w, '0')
    expect(w.find('[data-testid="money-error"]').exists()).toBe(false)
    expect(lastEmit(w)).toBe(0)
  })

  it('kursor formatlashda sakramaydi', async () => {
    const w = mountInput({ modelValue: 3_500_000 })
    // "3 50|0 000" ga "1" yoziladi
    await type(w, '3 5010 000', 5)
    expect(input(w).value).toBe('35 010 000')
    expect(input(w).selectionStart).toBe(5)
    // boshiga raqam: "|3 500 000" -> "9|3 500 000"
    await type(w, '93 500 000', 1)
    expect(input(w).value).toBe('93 500 000')
    expect(input(w).selectionStart).toBe(1)
    // o`rtadan o`chirish: "3 5|00 000" dan bitta raqam o`chadi
    await type(w, '3 50 000', 3)
    expect(input(w).value).toBe('350 000')
    expect(input(w).selectionStart).toBe(2)
  })

  it('summa so`z bilan ko`rsatiladi; noto`g`ri summada yashirinadi', async () => {
    const w = mountInput({ modelValue: 3_500_000 })
    expect(w.find('[data-testid="money-words"]').text()).toBe("Uch million besh yuz ming so'm")
    await w.setProps({ modelValue: 0 })
    expect(w.find('[data-testid="money-words"]').text()).toBe('')
    await w.setProps({ modelValue: 200_000_000 })
    expect(w.find('[data-testid="money-words"]').text()).toBe('')
    const off = mountInput({ modelValue: 5000, showWords: false })
    expect(off.find('[data-testid="money-words"]').exists()).toBe(false)
  })

  it('tashqi xato ustun turadi; a11y: aria-describedby xatoga bog`lanadi', async () => {
    const w = mountInput({ modelValue: 1000, error: 'Server xabari', label: 'Summa' })
    const err = w.find('[data-testid="money-error"]')
    expect(err.text()).toBe('Server xabari')
    expect(w.find('input').attributes('aria-describedby')).toContain(err.attributes('id'))
    expect(w.find('label').text()).toBe('Summa')
  })

  it('15 raqamdan ortig`i kesiladi (xavfsiz butun son)', async () => {
    const w = mountInput()
    await type(w, '12345678901234567890')
    expect(String(lastEmit(w))).toHaveLength(15)
    expect(Number.isSafeInteger(lastEmit(w) as number)).toBe(true)
  })
})
