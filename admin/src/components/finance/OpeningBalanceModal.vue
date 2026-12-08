<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { AlertTriangle } from 'lucide-vue-next'
import { isApiError } from '@/api/errors'
import { financeApi, type LedgerRow, type OpeningKind } from '@/api/finance.api'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { useFinanceAccess } from '@/composables/useFinanceAccess'
import { useIdempotencyKey } from '@/composables/useIdempotencyKey'
import { useFinanceSettingsStore } from '@/stores/financeSettings'
import { financeErrorMessage } from '@/utils/financeErrors'
import { formatDate } from '@/utils/format'
import { formatSom, validateSom } from '@/utils/money'
import BalanceText from './BalanceText.vue'
import MoneyInput from './MoneyInput.vue'

/**
 * Boshlang'ich qoldiq (finance.approve): qarz yoki avans, bir o'quvchiga faqat bitta FAOL yozuv.
 *  - Faol yo'q: Qarz/Avans, summa, izoh, natija qoldiq oldindan ko'rinishi, saqlash.
 *  - Faol bor: yozuv ko'rsatiladi + "Storno qilish" (sabab majburiy); storno'dan keyin yangisini kiritish mumkin.
 * Faol yozuv o'quvchi jurnalidan topiladi (type=opening_balance, reversed=false): backend alohida maydon bermaydi.
 * Chegaradan (twoPersonThreshold) katta summa superadmin bo'lmasa ogohlantiriladi; server 403 xabari aynan ko'rsatiladi.
 * Kalit: forma ochilganda bitta; maydon o'zgarsa yoki muvaffaqiyatdan keyin yangilanadi; xatodan keyin SHU kalit.
 */
const props = defineProps<{
  open: boolean
  studentId: string
  studentName: string
  /** Hozirgi qoldiq (+ qarz, - avans) */
  balance: number
}>()
const emit = defineEmits<{ close: []; done: [kind: 'create' | 'reverse'] }>()

const { t } = useI18n()
const access = useFinanceAccess()
const settings = useFinanceSettingsStore()
const noteId = useId()
const reasonId = useId()

const MAX_OPENING_SOM = 1_000_000_000

const scanning = ref(false)
const active = ref<LedgerRow | null>(null)
const baseBalance = ref<number | null>(null)
const mode = ref<'form' | 'reverse'>('form')
const kind = ref<OpeningKind>('debt')
const amount = ref<number | null>(null)
const note = ref('')
const reason = ref('')
const submitting = ref(false)
const serverError = ref('')
const notice = ref('')
let seq = 0

const { key, rotate } = useIdempotencyKey(
  () => `${props.studentId}|${kind.value}|${amount.value ?? ''}|${note.value.trim()}`,
)

/** Faol boshlang'ich qoldiq va joriy qoldiq: bitta balance so'rovidan */
async function scan() {
  const my = ++seq
  scanning.value = true
  active.value = null
  try {
    const b = await financeApi.balance(props.studentId)
    if (my !== seq) return
    active.value = b.activeOpening ?? null
    baseBalance.value = b.balance
  } catch (e) {
    if (my !== seq) return
    serverError.value = financeErrorMessage(e, t)
  } finally {
    if (my === seq) scanning.value = false
  }
}

watch(
  () => props.open,
  (o) => {
    if (!o) {
      seq++
      return
    }
    mode.value = 'form'
    kind.value = 'debt'
    amount.value = null
    note.value = ''
    reason.value = ''
    serverError.value = ''
    notice.value = ''
    submitting.value = false
    baseBalance.value = null
    rotate()
    void scan()
  },
  { immediate: true },
)

const base = computed(() => baseBalance.value ?? props.balance)
const signed = computed(() => (amount.value ?? 0) * (kind.value === 'debt' ? 1 : -1))
const after = computed(() => base.value + signed.value)

const trimmedNote = computed(() => note.value.trim())
const noteOk = computed(() => trimmedNote.value.length <= 300)
const valid = computed(
  () =>
    amount.value !== null && validateSom(amount.value, MAX_OPENING_SOM) === null && noteOk.value,
)
const trimmedReason = computed(() => reason.value.trim())
const reasonOk = computed(
  () => trimmedReason.value.length >= 3 && trimmedReason.value.length <= 300,
)

const threshold = computed(() => settings.twoPersonThreshold)
const overLimit = (abs: number) => abs > threshold.value && !access.isSuperadmin.value
const formOver = computed(() => amount.value !== null && overLimit(amount.value))
const activeAbs = computed(() => Math.abs(active.value?.amount ?? 0))
const activeKind = computed<OpeningKind>(() =>
  (active.value?.amount ?? 0) > 0 ? 'debt' : 'advance',
)
const reverseOver = computed(() => overLimit(activeAbs.value))

