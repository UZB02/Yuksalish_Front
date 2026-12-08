<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet } from 'lucide-vue-next'
import { isApiError } from '@/api/errors'
import {
  financeApi,
  type OpeningImportPreview,
  type OpeningImportResult,
  type OpeningImportRow,
  type OpeningRowStatus,
} from '@/api/finance.api'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { useFinanceAccess } from '@/composables/useFinanceAccess'
import { useIdempotencyKey } from '@/composables/useIdempotencyKey'
import { financeErrorMessage } from '@/utils/financeErrors'
import { formatDateTime } from '@/utils/format'
import { formatSom } from '@/utils/money'

/**
 * Boshlang'ich qoldiq importi ustasi (finance.approve), 3 qadam:
 *  1. Shablonni yuklab olish + .xlsx tanlash;
 *  2. Tekshiruv (hech narsa yozilmaydi): jami qarz/avans, ok/exists/error, jadval, xatolar fayli;
 *     tasdiq matni "N ta o'quvchiga jami X qarz, Y avans yoziladi" va "Tasdiqlash";
 *  3. Natija.
 * Kalit: usta ochilganda bitta; faqat YANGI preview (previewHash o'zgarishi) yoki muvaffaqiyatdan keyin yangilanadi;
 * tarmoq/5xx dan keyin qayta bosish SHU kalit bilan. 409 (ro'yxat o'zgargan) — "Qayta tekshirish": fayl
 * xotirada saqlanadi, qayta tanlanmaydi; tasdiq faqat yangi natijani ko'rgach.
 */
const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: []; done: [result: OpeningImportResult] }>()

const { t } = useI18n()
const access = useFinanceAccess()

const ROW_CAP = 200

const step = ref<1 | 2 | 3>(1)
const file = ref<File | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const downloading = ref(false)
const previewing = ref(false)
const preview = ref<OpeningImportPreview | null>(null)
const filter = ref<'all' | OpeningRowStatus>('all')
const submitting = ref(false)
const stale = ref(false)
const serverError = ref('')
const notice = ref('')
const result = ref<OpeningImportResult | null>(null)
const errorsDownloading = ref(false)
let seq = 0

const { key, rotate } = useIdempotencyKey(() => preview.value?.previewHash ?? '')

watch(
  () => props.open,
  (o) => {
    if (!o) {
      seq++
      return
    }
    step.value = 1
    file.value = null
    preview.value = null
    result.value = null
    filter.value = 'all'
    stale.value = false
    serverError.value = ''
    notice.value = ''
    submitting.value = false
    previewing.value = false
    if (fileInput.value) fileInput.value.value = ''
    rotate()
  },
  { immediate: true },
)
onBeforeUnmount(() => seq++)

function onFile(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0] ?? null
  file.value = f
  // Yangi fayl: eski tekshiruv yaroqsiz
  seq++
  preview.value = null
  stale.value = false
  serverError.value = ''
  notice.value = ''
}

async function downloadTemplate() {
  if (downloading.value) return
  downloading.value = true
  serverError.value = ''
  try {
    await financeApi.openingTemplate()
  } catch (e) {
    serverError.value = financeErrorMessage(e, t)
  } finally {
    downloading.value = false
  }
}

async function loadPreview(): Promise<boolean> {
  const f = file.value
  if (!f) return false
  const my = ++seq
  previewing.value = true
  serverError.value = ''
  try {
    const p = await financeApi.openingImportPreview(f)
    if (my !== seq) return false
    preview.value = p
    filter.value = 'all'
    return true
  } catch (e) {
    if (my !== seq) return false
    preview.value = null
    serverError.value = financeErrorMessage(e, t)
    return false
  } finally {
    if (my === seq) previewing.value = false
  }
}

async function runPreview() {
  if (!file.value || previewing.value) return
  notice.value = ''
  stale.value = false
  if (await loadPreview()) step.value = 2
}

