<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ClipboardList, Plus } from 'lucide-vue-next'
import { toApiError, type ApiError } from '@/api/errors'
import { parentSurveysApi } from '@/api/parentSurveys.api'
import type { Survey, SurveyStatus } from '@/api/types'
import SurveyFormModal from '@/components/parents/SurveyFormModal.vue'
import SurveyResultsView from '@/components/parents/SurveyResultsView.vue'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BasePagination from '@/components/ui/BasePagination.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import BaseTable, { type TableColumn } from '@/components/ui/BaseTable.vue'
import DropdownMenu, { type DropdownItem } from '@/components/ui/DropdownMenu.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { useConfirm } from '@/composables/useConfirm'
import { useToast } from '@/composables/useToast'
import { errorMessage, exportErrorMessage } from '@/utils/errors'
import { formatDate } from '@/utils/format'
import {
  surveyAudienceLabel,
  surveyErrorMessage,
  surveyStatusTone,
  tashkentDay,
} from '@/utils/surveys'

const { t } = useI18n()
const toast = useToast()
const { confirm } = useConfirm()
const LIMIT = 20

const status = ref<SurveyStatus | ''>('')
const page = ref(1)
const rows = ref<Survey[]>([])
const total = ref(0)
const totalPages = ref(1)
const loading = ref(true)
const error = ref<ApiError | null>(null)
const busy = ref(false)
let seq = 0

async function load(silent = false) {
  const current = ++seq
  if (!silent) {
    loading.value = true
    error.value = null
  }
  try {
    const res = await parentSurveysApi.list({
      page: page.value,
      limit: LIMIT,
      status: status.value || undefined,
    })
    if (current !== seq) return
    rows.value = res.items
    total.value = res.meta.total
    totalPages.value = Math.max(1, res.meta.totalPages)
    error.value = null
  } catch (e) {
    if (current !== seq || silent) return
    rows.value = []
    error.value = toApiError(e)
  } finally {
    if (current === seq) loading.value = false
  }
}
watch(status, () => {
  if (page.value !== 1) page.value = 1
  else void load()
})
watch(page, () => load())
onMounted(() => load())

const statusOptions = computed(() => [
  { value: '', label: t('parents.surveys.allStatuses') },
  ...(['draft', 'open', 'closed'] as const).map((s) => ({
    value: s,
    label: t(`parents.surveys.status.${s}`),
  })),
])
const columns = computed<TableColumn[]>(() => [
  { key: 'survey', label: t('parents.surveys.columns.survey') },
  { key: 'audience', label: t('parents.surveys.columns.audience'), class: 'hidden md:table-cell' },
  { key: 'responses', label: t('parents.surveys.columns.responses') },
  { key: 'status', label: t('parents.surveys.columns.status') },
  { key: 'actions', label: t('parents.surveys.columns.actions'), align: 'right' },
])

function menuItems(s: Survey): DropdownItem[] {
  const item = (key: string, extra: Partial<DropdownItem> = {}): DropdownItem => ({
    key,
    label: t(`parents.surveys.actions.${key}`),
    ...extra,
  })
  if (s.status === 'draft') {
    return [item('publish'), item('edit'), item('delete', { danger: true, separator: true })]
  }
  return [
    item('results'),
    ...(s.status === 'open' ? [item('edit')] : []),
    ...(s.status === 'open' && s.accepting && !s.reminderSentAt ? [item('remind')] : []),
    item('excel'),
    ...(s.status === 'open' ? [item('close', { danger: true, separator: true })] : []),
  ]
}

// --- forma va natijalar ---
const formOpen = ref(false)
const editing = ref<Survey | null>(null)
const viewing = ref<Survey | null>(null)

function openForm(s: Survey | null) {
  editing.value = s
  formOpen.value = true
}
function open(s: Survey) {
  if (s.status === 'draft') openForm(s)
  else viewing.value = s
}
function onSaved() {
  formOpen.value = false
  if (!editing.value) page.value = 1
  void load()
}
function back() {
  viewing.value = null
  void load(true)
}

async function refreshViewing(id: string) {
  if (viewing.value?.id !== id) return
  try {
    viewing.value = await parentSurveysApi.get(id)
  } catch {
    /* ro'yxat baribir yangilanadi */
  }
}

/** Tasdiq -> amal -> ro'yxatni yangilash. Xatoda (409/429) serverning sababi ko'rsatiladi */
async function run(
  kind: 'publish' | 'close' | 'remind' | 'delete',
  s: Survey,
  action: () => Promise<string>,
) {
  const ok = await confirm({
    title: t(`parents.surveys.confirm.${kind}Title`),
    message: t(`parents.surveys.confirm.${kind}Text`, { title: s.title }),
    confirmText: t(`parents.surveys.actions.${kind}`),
    variant: kind === 'delete' || kind === 'close' ? 'danger' : 'primary',
  })
  if (!ok || busy.value) return
  busy.value = true
  try {
    toast.success(await action())
  } catch (e) {
    toast.error(surveyErrorMessage(e, t))
  } finally {
    await refreshViewing(s.id)
    await load(true)
    busy.value = false
  }
}

