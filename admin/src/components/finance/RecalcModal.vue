<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Lock } from 'lucide-vue-next'
import { isApiError } from '@/api/errors'
import { financeApi, type RecalcPreview, type RecalcResult } from '@/api/finance.api'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseCheckbox from '@/components/ui/BaseCheckbox.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { useFinanceAccess } from '@/composables/useFinanceAccess'
import { useIdempotencyKey } from '@/composables/useIdempotencyKey'
import { useToast } from '@/composables/useToast'
import { financeErrorMessage } from '@/utils/financeErrors'
import { formatSignedSom, formatSom } from '@/utils/money'

/**
 * Qayta hisob (finance.approve): hisoblangan oylarning yangi summasi bilan farqi. Tasdiqlash jurnalga
 * "tuzatish" yozuvlarini qo'shadi. Qoidalar:
 *  - Σ|farq| chegaradan katta bo'lsa FAQAT superadmin tasdiqlaydi (boshqalarda tugma o'chiq + sabab);
 *  - kalit oyna ochilganda yangilanadi, jami o'zgarganda va muvaffaqiyatdan keyin almashadi;
 *    tarmoq/5xx xatosidan keyin qayta bosish SHU kalit bilan ketadi (ikki marta yozilmaydi);
 *  - 409 (natija o'zgargan) — yangi preview avtomatik yuklanadi va tushuntirish ko'rsatiladi;
 *  - farq yo'q, lekin belgi turibdi — "belgini olib tashlash" (expectedTotal = 0).
 */
const props = defineProps<{
  open: boolean
  contractId: string
  contractNumber?: string
  /** Shartnomada "qayta hisob kutilmoqda" belgisi bor */
  pending?: boolean
}>()
const emit = defineEmits<{ close: []; done: [result: RecalcResult] }>()

const { t } = useI18n()
const toast = useToast()
const access = useFinanceAccess()

const preview = ref<RecalcPreview | null>(null)
const loading = ref(false)
const loadError = ref('')
const serverError = ref('')
const notice = ref('')
const submitting = ref(false)
const showZero = ref(false)
const { key, rotate } = useIdempotencyKey(() => `${props.contractId}|${preview.value?.total ?? ''}`)
let seq = 0

async function loadPreview() {
  const my = ++seq
  loading.value = true
  loadError.value = ''
  try {
    const p = await financeApi.recalcPreview(props.contractId)
    if (my !== seq) return
    preview.value = p
  } catch (e) {
    if (my !== seq) return
    preview.value = null
    loadError.value = financeErrorMessage(e, t)
  } finally {
    if (my === seq) loading.value = false
  }
}

watch(
  () => [props.open, props.contractId] as const,
  ([o]) => {
    if (!o) {
      seq++
      return
    }
    preview.value = null
    showZero.value = false
    serverError.value = ''
    notice.value = ''
    submitting.value = false
    rotate()
    void loadPreview()
  },
  { immediate: true },
)

const locked = computed(() => !!preview.value?.requiresSuperadmin && !access.isSuperadmin.value)
const noDiff = computed(() => !!preview.value && preview.value.months === 0)
const rows = computed(() => {
  const all = preview.value?.rows ?? []
  return showZero.value ? all : all.filter((r) => r.delta !== 0)
})
const canConfirm = computed(
  () =>
    !!preview.value &&
    !loading.value &&
    !submitting.value &&
    !locked.value &&
    (preview.value.months > 0 || !!props.pending),
)
const confirmText = computed(() => {
  const p = preview.value
  if (!p) return t('finance.recalc.confirm')
  if (p.months === 0) return t('finance.recalc.clearMark')
  return t('finance.recalc.confirmWith', { total: formatSignedSom(p.total) })
})
const tone = (n: number) => (n < 0 ? 'text-danger' : n > 0 ? 'text-success' : 'text-fg')

