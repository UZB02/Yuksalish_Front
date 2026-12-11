<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Megaphone, Plus } from 'lucide-vue-next'
import { toApiError, type ApiError } from '@/api/errors'
import { parentAnnouncementsApi } from '@/api/parentAnnouncements.api'
import type { Announcement, AnnouncementAudienceType, AnnouncementStatus } from '@/api/types'
import AnnouncementComposeModal from '@/components/parents/AnnouncementComposeModal.vue'
import AnnouncementDetailModal from '@/components/parents/AnnouncementDetailModal.vue'
import AnnouncementProgress from '@/components/parents/AnnouncementProgress.vue'
import AnnouncementAuthImage from '@/components/parents/AnnouncementAuthImage.vue'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BasePagination from '@/components/ui/BasePagination.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import BaseTable, { type TableColumn } from '@/components/ui/BaseTable.vue'
import DropdownMenu, { type DropdownItem } from '@/components/ui/DropdownMenu.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { useConfirm } from '@/composables/useConfirm'
import { useSendingPoll } from '@/composables/useSendingPoll'
import { useToast } from '@/composables/useToast'
import { announcementKpis, audienceLabel, hasSending, statusTone } from '@/utils/announcements'
import { errorMessage } from '@/utils/errors'
import { formatDateTime } from '@/utils/format'

const { t } = useI18n()
const toast = useToast()
const { confirm } = useConfirm()
const LIMIT = 20
const KPI_LIMIT = 100

const status = ref<AnnouncementStatus | ''>('')
const audience = ref<AnnouncementAudienceType | ''>('')
const page = ref(1)
const rows = ref<Announcement[]>([])
const total = ref(0)
const totalPages = ref(1)
const loading = ref(true)
const error = ref<ApiError | null>(null)
const kpiItems = ref<Announcement[]>([])
let seq = 0

async function load(silent = false) {
  const current = ++seq
  if (!silent) {
    loading.value = true
    error.value = null
  }
  try {
    const [res, kpi] = await Promise.all([
      parentAnnouncementsApi.list({
        page: page.value,
        limit: LIMIT,
        status: status.value || undefined,
      }),
      parentAnnouncementsApi.list({ page: 1, limit: KPI_LIMIT }),
    ])
    if (current !== seq) return
    rows.value = res.items
    total.value = res.meta.total
    totalPages.value = Math.max(1, res.meta.totalPages)
    kpiItems.value = kpi.items
    error.value = null
  } catch (e) {
    if (current !== seq || silent) return
    rows.value = []
    error.value = toApiError(e)
  } finally {
    if (current === seq && !silent) loading.value = false
  }
}

watch(status, () => {
  if (page.value !== 1) page.value = 1
  else void load()
})
watch(page, () => load())
onMounted(() => load())

// "Yuborilmoqda" holatida 5 s da bir yangilanadi; hammasi yuborilgach to'xtaydi
const sending = computed(() => hasSending(rows.value) || hasSending(kpiItems.value))
useSendingPoll(sending, () => load(true))

const visible = computed(() =>
  audience.value ? rows.value.filter((a) => a.audience.type === audience.value) : rows.value,
)

const kpis = computed(() => {
  const k = announcementKpis(kpiItems.value)
  const fmt = (v: number | null) => (v === null ? '-' : `${v}%`)
  return [
    { key: 'sentMonth', value: String(k.sentMonth) },
    { key: 'avgRead', value: fmt(k.avgRead) },
    { key: 'noTelegram', value: fmt(k.noTelegram) },
  ]
})

const statusOptions = computed(() => [
  { value: '', label: t('parents.announcements.filters.allStatuses') },
  ...(['sending', 'sent', 'withdrawn'] as const).map((s) => ({
    value: s,
    label: t(`parents.announcements.status.${s}`),
  })),
])
const audienceOptions = computed(() => [
  { value: '', label: t('parents.announcements.filters.allAudiences') },
  ...(['school', 'classes', 'students'] as const).map((s) => ({
    value: s,
    label: t(`parents.announcements.audienceType.${s}`),
  })),
])