const publish = (s: Survey) =>
  run('publish', s, async () => {
    const r = await parentSurveysApi.publish(s.id)
    return t('parents.surveys.toast.published', { recipients: r.recipients, notified: r.notified })
  })
const close = (s: Survey) =>
  run('close', s, async () => {
    await parentSurveysApi.close(s.id)
    return t('parents.surveys.toast.closed')
  })
const remind = (s: Survey) =>
  run('remind', s, async () => {
    const r = await parentSurveysApi.remind(s.id)
    return t('parents.surveys.toast.reminded', { n: r.sent })
  })
const remove = (s: Survey) =>
  run('delete', s, async () => {
    await parentSurveysApi.remove(s.id)
    return t('parents.surveys.toast.deleted')
  })

async function excel(s: Survey) {
  try {
    await parentSurveysApi.excel(s.id)
  } catch (e) {
    toast.error(exportErrorMessage(toApiError(e), t))
  }
}

function onMenu(s: Survey, key: string) {
  if (key === 'results') viewing.value = s
  else if (key === 'edit') openForm(s)
  else if (key === 'publish') void publish(s)
  else if (key === 'remind') void remind(s)
  else if (key === 'close') void close(s)
  else if (key === 'delete') void remove(s)
  else if (key === 'excel') void excel(s)
}
</script>

<template>
  <section :aria-label="t('parents.surveys.title')">
    <SurveyResultsView
      v-if="viewing"
      :survey="viewing"
      :busy="busy"
      @back="back"
      @remind="remind(viewing)"
      @close="close(viewing)"
      @excel="excel(viewing)"
    />
    <template v-else>
      <div class="mb-3 flex flex-wrap items-end justify-between gap-3">
        <BaseSelect
          v-model="status"
          class="w-full sm:w-56"
          :label="t('parents.surveys.filterStatus')"
          :options="statusOptions"
          data-testid="survey-filter"
        />
        <BaseButton data-testid="survey-new" @click="openForm(null)">
          <Plus class="h-4 w-4" aria-hidden="true" /> {{ t('parents.surveys.new') }}
        </BaseButton>
      </div>

      <div class="card">
        <div v-if="error" class="p-4">
          <EmptyState
            :title="t('parents.surveys.loadFailed')"
            :description="errorMessage(error, t)"
          >
            <BaseButton variant="secondary" @click="load()">{{ t('common.retry') }}</BaseButton>
          </EmptyState>
        </div>
        <EmptyState
          v-else-if="!loading && !rows.length"
          :icon="ClipboardList"
          :title="status ? t('parents.surveys.emptyFiltered') : t('parents.surveys.empty')"
          :description="status ? undefined : t('parents.surveys.emptyText')"
        />
        <BaseTable
          v-else
          :columns="columns"
          :rows="rows"
          :loading="loading"
          :caption="t('parents.surveys.title')"
        >
          <template #cell-survey="{ row }">
            <button
              type="button"
              class="rounded text-left font-medium text-fg hover:text-primary-600 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
              data-testid="survey-title-link"
              @click="open(row)"
            >
              {{ row.title }}
            </button>
            <div class="text-xs text-fg-muted">
              {{ t('parents.surveys.questionCount', { n: row.questions.length }) }}
              <template v-if="row.anonymous"> · {{ t('parents.surveys.anonymous') }}</template>
              <template v-if="row.closesAt">
                ·
                {{ t('parents.surveys.until', { date: formatDate(tashkentDay(row.closesAt)) }) }}
              </template>
            </div>
          </template>
          <template #cell-audience="{ row }">{{ surveyAudienceLabel(row, t) }}</template>
          <template #cell-responses="{ row }">
            <span data-testid="survey-responses">{{ row.responseCount }}</span>
          </template>
          <template #cell-status="{ row }">
            <BaseBadge :tone="surveyStatusTone(row.status)" data-testid="survey-status">
              {{ t(`parents.surveys.status.${row.status}`) }}
            </BaseBadge>
          </template>
          <template #cell-actions="{ row }">
            <DropdownMenu
              :items="menuItems(row)"
              :label="t('parents.surveys.menuLabel', { title: row.title })"
              trigger-test-id="survey-menu"
              @select="onMenu(row, $event)"
            />
          </template>
        </BaseTable>
        <BasePagination
          v-if="total > 0"
          :page="page"
          :total-pages="totalPages"
          :total="total"
          :limit="LIMIT"
          @change="page = $event"
        />
      </div>
    </template>

    <SurveyFormModal
      :open="formOpen"
      :survey="editing"
      @close="formOpen = false"
      @saved="onSaved"
    />
  </section>
</template>