/** 409 dan keyin: o'sha fayl bilan qayta tekshirish (yangi hash -> yangi kalit) */
async function recheck() {
  if (previewing.value || submitting.value) return
  notice.value = ''
  stale.value = false
  if (await loadPreview()) notice.value = t('finance.openingImport.changed')
}

const summary = computed(() => preview.value?.summary ?? null)
const okCount = computed(() => summary.value?.ok ?? 0)
const blockedBySuper = computed(
  () => !!preview.value?.needsSuperadmin && !access.isSuperadmin.value,
)
const canConfirm = computed(
  () =>
    !!preview.value &&
    okCount.value > 0 &&
    !blockedBySuper.value &&
    !stale.value &&
    !submitting.value &&
    !previewing.value &&
    !result.value,
)

async function onConfirm() {
  const p = preview.value
  if (!canConfirm.value || !p) return
  submitting.value = true
  serverError.value = ''
  notice.value = ''
  try {
    const res = await financeApi.openingImportConfirm({
      importId: p.importId,
      previewHash: p.previewHash,
      idempotencyKey: key.value,
    })
    rotate()
    result.value = res
    step.value = 3
    emit('done', res)
  } catch (e) {
    if (isApiError(e) && e.status === 409) {
      // Ro'yxat o'zgargan: eski hash bilan tasdiqlanmaydi, yangi kalit; foydalanuvchi qayta tekshiradi
      rotate()
      stale.value = true
      serverError.value = t('finance.openingImport.staleMessage')
      return
    }
    // Kalit o'zgarmaydi: tarmoq/5xx dan keyin qayta bosish shu kalit bilan
    serverError.value = financeErrorMessage(e, t)
  } finally {
    submitting.value = false
  }
}

async function downloadErrors() {
  const p = preview.value
  if (!p || errorsDownloading.value) return
  errorsDownloading.value = true
  try {
    await financeApi.openingImportErrors(p.importId)
  } catch (e) {
    serverError.value = financeErrorMessage(e, t)
  } finally {
    errorsDownloading.value = false
  }
}

function back() {
  if (submitting.value || previewing.value) return
  if (step.value === 2) {
    step.value = 1
    stale.value = false
    serverError.value = ''
    notice.value = ''
  }
}

const FILTERS: Array<'all' | OpeningRowStatus> = ['all', 'ok', 'exists', 'error']
const countOf = (f: 'all' | OpeningRowStatus) =>
  f === 'all' ? (summary.value?.total ?? 0) : (summary.value?.[f] ?? 0)
const shownRows = computed<OpeningImportRow[]>(() => {
  const rows = preview.value?.rows ?? []
  return filter.value === 'all' ? rows : rows.filter((r) => r.status === filter.value)
})
const visibleRows = computed(() => shownRows.value.slice(0, ROW_CAP))
const TONE = { ok: 'success', exists: 'warning', error: 'danger' } as const

const confirmText = computed(() =>
  t('finance.openingImport.confirmText', {
    n: okCount.value,
    debt: formatSom(summary.value?.debtTotal ?? 0),
    advance: formatSom(summary.value?.advanceTotal ?? 0),
  }),
)
const stepKeys = ['step1', 'step2', 'step3'] as const
</script>