async function onConfirm() {
  const p = preview.value
  if (!canConfirm.value || !p) return
  submitting.value = true
  serverError.value = ''
  notice.value = ''
  try {
    const res = await financeApi.recalcConfirm(props.contractId, {
      idempotencyKey: key.value,
      expectedTotal: p.total,
    })
    rotate()
    toast.success(t(p.months === 0 ? 'finance.recalc.markCleared' : 'finance.recalc.done'))
    emit('done', res)
    emit('close')
  } catch (e) {
    if (isApiError(e) && e.status === 409) {
      // Natija o'zgargan: eski summa bilan tasdiqlanmaydi, yangi preview ko'rsatiladi
      rotate()
      notice.value = t('finance.recalc.changed')
      submitting.value = false
      await loadPreview()
      return
    }
    // Kalit o'zgarmaydi: tarmoq/5xx dan keyin qayta bosish shu kalit bilan
    serverError.value = financeErrorMessage(e, t)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <BaseModal
    :open="open"
    :title="t('finance.recalc.title', { no: contractNumber ?? '' })"
    :description="t('finance.recalc.description')"
    size="lg"
    persistent
    @close="emit('close')"
  >
    <div class="space-y-3">
      <Skeleton v-if="loading && !preview" class="h-40 w-full" />
      <p
        v-else-if="loadError && !preview"
        class="rounded-lg bg-danger-soft p-3 text-sm text-danger"
        role="alert"
        data-testid="recalc-load-error"
      >
        {{ loadError }}
      </p>
      <template v-else-if="preview">
        <p
          v-if="notice"
          class="rounded-lg border border-warning/40 bg-warning-soft p-3 text-sm text-fg"
          role="status"
          data-testid="recalc-notice"
        >
          {{ notice }}
        </p>
        <div class="grid gap-2 sm:grid-cols-3" data-testid="recalc-totals">
          <div class="rounded-lg border border-border bg-surface-muted/60 p-3">
            <p class="text-xs text-fg-muted">{{ t('finance.recalc.kpiMonths') }}</p>
            <p class="mt-1 text-lg font-semibold tabular-nums text-fg" data-testid="recalc-months">
              {{ preview.months }}
            </p>
          </div>
          <div class="rounded-lg border border-border bg-surface-muted/60 p-3">
            <p class="text-xs text-fg-muted">{{ t('finance.recalc.kpiTotal') }}</p>
            <p
              class="mt-1 text-lg font-semibold tabular-nums"
              :class="tone(preview.total)"
              data-testid="recalc-total"
            >
              {{ formatSignedSom(preview.total) }}
            </p>
          </div>
          <div class="rounded-lg border border-border bg-surface-muted/60 p-3">
            <p class="text-xs text-fg-muted">{{ t('finance.recalc.kpiAbs') }}</p>
            <p class="mt-1 text-lg font-semibold tabular-nums text-fg" data-testid="recalc-abs">
              {{ formatSom(preview.absTotal) }} / {{ formatSom(preview.threshold) }}
            </p>
          </div>
        </div>

        <p v-if="noDiff" class="py-2 text-sm text-fg-muted" data-testid="recalc-nodiff">
          {{ pending ? t('finance.recalc.noDiffPending') : t('finance.recalc.noDiff') }}
        </p>
        <div v-else class="overflow-x-auto rounded-lg border border-border">
          <table class="w-full min-w-[440px] text-sm" data-testid="recalc-table">
            <thead>
              <tr
                class="border-b border-border bg-surface-muted/60 text-left text-xs text-fg-muted"
              >
                <th scope="col" class="px-3 py-2 font-medium">
                  {{ t('finance.student.colMonth') }}
                </th>
                <th scope="col" class="px-3 py-2 text-right font-medium">
                  {{ t('finance.recalc.colCurrent') }}
                </th>
                <th scope="col" class="px-3 py-2 text-right font-medium">
                  {{ t('finance.recalc.colNew') }}
                </th>
                <th scope="col" class="px-3 py-2 text-right font-medium">
                  {{ t('finance.recalc.colDelta') }}
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              <tr v-for="r in rows" :key="r.period" data-testid="recalc-row">
                <td class="px-3 py-2 font-medium text-fg">{{ r.period }}</td>
                <td class="px-3 py-2 text-right tabular-nums text-fg-muted">
                  {{ formatSom(r.currentNet) }}
                </td>
                <td class="px-3 py-2 text-right tabular-nums text-fg">{{ formatSom(r.newNet) }}</td>
                <td class="px-3 py-2 text-right font-medium tabular-nums" :class="tone(r.delta)">
                  {{ formatSignedSom(r.delta) }}
                </td>
              </tr>
              <tr v-if="rows.length === 0">
                <td colspan="4" class="px-3 py-4 text-center text-fg-muted">
                  {{ t('finance.recalc.noChangedRows') }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <BaseCheckbox
          v-if="!noDiff"
          v-model="showZero"
          :label="t('finance.recalc.showZero')"
          data-testid="recalc-show-zero"
        />

        <div
          v-if="locked"
          class="flex items-start gap-2 rounded-lg border border-dashed border-border bg-surface-muted p-3 text-sm text-fg"
          role="status"
          data-testid="recalc-locked"
        >
          <Lock class="mt-0.5 h-4 w-4 shrink-0 text-fg-muted" aria-hidden="true" />
          <p>
            {{
              t('finance.recalc.superOnly', {
                abs: formatSom(preview.absTotal),
                threshold: formatSom(preview.threshold),
              })
            }}
          </p>
        </div>
      </template>
      <p
        v-if="serverError"
        class="whitespace-pre-line rounded-lg bg-danger-soft p-3 text-sm text-danger"
        role="alert"
        data-testid="recalc-error"
      >
        {{ serverError }}
      </p>
    </div>
    <template #footer>
      <span class="mr-auto hidden text-xs text-fg-muted sm:block">
        {{ t('finance.recalc.recheckNote') }}
      </span>
      <BaseButton
        variant="secondary"
        :disabled="submitting"
        data-testid="recalc-later"
        @click="emit('close')"
      >
        {{ t('finance.recalc.later') }}
      </BaseButton>
      <BaseButton
        :loading="submitting"
        :disabled="!canConfirm"
        data-testid="recalc-confirm"
        @click="onConfirm"
      >
        {{ confirmText }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