const KINDS: OpeningKind[] = ['debt', 'advance']
const busy = computed(() => submitting.value || scanning.value)

async function onSave() {
  if (busy.value || !valid.value || amount.value === null) return
  submitting.value = true
  serverError.value = ''
  try {
    await financeApi.createOpening(props.studentId, {
      kind: kind.value,
      amount: amount.value,
      ...(trimmedNote.value ? { note: trimmedNote.value } : {}),
      idempotencyKey: key.value,
    })
    rotate()
    emit('done', 'create')
    emit('close')
  } catch (e) {
    serverError.value = financeErrorMessage(e, t)
    // 409: o'quvchida faol qoldiq paydo bo'lgan bo'lishi mumkin: balance qayta o'qiladi
    if (isApiError(e) && e.status === 409) {
      submitting.value = false
      const msg = serverError.value
      await scan()
      serverError.value = msg
    }
  } finally {
    submitting.value = false
  }
}

function startReverse() {
  reason.value = ''
  serverError.value = ''
  mode.value = 'reverse'
}

async function onReverse() {
  const entry = active.value
  if (busy.value || !reasonOk.value || !entry) return
  submitting.value = true
  serverError.value = ''
  try {
    await financeApi.reverseOpening(entry.id, trimmedReason.value)
    emit('done', 'reverse')
    // Yangi qoldiq va faol yozuv holati: serverdan
    await scan()
    mode.value = 'form'
    notice.value = t('finance.opening.reversed')
    rotate()
  } catch (e) {
    serverError.value = financeErrorMessage(e, t)
  } finally {
    submitting.value = false
  }
}

const activeDate = computed(() =>
  formatDate(active.value?.businessDate ?? active.value?.createdAt ?? null),
)
</script>

