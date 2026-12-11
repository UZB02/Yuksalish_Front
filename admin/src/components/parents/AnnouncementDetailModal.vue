<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { toApiError, type ApiError } from '@/api/errors'
import { parentAnnouncementsApi } from '@/api/parentAnnouncements.api'
import type {
  Announcement,
  AnnouncementRecipient,
  AnnouncementRecipientFilter,
  AnnouncementTg,
} from '@/api/types'
import AnnouncementAuthImage from '@/components/parents/AnnouncementAuthImage.vue'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BasePagination from '@/components/ui/BasePagination.vue'
import BaseTable, { type TableColumn } from '@/components/ui/BaseTable.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { useSendingPoll } from '@/composables/useSendingPoll'
import { audienceLabel, statusTone } from '@/utils/announcements'
import { errorMessage } from '@/utils/errors'
import { formatDate, formatDateTime } from '@/utils/format'

const props = defineProps<{ announcementId: string | null }>()
const emit = defineEmits<{ close: []; withdraw: [announcement: Announcement] }>()

const { t } = useI18n()
const LIMIT = 20
const FILTERS: AnnouncementRecipientFilter[] = ['all', 'unread', 'unacknowledged']

const item = ref<Announcement | null>(null)
const itemLoading = ref(false)
const itemError = ref<ApiError | null>(null)

const filter = ref<AnnouncementRecipientFilter>('all')
const page = ref(1)
const rows = ref<(AnnouncementRecipient & { id: string })[]>([])
const total = ref(0)
const totalPages = ref(1)
const rowsLoading = ref(false)
const rowsError = ref<ApiError | null>(null)
let seq = 0

async function loadItem(silent = false) {
  const id = props.announcementId
  if (!id) return
  if (!silent) {
    itemLoading.value = true
    itemError.value = null
  }
  try {
    const res = await parentAnnouncementsApi.get(id)
    if (id === props.announcementId) item.value = res
  } catch (e) {
    if (!silent) itemError.value = toApiError(e)
  } finally {
    if (!silent) itemLoading.value = false
  }
}

async function loadRows(silent = false) {
  const id = props.announcementId
  if (!id) return
  const current = ++seq
  if (!silent) {
    rowsLoading.value = true
    rowsError.value = null
  }
  try {
    const res = await parentAnnouncementsApi.recipients(id, {
      filter: filter.value,
      page: page.value,
      limit: LIMIT,
    })
    if (current !== seq) return
    rows.value = res.items.map((r, i) => ({ ...r, id: `${(page.value - 1) * LIMIT + i}` }))
    total.value = res.meta.total
    totalPages.value = Math.max(1, res.meta.totalPages)
  } catch (e) {
    if (current !== seq || silent) return
    rows.value = []
    rowsError.value = toApiError(e)
  } finally {
    if (current === seq && !silent) rowsLoading.value = false
  }
}

watch(
  () => props.announcementId,
  (id) => {
    item.value = null
    rows.value = []
    filter.value = 'all'
    page.value = 1
    if (id) {
      void loadItem()
      void loadRows()
    }
  },
  { immediate: true },
)
watch(filter, () => {
  if (page.value !== 1) page.value = 1
  else void loadRows()
})
watch(page, () => loadRows())

const sending = computed(() => !!props.announcementId && item.value?.status === 'sending')
useSendingPoll(sending, async () => {
  await Promise.all([loadItem(true), loadRows(true)])
})

const stats = computed(() => {
  const s = item.value?.stats
  if (!s) return []
  return [
    { key: 'statRecipients', value: s.recipients },
    { key: 'statTelegram', value: s.tgSent },
    { key: 'statFailed', value: s.tgFailed },
    { key: 'statNoTelegram', value: s.noTelegram },
    { key: 'statRead', value: s.read },
    { key: 'statAck', value: s.acknowledged },
  ]
})

const columns = computed<TableColumn[]>(() => [
  { key: 'parent', label: t('parents.announcements.detail.colParent') },
  {
    key: 'children',
    label: t('parents.announcements.detail.colChildren'),
    class: 'hidden sm:table-cell',
  },
  { key: 'tg', label: t('parents.announcements.detail.colTelegram') },
  { key: 'read', label: t('parents.announcements.detail.colRead') },
  { key: 'ack', label: t('parents.announcements.detail.colAck'), class: 'hidden sm:table-cell' },
])

function tgTone(s: AnnouncementTg) {
  if (s === 'sent') return 'success'
  if (s === 'failed') return 'danger'
  if (s === 'queued') return 'warning'
  return 'neutral'
}
</script>

