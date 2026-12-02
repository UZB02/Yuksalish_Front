<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { CheckCircle2, Download, FileSpreadsheet, UploadCloud } from 'lucide-vue-next'
import type { ParentImportRow } from '@/api/types'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseTable, { type TableColumn } from '@/components/ui/BaseTable.vue'
import {
  PARENT_IMPORT_TONE,
  useParentsImport,
  type ParentsImportWizard,
  type ParentsRowFilter,
} from '@/composables/useParentsImport'
import { formatBytes, IMPORT_MAX_ROWS } from '@/utils/importFile'
import { formatPhone } from '@/utils/parents'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: []; done: [] }>()

const { t, te } = useI18n()
const wizard: ParentsImportWizard = reactive(useParentsImport())
const dragging = ref(false)

watch(
  () => props.open,
  (o) => {
    if (o) wizard.reset()
  },
)
watch(
  () => wizard.step,
  (s) => {
    if (s === 'result') emit('done')
  },
)

const stepIndex = computed(() => ['upload', 'preview', 'result'].indexOf(wizard.step) + 1)
const summary = computed(() => wizard.preview?.summary)

const cards = computed(() => {
  const s = summary.value
  if (!s) return []
  return [
    { key: 'total', value: s.total, tone: 'text-fg' },
    { key: 'newParents', value: s.newParents, tone: 'text-primary-700' },
    { key: 'link', value: s.link + s.create, tone: 'text-success' },
    { key: 'exists', value: s.exists, tone: 'text-fg-muted' },
    { key: 'error', value: s.error, tone: 'text-danger' },
    { key: 'warnings', value: s.warnings, tone: 'text-warning' },
  ]
})

const filters = computed<{ value: ParentsRowFilter; label: string }[]>(() => [
  { value: 'all', label: t('parentsImport.filterAll') },
  { value: 'error', label: t('parentsImport.filterError') },
  { value: 'warning', label: t('parentsImport.filterWarning') },
])

const columns = computed<TableColumn[]>(() => [
  { key: 'row', label: t('import.row') },
  { key: 'student', label: t('parentsImport.student') },
  { key: 'parent', label: t('parentsImport.parent') },
  { key: 'phone', label: t('common.phone'), class: 'hidden sm:table-cell' },
  { key: 'relation', label: t('parentsImport.relation'), class: 'hidden sm:table-cell' },
  { key: 'status', label: t('common.status') },
  { key: 'notes', label: t('import.problem') },
])
type ViewRow = ParentImportRow & { id: string }
const rows = computed<ViewRow[]>(() =>
  wizard.filteredRows.map((r) => ({ ...r, id: String(r.row) })),
)

const relationLabel = (v: string) =>
  te(`parents.relations.${v}`) ? t(`parents.relations.${v}`) : v || '-'
const studentName = (r: ParentImportRow) =>
  r.student?.fullName || r.data.studentName || r.data.studentCode || '-'
const studentClass = (r: ParentImportRow) => r.student?.className || r.data.className || ''

function onPick(e: Event) {
  const el = e.target as HTMLInputElement
  wizard.selectFile(el.files?.[0] ?? null)
  el.value = ''
}
function onDrop(e: DragEvent) {
  dragging.value = false
  wizard.selectFile(e.dataTransfer?.files?.[0] ?? null)
}

const resultItems = computed(() => {
  const r = wizard.result
  return [
    { key: 'created', value: r?.created ?? 0, tone: 'text-success' },
    { key: 'linked', value: r?.linked ?? 0, tone: 'text-primary-700' },
    { key: 'skipped', value: r?.skipped ?? 0, tone: 'text-warning' },
    { key: 'failed', value: r?.failed ?? 0, tone: 'text-danger' },
  ]
})
</script>