<template>
  <BaseModal
    :open="open"
    :title="t('finance.opening.title')"
    :description="studentName"
    size="sm"
    persistent
    @close="emit('close')"
  >
    <div class="space-y-3">
      <p
        v-if="notice"
        class="rounded-lg border border-success/40 bg-success-soft p-3 text-sm text-fg"
        role="status"
        data-testid="opening-notice"
      >
        {{ notice }}
      </p>

      <p v-if="scanning" class="text-sm text-fg-muted" role="status" data-testid="opening-scanning">
        {{ t('finance.opening.checking') }}
      </p>

      <!-- FAOL YOZUV -->
      <template v-else-if="active && mode === 'form'">
        <section
          class="rounded-lg border border-border bg-surface-muted p-3"
          data-testid="opening-active"
        >
          <h3 class="text-sm font-semibold text-fg">{{ t('finance.opening.activeTitle') }}</h3>
          <dl class="mt-2 space-y-1.5 text-sm">
            <div class="flex justify-between gap-3">
              <dt class="text-fg-muted">{{ t('finance.opening.kind') }}</dt>
              <dd class="font-medium text-fg" data-testid="opening-active-kind">
                {{ t(`finance.opening.kinds.${activeKind}`) }}
              </dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-fg-muted">{{ t('finance.opening.amount') }}</dt>
              <dd class="font-semibold tabular-nums text-fg" data-testid="opening-active-amount">
                {{ formatSom(activeAbs) }} {{ t('finance.money.unit') }}
              </dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-fg-muted">{{ t('finance.opening.date') }}</dt>
              <dd class="text-fg">{{ activeDate }}</dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-fg-muted">{{ t('finance.opening.note') }}</dt>
              <dd class="break-words text-right text-fg">{{ active.note || '—' }}</dd>
            </div>
          </dl>
        </section>
        <p class="text-sm text-fg-muted">{{ t('finance.opening.activeHint') }}</p>
        <p
          v-if="reverseOver"
          class="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning-soft p-3 text-sm text-fg"
          role="alert"
          data-testid="opening-over-reverse"
        >
          <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {{ t('finance.opening.overThreshold', { limit: formatSom(threshold) }) }}
        </p>
      </template>

      <!-- STORNO -->
      <template v-else-if="active && mode === 'reverse'">
        <p class="text-sm text-fg" data-testid="opening-reverse-info">
          {{
            t('finance.opening.reverseInfo', {
              kind: t(`finance.opening.kinds.${activeKind}`),
              amount: formatSom(activeAbs),
            })
          }}
        </p>
        <div>
          <label :for="reasonId" class="mb-1.5 block text-sm font-medium text-fg">
            {{ t('finance.reverse.reason') }}
          </label>
          <textarea
            :id="reasonId"
            v-model="reason"
            rows="3"
            maxlength="300"
            :disabled="submitting"
            :placeholder="t('finance.reverse.reasonPlaceholder')"
            class="w-full rounded-lg border border-border bg-surface p-3 text-sm text-fg outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/30"
            data-testid="opening-reason"
          />
          <p v-if="reason !== '' && !reasonOk" class="mt-1 text-sm text-danger">
            {{ t('finance.reverse.reasonRule') }}
          </p>
        </div>
      </template>

      <!-- YANGI KIRITISH -->
      <form v-else class="space-y-3" @submit.prevent="onSave">
        <div>
          <p :id="`${noteId}-kind`" class="mb-1.5 text-sm font-medium text-fg">
            {{ t('finance.opening.kind') }}
          </p>
          <div
            class="flex rounded-lg bg-surface-muted p-1"
            role="radiogroup"
            :aria-labelledby="`${noteId}-kind`"
          >
            <button
              v-for="k in KINDS"
              :key="k"
              type="button"
              role="radio"
              :aria-checked="kind === k"
              :disabled="submitting"
              class="flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
              :class="
                kind === k
                  ? 'bg-surface text-primary-700 shadow-card'
                  : 'text-fg-muted hover:text-fg'
              "
              :data-testid="`opening-kind-${k}`"
              @click="kind = k"
            >
              {{ t(`finance.opening.kinds.${k}`) }}
            </button>
          </div>
          <p class="mt-1 text-xs text-fg-muted">{{ t(`finance.opening.kindHint.${kind}`) }}</p>
        </div>
        <MoneyInput
          v-model="amount"
          :label="t('finance.opening.amount')"
          :max="MAX_OPENING_SOM"
          :suffix="t('finance.money.unit')"
          :disabled="submitting"
        />
        <div>
          <label :for="noteId" class="mb-1.5 block text-sm font-medium text-fg">
            {{ t('finance.opening.noteOptional') }}
          </label>
          <textarea
            :id="noteId"
            v-model="note"
            rows="2"
            maxlength="300"
            :disabled="submitting"
            class="w-full rounded-lg border border-border bg-surface p-3 text-sm text-fg outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/30"
            data-testid="opening-note"
          />
        </div>
        <dl
          class="space-y-1 rounded-lg bg-surface-muted p-3 text-sm"
          data-testid="opening-preview"
          aria-live="polite"
        >
          <div class="flex justify-between gap-3">
            <dt class="text-fg-muted">{{ t('finance.opening.current') }}</dt>
            <dd data-testid="opening-current"><BalanceText :balance="base" with-unit /></dd>
          </div>
          <div class="flex justify-between gap-3">
            <dt class="text-fg-muted">{{ t('finance.opening.after') }}</dt>
            <dd data-testid="opening-after"><BalanceText :balance="after" with-unit /></dd>
          </div>
        </dl>
        <p
          v-if="formOver"
          class="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning-soft p-3 text-sm text-fg"
          role="alert"
          data-testid="opening-over"
        >
          <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {{ t('finance.opening.overThreshold', { limit: formatSom(threshold) }) }}
        </p>
        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true" />
      </form>

      <p
        v-if="serverError"
        class="whitespace-pre-line rounded-lg bg-danger-soft p-3 text-sm text-danger"
        role="alert"
        data-testid="opening-error"
      >
        {{ serverError }}
      </p>
    </div>

    <template #footer>
      <template v-if="mode === 'reverse'">
        <BaseButton
          variant="secondary"
          :disabled="submitting"
          data-testid="opening-reverse-back"
          @click="mode = 'form'"
        >
          {{ t('finance.bulkCreate.back') }}
        </BaseButton>
        <BaseButton
          variant="danger"
          :loading="submitting"
          :disabled="!reasonOk || busy"
          data-testid="opening-reverse-submit"
          @click="onReverse"
        >
          {{ t('finance.reverse.confirm') }}
        </BaseButton>
      </template>
      <template v-else>
        <BaseButton variant="secondary" :disabled="submitting" @click="emit('close')">
          {{ t('common.cancel') }}
        </BaseButton>
        <BaseButton
          v-if="active"
          variant="danger"
          :disabled="busy"
          data-testid="opening-reverse"
          @click="startReverse"
        >
          {{ t('finance.opening.reverse') }}
        </BaseButton>
        <BaseButton
          v-else
          :loading="submitting"
          :disabled="!valid || busy"
          data-testid="opening-submit"
          @click="onSave"
        >
          {{ t('finance.opening.save') }}
        </BaseButton>
      </template>
    </template>
  </BaseModal>
</template>