const columns = computed<TableColumn[]>(() => [
  { key: 'announcement', label: t('parents.announcements.columns.announcement') },
  {
    key: 'audience',
    label: t('parents.announcements.columns.audience'),
    class: 'hidden md:table-cell',
  },
  {
    key: 'recipients',
    label: t('parents.announcements.columns.recipients'),
    class: 'hidden lg:table-cell',
  },
  {
    key: 'telegram',
    label: t('parents.announcements.columns.telegram'),
    class: 'hidden lg:table-cell',
  },
  { key: 'read', label: t('parents.announcements.columns.read') },
  { key: 'ack', label: t('parents.announcements.columns.ack'), class: 'hidden lg:table-cell' },
  { key: 'status', label: t('parents.announcements.columns.status') },
  { key: 'actions', label: t('parents.announcements.columns.actions'), align: 'right' },
])

function menuItems(a: Announcement): DropdownItem[] {
  return [
    { key: 'view', label: t('parents.announcements.view') },
    {
      key: 'withdraw',
      label: t('parents.announcements.withdraw'),
      danger: true,
      disabled: a.status === 'withdrawn',
      separator: true,
    },
  ]
}

function onMenu(a: Announcement, key: string) {
  if (key === 'view') openDetail(a.id)
  else if (key === 'withdraw') void withdraw(a)
}

// --- Yangi e'lon / tafsilot ---
const composeOpen = ref(false)
const detailId = ref<string | null>(null)
function openDetail(id: string) {
  detailId.value = id
}
function onCreated() {
  composeOpen.value = false
  page.value = 1
  void load()
}

// --- Qaytarib olish ---
async function withdraw(a: Announcement) {
  const ok = await confirm({
    title: t('parents.announcements.withdrawConfirm.title'),
    message: t('parents.announcements.withdrawConfirm.message', { title: a.title }),
    confirmText: t('parents.announcements.withdrawConfirm.confirm'),
    variant: 'danger',
  })
  if (!ok) return
  try {
    await parentAnnouncementsApi.withdraw(a.id)
    toast.success(t('parents.announcements.withdrawConfirm.done'))
    detailId.value = null
    await load(true)
  } catch (e) {
    toast.error(errorMessage(e, t))
  }
}
</script>