<template>
  <BaseModal
    :open="!!announcementId"
    :title="item?.title ?? t('parents.announcements.detail.title')"
    size="xl"
    @close="emit('close')"
  >
    <div v-if="itemError" data-testid="detail-error">
      <EmptyState
        :title="t('parents.announcements.detail.loadFailed')"
        :description="errorMessage(itemError, t)"
      >
        <BaseButton variant="secondary" @click="loadItem()">{{ t('common.retry') }}</BaseButton>
      </EmptyState>
    </div>
    <div v-else-if="itemLoading || !item" class="space-y-3">
      <Skeleton class="h-6 w-1/2" />
      <Skeleton class="h-24 w-full" />
    </div>
    <div v-else class="space-y-5">
      <div>
        <div class="mb-2 flex flex-wrap items-center gap-1.5">
          <BaseBadge v-if="item.importance === 'important'" tone="danger">
            {{ t('parents.announcements.importance.important') }}
          </BaseBadge>
          <BaseBadge :tone="statusTone(item.status)" data-testid="detail-status">
            {{ t(`parents.announcements.status.${item.status}`) }}
          </BaseBadge>
          <BaseBadge tone="primary">{{ audienceLabel(item, t) }}</BaseBadge>
        </div>
        <p class="text-xs text-fg-muted">
          {{ item.authorName ?? t(`parents.announcements.authorRole.${item.authorRole}`) }}
          · {{ formatDateTime(item.createdAt) }}
          <template v-if="item.expiresAt">
            ·
            {{ t('parents.announcements.detail.validUntil', { date: formatDate(item.expiresAt) }) }}
          </template>
        </p>
        <p class="mt-3 whitespace-pre-line text-sm text-fg" data-testid="detail-body">
          {{ item.body }}
        </p>
        <ul
          v-if="item.images?.length"
          class="mt-3 flex flex-wrap gap-2"
          :aria-label="t('parents.announcements.detail.images')"
          data-testid="detail-images"
        >
          <li
            v-for="(img, i) in item.images"
            :key="img.id"
            class="h-24 w-24 overflow-hidden rounded-lg border border-border"
          >
            <AnnouncementAuthImage
              :image-id="img.id"
              :alt="t('parents.announcements.detail.imageAlt', { n: i + 1 })"
            />
          </li>
        </ul>
      </div>

      <section :aria-label="t('parents.announcements.detail.stats')">
        <dl class="grid grid-cols-2 gap-2 sm:grid-cols-6">
          <div v-for="s in stats" :key="s.key" class="card p-3" :data-testid="`detail-${s.key}`">
            <dt class="text-xs text-fg-muted">{{ t(`parents.announcements.detail.${s.key}`) }}</dt>
            <dd class="mt-0.5 text-xl font-semibold text-fg">{{ s.value }}</dd>
          </div>
        </dl>
      </section>

      <section :aria-label="t('parents.announcements.detail.recipients')">
        <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-sm font-semibold text-fg">
            {{ t('parents.announcements.detail.recipients') }}
          </h3>
          <div
            class="flex gap-1"
            role="group"
            :aria-label="t('parents.announcements.filters.label')"
          >
            <button
              v-for="f in FILTERS"
              :key="f"
              type="button"
              class="h-8 rounded-lg px-3 text-sm font-medium"
              :class="
                filter === f ? 'bg-primary-100 text-primary-700' : 'text-fg-muted hover:text-fg'
              "
              :aria-pressed="filter === f"
              :data-testid="`recipients-filter-${f}`"
              @click="filter = f"
            >
              {{ t(`parents.announcements.detail.filter.${f}`) }}
            </button>
          </div>
        </div>
        <div class="card">
          <div v-if="rowsError" class="p-4">
            <EmptyState
              :title="t('parents.announcements.detail.recipientsFailed')"
              :description="errorMessage(rowsError, t)"
            >
              <BaseButton variant="secondary" @click="loadRows()">{{
                t('common.retry')
              }}</BaseButton>
            </EmptyState>
          </div>
          <EmptyState
            v-else-if="!rowsLoading && rows.length === 0"
            :title="
              filter === 'all'
                ? t('parents.announcements.detail.noRecipients')
                : t('parents.announcements.detail.noRecipientsFiltered')
            "
          />
          <BaseTable
            v-else
            :columns="columns"
            :rows="rows"
            :loading="rowsLoading"
            :caption="t('parents.announcements.detail.recipients')"
          >
            <template #cell-parent="{ row }">
              <div class="font-medium text-fg">{{ row.parentName ?? '-' }}</div>
              <div class="text-xs text-fg-muted sm:hidden">
                {{ row.children.map((c) => c.fullName).join(', ') }}
              </div>
            </template>
            <template #cell-children="{ row }">
              <div v-for="(c, i) in row.children" :key="i" class="text-sm text-fg">
                {{ c.fullName }}
                <span v-if="c.className" class="text-fg-muted">({{ c.className }})</span>
              </div>
            </template>
            <template #cell-tg="{ row }">
              <BaseBadge :tone="tgTone(row.tg)">{{
                t(`parents.announcements.tg.${row.tg}`)
              }}</BaseBadge>
            </template>
            <template #cell-read="{ row }">{{
              row.readAt ? formatDateTime(row.readAt) : '-'
            }}</template>
            <template #cell-ack="{ row }">{{
              row.ackAt ? formatDateTime(row.ackAt) : '-'
            }}</template>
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
      </section>
    </div>
    <template #footer>
      <BaseButton variant="secondary" @click="emit('close')">{{ t('common.close') }}</BaseButton>
      <BaseButton
        v-if="item && item.status !== 'withdrawn'"
        variant="danger"
        data-testid="detail-withdraw"
        @click="emit('withdraw', item)"
      >
        {{ t('parents.announcements.detail.withdraw') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
