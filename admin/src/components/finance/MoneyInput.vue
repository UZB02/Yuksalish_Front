<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  MAX_PAYMENT_SOM,
  formatSom,
  groupDigits,
  normalizeDigits,
  parsePastedSom,
} from '@/utils/money'
import { somInWords } from '@/utils/moneyWords'

/**
 * Pul kiritish: v-model = butun son | null. Ko'rinish "3 500 000"; faqat raqam; joylash ("3.500.000",
 * "3,500,000 so'm") tozalanadi; kasr/manfiy RAD etiladi (summa jimgina o'zgarmasin); 0 va max dan
 * kattasi xato matni bilan ko'rsatiladi; kursor formatlashda sakramaydi; ostida summa so'z bilan.
 */
const props = withDefaults(
  defineProps<{
    modelValue: number | null
    /** Yuqori chegara (so'm). Standart 100 000 000 */
    max?: number
    /** Quyi chegara (standart 1; kassa sanog'i uchun 0) */
    min?: number
    label?: string
    /** Tashqi xato (ustun turadi) */
    error?: string
    disabled?: boolean
    suffix?: string
    showWords?: boolean
    /** Katta ko'rinish (Kassa) */
    large?: boolean
    placeholder?: string
    ariaLabel?: string
  }>(),
  {
    max: MAX_PAYMENT_SOM,
    min: 1,
    label: undefined,
    error: undefined,
    suffix: undefined,
    placeholder: '0',
    ariaLabel: undefined,
    showWords: true,
  },
)
const emit = defineEmits<{ 'update:modelValue': [value: number | null] }>()
defineExpose({ focus: () => el.value?.focus() })

const { t } = useI18n()
const inputId = useId()
const el = ref<HTMLInputElement | null>(null)
const display = ref(props.modelValue === null ? '' : groupDigits(String(props.modelValue)))
type Hint = 'integer' | 'negative' | 'fraction' | 'empty' | null
const hint = ref<Hint>(null)

const digitsOf = (s: string) => s.replace(/\D/g, '')
const toValue = (digits: string): number | null => (digits === '' ? null : Number(digits))

// Tashqi o'zgarish (tez chip, tozalash): ko'rinishni yangilaymiz
watch(
  () => props.modelValue,
  (v) => {
    if (toValue(digitsOf(display.value)) === v) return
    display.value = v === null ? '' : groupDigits(String(v))
    hint.value = null
  },
)

/** Raqamlarni qo'llaydi va kursorni "caretDigits" ta raqamdan keyingi o'ringa qo'yadi */
function apply(rawDigits: string, caretDigits: number) {
  const lead = rawDigits.length - rawDigits.replace(/^0+(?=\d)/, '').length
  const digits = normalizeDigits(rawDigits)
  const caret = Math.min(Math.max(0, caretDigits - lead), digits.length)
  const formatted = groupDigits(digits)
  let pos = 0
  let seen = 0
  while (pos < formatted.length && seen < caret) {
    if (/\d/.test(formatted[pos]!)) seen++
    pos++
  }
  display.value = formatted
  const input = el.value
  if (input) {
    input.value = formatted
    if (document.activeElement === input) input.setSelectionRange(pos, pos)
  }
  emit('update:modelValue', toValue(digits))
}

function onInput(e: Event) {
  const input = e.target as HTMLInputElement
  const raw = input.value
  const caret = input.selectionStart ?? raw.length
  hint.value = null
  apply(digitsOf(raw), digitsOf(raw.slice(0, caret)).length)
}

function onBeforeInput(e: InputEvent) {
  if (e.inputType !== 'insertText' || !e.data) return
  if (/^\d+$/.test(e.data)) return
  e.preventDefault()
  if (/[.,٫]/.test(e.data)) hint.value = 'integer'
  else if (/[-−–]/.test(e.data)) hint.value = 'negative'
}

function onPaste(e: ClipboardEvent) {
  e.preventDefault()
  const input = e.target as HTMLInputElement
  const r = parsePastedSom(e.clipboardData?.getData('text') ?? '')
  if (r.issue) {
    hint.value = r.issue
    return
  }
  hint.value = null
  const cur = input.value
  const start = input.selectionStart ?? cur.length
  const end = input.selectionEnd ?? start
  const before = digitsOf(cur.slice(0, start))
  const after = digitsOf(cur.slice(end))
  apply(before + r.digits + after, before.length + r.digits.length)
}

const errorText = computed(() => {
  if (props.error) return props.error
  if (hint.value === 'integer') return t('finance.money.integerOnly')
  if (hint.value === 'negative') return t('finance.money.negative')
  if (hint.value === 'fraction') return t('finance.money.fraction')
  if (hint.value === 'empty') return t('finance.money.pasteEmpty')
  const v = props.modelValue
  if (v === null) return ''
  if (v < props.min) return t('finance.money.min')
  if (v > props.max) return t('finance.money.max', { max: formatSom(props.max) })
  return ''
})
const words = computed(() => {
  const v = props.modelValue
  if (!props.showWords || v === null || v < props.min || v > props.max) return ''
  const w = somInWords(v)
  return `${w.charAt(0).toUpperCase()}${w.slice(1)} ${t('finance.money.unit')}`
})
const describedBy = computed(() => {
  const ids: string[] = []
  if (words.value) ids.push(`${inputId}-words`)
  if (errorText.value) ids.push(`${inputId}-error`)
  return ids.join(' ') || undefined
})
</script>

<template>
  <div>
    <label v-if="label" :for="inputId" class="mb-1.5 block text-sm font-medium text-fg">
      {{ label }}
    </label>
    <div class="relative">
      <input
        :id="inputId"
        ref="el"
        :value="display"
        type="text"
        inputmode="numeric"
        autocomplete="off"
        spellcheck="false"
        :disabled="disabled"
        :placeholder="placeholder"
        :aria-label="label ? undefined : ariaLabel"
        :aria-invalid="errorText ? 'true' : undefined"
        :aria-describedby="describedBy"
        class="w-full rounded-lg border bg-surface text-right font-semibold tabular-nums text-fg outline-none transition-colors placeholder:text-fg-muted/50 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/30 disabled:cursor-not-allowed disabled:opacity-60"
        :class="[
          large ? 'h-14 pl-4 text-3xl' : 'h-10 pl-3 text-base',
          suffix ? (large ? 'pr-16' : 'pr-14') : 'pr-3',
          errorText ? 'border-danger' : 'border-border',
        ]"
        data-testid="money-input"
        @input="onInput"
        @beforeinput="onBeforeInput"
        @paste="onPaste"
      />
      <span
        v-if="suffix"
        class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm font-medium text-fg-muted"
        aria-hidden="true"
      >
        {{ suffix }}
      </span>
    </div>
    <p
      v-if="showWords"
      :id="`${inputId}-words`"
      class="mt-1.5 min-h-5 text-sm text-fg-muted"
      aria-live="polite"
      data-testid="money-words"
    >
      {{ words }}
    </p>
    <p
      v-if="errorText"
      :id="`${inputId}-error`"
      class="mt-1 text-sm text-danger"
      role="alert"
      data-testid="money-error"
    >
      {{ errorText }}
    </p>
  </div>
</template>