<template>
  <section :aria-label="t('parents.announcements.title')">
    <div class="mb-3 flex justify-end">
      <BaseButton data-testid="announce-new" @click="composeOpen = true">
        <Plus class="h-4 w-4" aria-hidden="true" /> {{ t('parents.announcements.new') }}
      </BaseButton>
    </div>

    <section
      class="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3"
      :aria-label="t('parents.announcements.kpiLabel')"
      :aria-busy="loading"
    >
      <template v-if="loading && !kpiItems.length">
        <Skeleton v-for="i in 3" :key="i" class="h-20 w-full" />
      </template>
      <div
        v-for="k in kpis"
        v-else
        :key="k.key"
        class="card p-3 sm:p-4"
        :data-testid="`kpi-${k.key}`"
      >
        <div class="text-xs text-fg-muted">{{ t(`parents.announcements.kpi.${k.key}`) }}</div>
        <div class="mt-1 text-2xl font-semibold text-fg">{{ k.value }}</div>
      </div>
    </section>

    <div class="card mb-4 p-4">
      <div class="grid gap-3 sm:grid-cols-2 sm:max-w-xl">
        <BaseSelect
          v-model="status"
          :label="t('parents.announcements.filters.status')"
          :options="statusOptions"
          data-testid="announce-filter-status"
        />
        <BaseSelect
          v-model="audience"
          :label="t('parents.announcements.filters.audience')"
          :options="audienceOptions"
          data-testid="announce-filter-audience"
        />
      </div>
    </div>

    <div class="card">
      <div v-if="error" class="p-4">
        <EmptyState
          :title="t('parents.announcements.loadFailed')"
          :description="errorMessage(error, t)"
        >
          <BaseButton variant="secondary" @click="load()">{{ t('common.retry') }}</BaseButton>
        </EmptyState>
      </div>
      <EmptyState
        v-else-if="!loading && visible.length === 0"
        :icon="Megaphone"
        :title="
          status || audience
            ? t('parents.announcements.emptyFiltered')
            : t('parents.announcements.empty')
        "
        :description="status || audience ? undefined : t('parents.announcements.emptyText')"
      />
      <BaseTable
        v-else
        :columns="columns"
        :rows="visible"
        :loading="loading"
        :caption="t('parents.announcements.title')"
      >
        <template #cell-announcement="{ row }">
          <div class="flex items-start gap-3">
            <div
              v-if="row.images?.length"
              class="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-border"
              data-testid="announce-thumb"
            >
              <AnnouncementAuthImage
                :image-id="row.images[0]!.id"
                :alt="t('parents.announcements.detail.imageAlt', { n: 1 })"
              />
              <span
                v-if="row.images.length > 1"
                class="absolute bottom-0.5 right-0.5 rounded-full bg-slate-900/80 px-1 text-[9px] font-bold text-white"
              >
                +{{ row.images.length - 1 }}
              </span>
            </div>
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-1.5">
                <BaseBadge v-if="row.importance === 'important'" tone="danger">
                  {{ t('parents.announcements.importance.important') }}
                </BaseBadge>
                <button
                  type="button"
                  class="rounded text-left font-medium hover:text-primary-600 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
                  :class="row.status === 'withdrawn' ? 'text-fg-muted' : 'text-fg'"
                  data-testid="announce-title"
                  @click="openDetail(row.id)"
                >
                  {{ row.title }}
                </button>
              </div>
              <div class="text-xs text-fg-muted">
                {{ row.authorName ?? t(`parents.announcements.authorRole.${row.authorRole}`) }}
                · {{ formatDateTime(row.createdAt) }}
                <template v-if="row.withdrawnAt">
                  ·
                  {{
                    t('parents.announcements.withdrawnAt', {
                      when: formatDateTime(row.withdrawnAt),
                    })
                  }}
                </template>
              </div>
            </div>
          </div>
        </template>
        <template #cell-audience="{ row }">{{ audienceLabel(row, t) }}</template>
        <template #cell-recipients="{ row }">{{ row.stats.recipients }}</template>
        <template #cell-telegram="{ row }">
          <AnnouncementProgress
            :value="row.stats.tgSent"
            :total="row.stats.recipients"
            :label="t('parents.announcements.columns.telegram')"
          />
        </template>
        <template #cell-read="{ row }">
          <AnnouncementProgress
            :value="row.stats.read"
            :total="row.stats.recipients"
            :label="t('parents.announcements.columns.read')"
            show-pct
          />
        </template>
        <template #cell-ack="{ row }">
          {{ row.stats.acknowledged }}
        </template>
        <template #cell-status="{ row }">
          <BaseBadge :tone="statusTone(row.status)" data-testid="announce-status">
            {{ t(`parents.announcements.status.${row.status}`) }}
          </BaseBadge>
        </template>
        <template #cell-actions="{ row }">
          <DropdownMenu
            :items="menuItems(row)"
            :label="t('parents.announcements.menuLabel', { title: row.title })"
            trigger-test-id="announce-menu"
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
    <p class="mt-2 text-xs text-fg-muted">{{ t('parents.announcements.menuHint') }}</p>
    <p class="mt-1 text-xs text-fg-muted">
      {{ t('parents.announcements.kpiNote', { n: kpiItems.length }) }}
    </p>

    <AnnouncementComposeModal
      :open="composeOpen"
      @close="composeOpen = false"
      @created="onCreated"
    />
    <AnnouncementDetailModal
      :announcement-id="detailId"
      @close="detailId = null"
      @withdraw="withdraw"
    />
  </section>
</template>
