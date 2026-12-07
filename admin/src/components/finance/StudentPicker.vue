<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { onKeyStroke } from '@vueuse/core'
import { Loader2, Search, X } from 'lucide-vue-next'
import { financeApi, type FinanceStudentHit } from '@/api/finance.api'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import { financeErrorMessage } from '@/utils/financeErrors'
import { formatSom } from '@/utils/money'
import { initials } from '@/utils/format'
import BalanceText from './BalanceText.vue'

/**
 * Kassa: o'quvchi qidiruvi (debounce 250ms, "/" bilan fokus) va tanlangan o'quvchi qatori.
 * Shartnomasiz o'quvchi kulrang va tanlanmaydi.
 */
const props = defineProps<{ modelValue: FinanceStudentHit | null; disabled?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: FinanceStudentHit | null] }>()

const { t } = useI18n()
const listId = useId()
const input = ref<HTMLInputElement | null>(null)
const query = ref('')
const results = ref<FinanceStudentHit[]>([])
const loading = ref(false)
const errorText = ref('')
const searched = ref(false)
const active = ref(-1)
const open = ref(false)

const DEBOUNCE_MS = 250
let timer: ReturnType<typeof setTimeout> | null = null
let seq = 0

function schedule(q: string) {
  if (timer) clearTimeout(timer)
  const text = q.trim()
  if (!text) {
    seq++
    results.value = []
    searched.value = false
    loading.value = false
    errorText.value = ''
    return
  }
  timer = setTimeout(() => void run(text), DEBOUNCE_MS)
}

async function run(text: string) {
  const my = ++seq
  loading.value = true
  errorText.value = ''
  try {
    const list = await financeApi.search(text, 10)
    if (my !== seq) return // eskirgan javob
    results.value = list
    searched.value = true
    active.value = list.findIndex((s) => !!s.activeContract)
  } catch (e) {
    if (my !== seq) return
    results.value = []
    errorText.value = financeErrorMessage(e, t)
  } finally {
    if (my === seq) loading.value = false
  }
}

watch(query, (q) => {
  open.value = true
  schedule(q)
})
onBeforeUnmount(() => {
  if (timer) clearTimeout(timer)
  seq++
})

const selectable = (s: FinanceStudentHit) => !!s.activeContract

function pick(s: FinanceStudentHit) {
  if (!selectable(s) || props.disabled) return
  emit('update:modelValue', s)
  query.value = ''
  results.value = []
  searched.value = false
  open.value = false
}

function move(dir: 1 | -1) {
  const n = results.value.length
  if (!n) return
  let i = active.value
  for (let step = 0; step < n; step++) {
    i = (i + dir + n) % n
    if (selectable(results.value[i]!)) {
      active.value = i
      return
    }
  }
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    move(1)
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    move(-1)
  } else if (e.key === 'Enter') {
    const s = results.value[active.value]
    if (s) {
      e.preventDefault()
      pick(s)
    }
  } else if (e.key === 'Escape') {
    open.value = false
  }
}

// "/" — qidiruvga fokus (matn kiritilayotgan joyda emas)
onKeyStroke('/', (e) => {
  const el = e.target as HTMLElement | null
  if (e.ctrlKey || e.metaKey || e.altKey) return
  if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
  if (props.modelValue || props.disabled) return
  e.preventDefault()
  input.value?.focus()
})

async function clear() {
  emit('update:modelValue', null)
  await nextTick()
  input.value?.focus()
}

const showList = computed(
  () => open.value && !props.modelValue && (loading.value || searched.value || !!errorText.value),
)
const contract = computed(() => props.modelValue?.activeContract ?? null)
</script>