<template>
  <BaseModal
    :open="open"
    :title="t('finance.openingImport.title')"
    :description="t('finance.openingImport.note')"
    size="xl"
    persistent
    @close="emit('close')"
  >
    <ol
      class="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm"
      :aria-label="t('finance.bulkCreate.steps')"
      data-testid="oi-steps"
    >
      <li
        v-for="(k, i) in stepKeys"
        :key="k"
        class="flex items-center gap-2"
        :aria-current="step === i + 1 ? 'step' : undefined"
      >
        <span
          class="flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold"
          :class="
            step === i + 1
              ? 'bg-primary-600 text-white'
              : step > i + 1
                ? 'bg-success-soft text-success'
                : 'bg-surface-muted text-fg-muted'
          "
        >
          {{ i + 1 }}
        </span>
        <span :class="step === i + 1 ? 'font-medium text-fg' : 'text-fg-muted'">
          {{ t(`finance.openingImport.${k}`) }}
        </span>
      </li>
    </ol>

    <!-- 1-QADAM -->
    <div v-if="step === 1" class="space-y-4" data-testid="oi-step1">
      <section class="rounded-lg border border-border p-3">
        <p class="text-sm text-fg">{{ t('finance.openingImport.templateHint') }}</p>
        <BaseButton
          variant="secondary"
          class="mt-2"
          :loading="downloading"
          data-testid="oi-template"
          @click="downloadTemplate"
        >
          <Download class="h-4 w-4" aria-hidden="true" />
          {{ t('finance.openingImport.template') }}
        </BaseButton>
      </section>
      <section class="rounded-lg border border-border p-3">
        <label for="oi-file" class="mb-1.5 block text-sm font-medium text-fg">
          {{ t('finance.openingImport.file') }}
        </label>
        <input
          id="oi-file"
          ref="fileInput"
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          :disabled="previewing"
          class="block w-full text-sm text-fg file:mr-3 file:rounded-lg file:border file:border-border file:bg-surface file:px-3 file:py-2 file:text-sm file:font-medium file:text-fg hover:file:bg-surface-muted"
          data-testid="oi-file"
          @change="onFile"
        />
        <p v-if="file" class="mt-2 flex items-center gap-2 text-sm text-fg-muted">
          <FileSpreadsheet class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span class="break-all" data-testid="oi-file-name">{{ file.name }}</span>
        </p>
      </section>
    </div>

    <!-- 2-QADAM -->
    <div v-else-if="step === 2 && preview && summary" class="space-y-3" data-testid="oi-step2">
      <p
        v-if="notice"
        class="rounded-lg border border-warning/40 bg-warning-soft p-3 text-sm text-fg"
        role="status"
        data-testid="oi-notice"
      >
        {{ notice }}
      </p>
      <p
        v-if="preview.previouslyImported"
        class="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning-soft p-3 text-sm text-fg"
        role="alert"
        data-testid="oi-previous"
      >
        <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        {{
          t('finance.openingImport.previously', {
            date: formatDateTime(preview.previouslyImported),
          })
        }}
      </p>
      <p
        v-if="preview.needsSuperadmin"
        class="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning-soft p-3 text-sm text-fg"
        role="alert"
        data-testid="oi-super"
      >
        <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        {{
          access.isSuperadmin.value
            ? t('finance.openingImport.superOk', {
                n: summary.needsSuperadmin,
                limit: formatSom(preview.threshold),
              })
            : t('finance.openingImport.superBlocked', {
                n: summary.needsSuperadmin,
                limit: formatSom(preview.threshold),
              })
        }}
      </p>

      <dl
        class="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3 lg:grid-cols-5"
        data-testid="oi-cards"
      >
        <div class="rounded-lg border border-border p-3">
          <dt class="text-fg-muted">{{ t('finance.openingImport.debtTotal') }}</dt>
          <dd class="mt-0.5 font-semibold tabular-nums text-danger" data-testid="oi-debt">
            {{ formatSom(summary.debtTotal) }}
          </dd>
        </div>
        <div class="rounded-lg border border-border p-3">
          <dt class="text-fg-muted">{{ t('finance.openingImport.advanceTotal') }}</dt>
          <dd class="mt-0.5 font-semibold tabular-nums text-success" data-testid="oi-advance">
            {{ formatSom(summary.advanceTotal) }}
          </dd>
        </div>
        <div class="rounded-lg border border-border p-3">
          <dt class="text-fg-muted">{{ t('finance.openingImport.statusOk') }}</dt>
          <dd class="mt-0.5 font-semibold tabular-nums text-fg" data-testid="oi-ok">
            {{ summary.ok }}
          </dd>
        </div>
        <div class="rounded-lg border border-border p-3">
          <dt class="text-fg-muted">{{ t('finance.openingImport.statusExists') }}</dt>
          <dd class="mt-0.5 font-semibold tabular-nums text-fg" data-testid="oi-exists">
            {{ summary.exists }}
          </dd>
        </div>
        <div class="rounded-lg border border-border p-3">
          <dt class="text-fg-muted">{{ t('finance.openingImport.statusError') }}</dt>
          <dd class="mt-0.5 font-semibold tabular-nums text-fg" data-testid="oi-error-count">
            {{ summary.error }}
          </dd>
        </div>
      </dl>

      <div class="flex flex-wrap items-center justify-between gap-2">
        <div
          class="flex flex-wrap rounded-lg bg-surface-muted p-1"
          role="radiogroup"
          :aria-label="t('finance.openingImport.filter')"
        >
          <button
            v-for="f in FILTERS"
            :key="f"
            type="button"
            role="radio"
            :aria-checked="filter === f"
            class="rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
            :class="
              filter === f
                ? 'bg-surface text-primary-700 shadow-card'
                : 'text-fg-muted hover:text-fg'
            "
            :data-testid="`oi-filter-${f}`"
            @click="filter = f"
          >
            {{ t(`finance.openingImport.filters.${f}`) }} · {{ countOf(f) }}
          </button>
        </div>
        <BaseButton
          v-if="summary.error > 0"
          variant="secondary"
          :loading="errorsDownloading"
          data-testid="oi-errors-file"
          @click="downloadErrors"
        >
          <Download class="h-4 w-4" aria-hidden="true" />
          {{ t('finance.openingImport.errorsFile') }}
        </BaseButton>
      </div>

      <div class="max-h-80 overflow-auto rounded-lg border border-border">
        <table class="w-full min-w-[34rem] text-left text-sm" data-testid="oi-table">
          <caption class="sr-only">
            {{
              t('finance.openingImport.tableCaption')
            }}
          </caption>
          <thead class="sticky top-0 bg-surface-muted text-xs text-fg-muted">
            <tr>
              <th scope="col" class="px-3 py-2 font-medium">№</th>
              <th scope="col" class="px-3 py-2 font-medium">
                {{ t('finance.openingImport.colStudent') }}
              </th>
              <th scope="col" class="px-3 py-2 text-right font-medium">
                {{ t('finance.openingImport.colAmount') }}
              </th>
              <th scope="col" class="px-3 py-2 font-medium">
                {{ t('finance.openingImport.colStatus') }}
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-border">
            <tr v-for="r in visibleRows" :key="r.row" data-testid="oi-row">
              <td class="px-3 py-2 tabular-nums text-fg-muted">{{ r.row }}</td>
              <td class="px-3 py-2">
                <span class="block font-medium text-fg">
                  {{ r.student?.fullName || r.data.studentName || r.data.studentCode || '—' }}
                </span>
                <span class="block text-xs text-fg-muted">
                  {{ r.student?.className || r.data.className || '' }}
                </span>
              </td>
              <td class="px-3 py-2 text-right tabular-nums">
                <template v-if="r.signedAmount !== null">
                  <span :class="r.signedAmount > 0 ? 'text-danger' : 'text-success'">
                    {{ formatSom(Math.abs(r.signedAmount)) }}
                  </span>
                  <span class="block text-xs text-fg-muted">
                    {{ t(`finance.opening.kinds.${r.signedAmount > 0 ? 'debt' : 'advance'}`) }}
                  </span>
                </template>
                <span v-else class="text-fg-muted">—</span>
              </td>
              <td class="px-3 py-2">
                <BaseBadge :tone="TONE[r.status]">
                  {{ t(`finance.openingImport.status.${r.status}`) }}
                </BaseBadge>
                <span
                  v-if="r.needsSuperadmin && r.status === 'ok'"
                  class="ml-1 text-xs text-warning"
                >
                  {{ t('finance.openingImport.rowSuper') }}
                </span>
                <ul
                  v-if="r.errors.length"
                  class="mt-1 list-disc pl-4 text-xs text-danger"
                  data-testid="oi-row-errors"
                >
                  <li v-for="(er, i) in r.errors" :key="i">{{ er }}</li>
                </ul>
              </td>
            </tr>
            <tr v-if="visibleRows.length === 0">
              <td colspan="4" class="px-3 py-4 text-center text-fg-muted">
                {{ t('finance.openingImport.noRows') }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="shownRows.length > ROW_CAP" class="text-xs text-fg-muted" data-testid="oi-cap">
        {{ t('finance.openingImport.capped', { n: ROW_CAP, total: shownRows.length }) }}
      </p>

      <div
        v-if="okCount > 0"
        class="rounded-lg border border-border bg-surface-muted p-3 text-sm text-fg"
        data-testid="oi-confirm-text"
      >
        <p class="font-semibold">{{ confirmText }}</p>
        <p class="mt-1 text-fg-muted">{{ t('finance.openingImport.confirmNote') }}</p>
      </div>
      <p v-else class="text-sm text-fg-muted" data-testid="oi-nothing">
        {{ t('finance.openingImport.nothingToImport') }}
      </p>
    </div>

    <!-- 3-QADAM -->
    <div v-else-if="step === 3 && result" class="space-y-3" data-testid="oi-result">
      <div class="flex items-start gap-3 rounded-lg border border-success/40 bg-success-soft p-3">
        <CheckCircle2 class="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden="true" />
        <div class="text-sm text-fg">
          <p class="font-semibold" data-testid="oi-result-created">
            {{ t('finance.openingImport.resultCreated', { n: result.result.counts.created }) }}
          </p>
          <p class="mt-1" data-testid="oi-result-totals">
            {{
              t('finance.openingImport.resultTotals', {
                debt: formatSom(result.result.debtTotal),
                advance: formatSom(result.result.advanceTotal),
              })
            }}
          </p>
          <p class="mt-1 text-fg-muted">
            {{
              t('finance.openingImport.resultSkipped', {
                exists: result.result.counts.exists,
                error: result.result.counts.error,
              })
            }}
          </p>
          <p v-if="result.idempotent" class="mt-1 text-fg-muted">
            {{ t('finance.openingImport.resultReplay') }}
          </p>
        </div>
      </div>
    </div>

    <p
      v-if="serverError"
      class="mt-3 whitespace-pre-line rounded-lg bg-danger-soft p-3 text-sm text-danger"
      role="alert"
      data-testid="oi-error"
    >
      {{ serverError }}
    </p>

    <template #footer>
      <template v-if="step === 3">
        <BaseButton data-testid="oi-close" @click="emit('close')">
          {{ t('common.close') }}
        </BaseButton>
      </template>
      <template v-else>
        <BaseButton
          variant="secondary"
          :disabled="submitting || previewing"
          data-testid="oi-cancel"
          @click="step === 1 ? emit('close') : back()"
        >
          {{ step === 1 ? t('common.cancel') : t('finance.bulkCreate.back') }}
        </BaseButton>
        <BaseButton
          v-if="step === 1"
          :loading="previewing"
          :disabled="!file || previewing"
          data-testid="oi-preview"
          @click="runPreview"
        >
          {{ t('finance.openingImport.runPreview') }}
        </BaseButton>
        <BaseButton
          v-else-if="stale"
          :loading="previewing"
          :disabled="previewing"
          data-testid="oi-recheck"
          @click="recheck"
        >
          {{ t('finance.openingImport.recheck') }}
        </BaseButton>
        <BaseButton
          v-else
          :loading="submitting"
          :disabled="!canConfirm"
          data-testid="oi-confirm"
          @click="onConfirm"
        >
          {{ t('finance.openingImport.confirm') }}
        </BaseButton>
      </template>
    </template>
  </BaseModal>
</template>