<template>
  <BaseModal
    :open="open"
    :title="t(`parentsImport.title.${wizard.step}`)"
    :description="t('import.stepOf', { n: stepIndex })"
    size="xl"
    persistent
    @close="emit('close')"
  >
    <div v-if="wizard.step === 'upload'" class="space-y-5" data-testid="pi-upload">
      <p class="rounded-lg bg-primary-50 px-3 py-2 text-sm text-primary-700">
        {{ t('parentsImport.note') }}
      </p>
      <section class="rounded-xl border border-border p-4">
        <h3 class="text-sm font-semibold text-fg">{{ t('import.step1') }}</h3>
        <p class="mt-1 text-sm text-fg-muted">{{ t('parentsImport.templateHint') }}</p>
        <BaseButton
          class="mt-3"
          size="sm"
          variant="secondary"
          data-testid="pi-template"
          @click="wizard.downloadTemplate()"
        >
          <Download class="h-4 w-4" /> {{ t('import.downloadTemplate') }}
        </BaseButton>
      </section>
      <section>
        <h3 class="mb-2 text-sm font-semibold text-fg">{{ t('import.step2') }}</h3>
        <label
          class="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors focus-within:ring-2 focus-within:ring-primary-500"
          :class="
            dragging ? 'border-primary-500 bg-primary-50' : 'border-border hover:bg-surface-muted'
          "
          @dragover.prevent="dragging = true"
          @dragleave.prevent="dragging = false"
          @drop.prevent="onDrop"
        >
          <input
            type="file"
            class="sr-only"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            :aria-label="t('import.chooseFile')"
            data-testid="pi-file"
            @change="onPick"
          />
          <template v-if="wizard.file">
            <FileSpreadsheet class="h-8 w-8 text-success" aria-hidden="true" />
            <p class="text-sm font-medium text-fg">{{ wizard.file.name }}</p>
            <p class="text-xs text-fg-muted">{{ formatBytes(wizard.file.size) }}</p>
            <p class="text-xs text-primary-700">{{ t('import.changeFile') }}</p>
          </template>
          <template v-else>
            <UploadCloud class="h-8 w-8 text-fg-muted" aria-hidden="true" />
            <p class="text-sm font-medium text-fg">{{ t('import.dropHere') }}</p>
            <p class="text-xs text-fg-muted">{{ t('import.limits', { rows: IMPORT_MAX_ROWS }) }}</p>
          </template>
        </label>
        <p v-if="wizard.fileError" class="mt-2 text-sm text-danger" role="alert">
          {{ wizard.fileError }}
        </p>
      </section>
      <div v-if="wizard.uploading" class="space-y-1">
        <div
          class="h-2 overflow-hidden rounded-full bg-surface-muted"
          role="progressbar"
          :aria-valuenow="wizard.progress"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-label="t('import.uploading')"
        >
          <div
            class="h-full rounded-full bg-primary-600 transition-all"
            :style="{ width: `${wizard.progress}%` }"
          />
        </div>
        <p class="text-xs text-fg-muted">
          {{
            wizard.progress < 100
              ? t('import.uploadingPercent', { p: wizard.progress })
              : t('import.checking')
          }}
        </p>
      </div>
    </div>

    <div v-else-if="wizard.step === 'preview'" class="space-y-4" data-testid="pi-preview">
      <dl class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div v-for="c in cards" :key="c.key" class="rounded-xl border border-border p-3">
          <dt class="text-xs text-fg-muted">{{ t(`parentsImport.summary.${c.key}`) }}</dt>
          <dd class="mt-1 text-2xl font-semibold" :class="c.tone" :data-testid="`pi-card-${c.key}`">
            {{ c.value }}
          </dd>
        </div>
      </dl>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          :aria-label="t('import.filter')"
          class="inline-flex rounded-lg border border-border p-0.5"
        >
          <button
            v-for="f in filters"
            :key="f.value"
            type="button"
            class="rounded-md px-3 py-1.5 text-sm transition-colors"
            :class="
              wizard.filter === f.value
                ? 'bg-primary-600 text-white'
                : 'text-fg-muted hover:text-fg'
            "
            :aria-pressed="wizard.filter === f.value"
            :data-testid="`pi-filter-${f.value}`"
            @click="wizard.setFilter(f.value)"
          >
            {{ f.label }}
          </button>
        </div>
        <BaseButton
          v-if="summary && summary.error > 0"
          size="sm"
          variant="secondary"
          data-testid="pi-errors-xlsx"
          @click="wizard.downloadErrors()"
        >
          <Download class="h-4 w-4" /> {{ t('import.downloadErrors') }}
        </BaseButton>
      </div>
      <div class="max-h-72 overflow-auto rounded-xl border border-border">
        <BaseTable
          v-if="rows.length > 0"
          :columns="columns"
          :rows="rows"
          :caption="t('import.previewTable')"
        >
          <template #cell-student="{ row }">
            <span class="font-medium text-fg">{{ studentName(row) }}</span>
            <span v-if="studentClass(row)" class="block text-xs text-fg-muted">{{
              studentClass(row)
            }}</span>
          </template>
          <template #cell-parent="{ row }">{{ row.data.parentName || '-' }}</template>
          <template #cell-phone="{ row }">{{
            row.data.phone ? formatPhone(row.data.phone) : '-'
          }}</template>
          <template #cell-relation="{ row }">{{ relationLabel(row.data.relation) }}</template>
          <template #cell-status="{ row }">
            <BaseBadge :tone="PARENT_IMPORT_TONE[row.status]">{{
              t(`parentsImport.status.${row.status}`)
            }}</BaseBadge>
          </template>
          <template #cell-notes="{ row }">
            <ul v-if="row.errors.length" class="list-inside list-disc text-xs text-danger">
              <li v-for="(e, i) in row.errors" :key="`e${i}`">{{ e }}</li>
            </ul>
            <ul v-if="row.warnings.length" class="list-inside list-disc text-xs text-warning">
              <li v-for="(w, i) in row.warnings" :key="`w${i}`">{{ w }}</li>
            </ul>
            <span v-if="!row.errors.length && !row.warnings.length" class="text-fg-muted">-</span>
          </template>
        </BaseTable>
        <p v-else class="p-6 text-center text-sm text-fg-muted">{{ t('import.noRows') }}</p>
      </div>
      <p v-if="wizard.importableCount === 0" class="text-sm text-warning">
        {{ t('parentsImport.nothingToImport') }}
      </p>
    </div>

    <div v-else class="space-y-4" data-testid="pi-result">
      <div class="text-center">
        <CheckCircle2 class="mx-auto h-12 w-12 text-success" aria-hidden="true" />
        <h3 class="mt-2 text-base font-semibold text-fg">{{ t('import.done') }}</h3>
      </div>
      <dl class="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div
          v-for="i in resultItems"
          :key="i.key"
          class="rounded-xl border border-border p-3 text-center"
        >
          <dt class="text-xs text-fg-muted">{{ t(`parentsImport.result.${i.key}`) }}</dt>
          <dd
            class="mt-1 text-2xl font-semibold"
            :class="i.tone"
            :data-testid="`pi-result-${i.key}`"
          >
            {{ i.value }}
          </dd>
        </div>
      </dl>
      <p class="text-sm text-fg-muted">
        {{ t('parentsImport.resultNewParents', { n: wizard.result?.newParents ?? 0 }) }}
      </p>
      <section v-if="wizard.result?.changed.length" class="rounded-xl border border-border p-3">
        <h4 class="text-sm font-semibold text-fg">{{ t('parentsImport.changed') }}</h4>
        <ul
          class="mt-2 max-h-40 space-y-1 overflow-y-auto text-sm text-fg-muted"
          data-testid="pi-changed"
        >
          <li v-for="c in wizard.result.changed" :key="c.row">
            <span class="font-medium text-fg">{{ t('import.row') }} {{ c.row }}:</span>
            {{ c.reason }}
          </li>
        </ul>
      </section>
    </div>

    <p
      v-if="wizard.error"
      class="mt-4 rounded-lg bg-danger-soft p-3 text-sm text-danger"
      role="alert"
      data-testid="pi-error"
    >
      {{ wizard.error }}
    </p>

    <template #footer>
      <template v-if="wizard.step === 'upload'">
        <BaseButton variant="secondary" @click="emit('close')">{{ t('common.cancel') }}</BaseButton>
        <BaseButton
          :disabled="!wizard.file"
          :loading="wizard.uploading"
          data-testid="pi-check"
          @click="wizard.upload()"
        >
          {{ t('import.check') }}
        </BaseButton>
      </template>
      <template v-else-if="wizard.step === 'preview'">
        <BaseButton variant="secondary" @click="wizard.backToUpload()">{{
          t('import.back')
        }}</BaseButton>
        <BaseButton
          :disabled="!wizard.canConfirm"
          :loading="wizard.confirming"
          data-testid="pi-confirm"
          @click="wizard.confirm()"
        >
          {{ t('import.confirm', { n: wizard.importableCount }) }}
        </BaseButton>
      </template>
      <BaseButton v-else @click="emit('close')">{{ t('common.close') }}</BaseButton>
    </template>
  </BaseModal>
</template>