<template>
  <div>
    <div
      v-if="modelValue"
      class="flex items-center gap-3 rounded-xl border border-border bg-surface-muted p-3"
      data-testid="selected-student"
    >
      <span
        class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-100 text-sm font-semibold text-primary-700"
        aria-hidden="true"
      >
        {{ initials(modelValue.fullName) }}
      </span>
      <div class="min-w-0 flex-1">
        <div class="flex flex-wrap items-center gap-2">
          <span class="truncate font-semibold text-fg">{{ modelValue.fullName }}</span>
          <BaseBadge tone="primary">{{ modelValue.className }}</BaseBadge>
        </div>
        <p v-if="contract" class="mt-0.5 text-sm text-fg-muted">
          {{
            t('finance.cash.contractLine', {
              no: contract.number,
              amount: formatSom(contract.monthlyAmount),
              discount: contract.discountPercent,
            })
          }}
        </p>
      </div>
      <div class="shrink-0 text-right text-sm">
        <BalanceText :balance="modelValue.balance" />
      </div>
      <button
        type="button"
        class="rounded-lg p-2 text-fg-muted hover:bg-surface hover:text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
        :aria-label="t('finance.cash.changeStudent')"
        :title="t('finance.cash.changeStudent')"
        :disabled="disabled"
        data-testid="clear-student"
        @click="clear"
      >
        <X class="h-4 w-4" aria-hidden="true" />
      </button>
    </div>

    <div v-else class="relative">
      <label :for="`${listId}-q`" class="mb-1.5 block text-sm font-medium text-fg">
        {{ t('finance.cash.searchLabel') }}
      </label>
      <div class="relative">
        <Search
          class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted"
          aria-hidden="true"
        />
        <input
          :id="`${listId}-q`"
          ref="input"
          v-model="query"
          type="text"
          role="combobox"
          autocomplete="off"
          :disabled="disabled"
          :placeholder="t('finance.cash.searchPlaceholder')"
          :aria-expanded="showList"
          :aria-controls="listId"
          :aria-activedescendant="active >= 0 ? `${listId}-${active}` : undefined"
          class="h-11 w-full rounded-lg border border-border bg-surface pl-9 pr-16 text-sm text-fg outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/30 disabled:opacity-60"
          data-testid="student-search"
          @keydown="onKeydown"
          @focus="open = true"
        />
        <Loader2
          v-if="loading"
          class="absolute right-10 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-fg-muted"
          aria-hidden="true"
        />
        <kbd
          class="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-border px-1.5 text-xs text-fg-muted sm:block"
          aria-hidden="true"
        >
          /
        </kbd>
      </div>
      <ul
        v-show="showList"
        :id="listId"
        role="listbox"
        class="mt-2 max-h-80 divide-y divide-border overflow-auto rounded-lg border border-border bg-surface"
        data-testid="student-results"
      >
        <li
          v-for="(s, i) in results"
          :id="`${listId}-${i}`"
          :key="s.studentId"
          role="option"
          :aria-selected="i === active"
          :aria-disabled="!selectable(s)"
          class="flex items-center justify-between gap-3 px-3 py-2.5 text-sm"
          :class="[
            selectable(s)
              ? 'cursor-pointer hover:bg-surface-muted'
              : 'cursor-not-allowed opacity-60',
            i === active && selectable(s) && 'bg-primary-50',
          ]"
          data-testid="student-option"
          @click="pick(s)"
          @mousemove="selectable(s) && (active = i)"
        >
          <span class="min-w-0 truncate">
            <span class="font-medium text-fg">{{ s.fullName }}</span>
            <span class="text-fg-muted"> · {{ s.className }}</span>
          </span>
          <BaseBadge v-if="!selectable(s)" tone="neutral">
            {{ t('finance.cash.noContract') }}
          </BaseBadge>
          <BaseBadge v-else-if="s.balance > 0" tone="danger">
            {{ t('finance.balance.debt') }} {{ formatSom(s.balance) }}
          </BaseBadge>
          <BaseBadge v-else-if="s.balance < 0" tone="success">
            {{ t('finance.balance.advance') }} {{ formatSom(-s.balance) }}
          </BaseBadge>
          <BaseBadge v-else tone="neutral">{{ t('finance.balance.zero') }}</BaseBadge>
        </li>
        <li
          v-if="!loading && searched && results.length === 0 && !errorText"
          class="px-3 py-3 text-sm text-fg-muted"
        >
          {{ t('finance.cash.noResults') }}
        </li>
        <li v-if="errorText" class="px-3 py-3 text-sm text-danger" role="alert">
          {{ errorText }}
        </li>
      </ul>
    </div>
  </div>
</template>
