<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute } from 'vue-router'
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ClipboardCheck,
  Clock,
  Pencil,
  Plus,
  UserCheck,
  UserX,
  X,
} from 'lucide-vue-next'
import { REG_STATUSES } from '@/api/admissionEvents.api'
import type { EventRegistration, PushToExamResult, RegStatus } from '@/api/admissionEvents.api'
import { examsApi } from '@/api/exams.api'
import EventAddLeadsModal from '@/components/events/EventAddLeadsModal.vue'
import EventExamLinkModal from '@/components/events/EventExamLinkModal.vue'
import EventFormModal from '@/components/events/EventFormModal.vue'
import EventPushResultModal from '@/components/events/EventPushResultModal.vue'
import EventWalkInDrawer from '@/components/events/EventWalkInDrawer.vue'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import type { SelectOption } from '@/components/ui/BaseSelect.vue'
import DropdownMenu from '@/components/ui/DropdownMenu.vue'
import type { DropdownItem } from '@/components/ui/DropdownMenu.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { useConfirm } from '@/composables/useConfirm'
import { useEventPage } from '@/composables/useEventPage'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import { detailedErrorMessage } from '@/utils/errors'
import {
  EVENT_TONE,
  evTime,
  evWhen,
  hasSlots,
  REG_TONE,
  slotFull,
  totalCapacity,
} from '@/utils/events'
import { STAGE_TONE } from '@/utils/leads'

/** Tadbir sahifasi (maket 8, pastki qism): sarlavha, ishtirokchilar jadvali, imtihonga qo'shish */
const { t } = useI18n()
const route = useRoute()
const toast = useToast()
const auth = useAuthStore()
const { confirm } = useConfirm()

const id = computed(() => String(route.params.id))
const page = useEventPage(id)
const ev = page.event
const canManage = computed(() => auth.hasPermission('leads.manage'))
/** Bekor qilingan tadbirda o'zgartirish yo'q */
const editable = computed(() => canManage.value && ev.value?.status === 'planned')
const statusMenuOn = computed(() => canManage.value && ev.value?.status !== 'cancelled')

const editOpen = ref(false)
const addOpen = ref(false)
const walkInOpen = ref(false)
const examOpen = ref(false)
const examBusy = ref(false)
const attendedOnly = ref(false)
const pushing = ref(false)
const pushResult = ref<PushToExamResult | null>(null)
const filter = ref<'' | RegStatus>('')
const moving = ref<EventRegistration | null>(null)
const moveSlotAt = ref('')
const moveBusy = ref(false)
const sessionTitle = ref('')

watch(id, () => void page.load())
onMounted(async () => {
  await page.load()
  void loadSessionTitle()
})

/** Bog'langan imtihon sessiyasi nomi (ro'yxat ruxsati bo'lmasa jim o'tkazib yuboriladi) */
async function loadSessionTitle() {
  const sid = ev.value?.examSessionId
  sessionTitle.value = ''
  if (!sid) return
  try {
    const r = await examsApi.listSessions({ type: 'admission', limit: 50 })
    sessionTitle.value = r.items.find((s) => s.id === sid)?.title ?? ''
  } catch {
    // nom ko'rsatilmaydi
  }
}

const cap = computed(() => (ev.value ? totalCapacity(ev.value) : null))
const shownRegs = computed(() =>
  filter.value ? page.regs.value.filter((r) => r.status === filter.value) : page.regs.value,
)
const filterOptions = computed<SelectOption[]>(() => [
  { value: '', label: t('leads.events.regs.all') },
  ...REG_STATUSES.map((s) => ({ value: s, label: t(`leads.events.regStatus.${s}`) })),
])
const pushN = computed(() => page.pushCount(attendedOnly.value))
const isTest = computed(() => ev.value?.type === 'test_day')

const gradesText = computed(() =>
  (ev.value?.targetGrades ?? [])
    .map((g) => (g === 0 ? t('leads.gradePrep') : t('leads.grade', { n: g })))
    .join(', '),
)

function menuItems(r: EventRegistration): DropdownItem[] {
  const items: DropdownItem[] = [
    {
      key: 'attended',
      label: t('leads.events.regs.actions.attended'),
      icon: UserCheck,
      disabled: r.status === 'attended',
    },
    {
      key: 'no_show',
      label: t('leads.events.regs.actions.no_show'),
      icon: UserX,
      disabled: r.status === 'no_show',
    },
  ]
  if (editable.value && hasSlots(ev.value!) && r.status === 'registered') {
    items.push({ key: 'move', label: t('leads.events.regs.actions.move'), icon: Clock })
  }
  items.push({
    key: 'cancelled',
    label: t('leads.events.regs.actions.cancelled'),
    icon: X,
    danger: true,
    separator: true,
  })
  return items
}

async function onMenu(r: EventRegistration, key: string) {
  if (key === 'move') {
    moving.value = r
    moveSlotAt.value = r.slotAt ?? ''
    return
  }
  try {
    await page.setStatus(r, key as 'attended' | 'no_show' | 'cancelled')
    toast.success(t(`leads.events.regs.changed.${key}`, { name: r.lead?.childFullName ?? '' }))
  } catch (e) {
    toast.error(detailedErrorMessage(e, t))
  }
}

const slotOptions = computed<SelectOption[]>(() =>
  (ev.value?.slots ?? []).map((s) => ({
    value: s.at,
    label: `${evTime(s.at)} · ${s.registeredCount} / ${s.capacity}${slotFull(s) ? ` · ${t('leads.events.add.slotFull')}` : ''}`,
    disabled: slotFull(s) && s.at !== moving.value?.slotAt,
  })),
)

async function doMove() {
  if (!moving.value || !moveSlotAt.value) return
  moveBusy.value = true
  try {
    await page.moveSlot(moving.value, moveSlotAt.value)
    toast.success(t('leads.events.regs.moved'))
    moving.value = null
  } catch (e) {
    toast.error(detailedErrorMessage(e, t))
  } finally {
    moveBusy.value = false
  }
}

async function cancelEvent() {
  const n = page.activeRegs.value.length
  const ok = await confirm({
    title: t('leads.events.page.cancelTitle'),
    message: t('leads.events.page.cancelMessage', { n }),
    confirmText: t('leads.events.page.cancelEvent'),
    cancelText: t('leads.events.page.keep'),
    variant: 'danger',
  })
  if (!ok) return
  try {
    const c = await page.cancelEvent()
    toast.success(t('leads.events.page.cancelled', { n: c }))
  } catch (e) {
    toast.error(detailedErrorMessage(e, t))
  }
}

async function finishEvent() {
  const left = page.regs.value.filter((r) => r.status === 'registered').length
  const ok = await confirm({
    title: t('leads.events.page.finishTitle'),
    message: t('leads.events.page.finishMessage', { n: left }),
    confirmText: t('leads.events.page.finish'),
    cancelText: t('common.cancel'),
  })
  if (!ok) return
  try {
    const n = await page.finishEvent()
    toast.success(t('leads.events.page.finished', { n }))
  } catch (e) {
    toast.error(detailedErrorMessage(e, t))
  }
}

async function linkSession(sessionId: string | null) {
  examBusy.value = true
  try {
    await page.setExamSession(sessionId)
    await loadSessionTitle()
    examOpen.value = false
    toast.success(t(sessionId ? 'leads.events.exam.linked' : 'leads.events.exam.unlinked'))
  } catch (e) {
    toast.error(detailedErrorMessage(e, t))
  } finally {
    examBusy.value = false
  }
}

async function push() {
  pushing.value = true
  try {
    pushResult.value = await page.pushToExam(attendedOnly.value)
  } catch (e) {
    toast.error(detailedErrorMessage(e, t))
  } finally {
    pushing.value = false
  }
}

function onSaved() {
  editOpen.value = false
  void page.refresh()
}
function onAdded() {
  addOpen.value = false
  void page.refresh()
}
function onWalkIn() {
  walkInOpen.value = false
  void page.refresh()
}

const canPush = computed(
  () =>
    canManage.value &&
    isTest.value &&
    ev.value?.status !== 'cancelled' &&
    !!ev.value?.examSessionId &&
    pushN.value > 0,
)
</script>

<template>
  <div>
    <RouterLink
      :to="{ name: 'admission-events' }"
      class="mb-3 inline-flex items-center gap-1.5 text-sm text-fg-muted hover:text-fg"
    >
      <ArrowLeft class="h-4 w-4" aria-hidden="true" />{{ t('leads.events.page.back') }}
    </RouterLink>

    <div v-if="page.loading.value" class="space-y-3">
      <Skeleton class="h-24 w-full" />
      <Skeleton class="h-64 w-full" />
    </div>
    <div
      v-else-if="page.error.value"
      class="rounded-xl border border-border bg-surface p-6 text-center"
      role="alert"
      data-testid="event-error"
    >
      <p class="text-sm text-fg">
        {{
          page.error.value === 'notFound' ? t('leads.events.page.notFound') : t('leads.loadError')
        }}
      </p>
      <BaseButton
        v-if="page.error.value === 'failed'"
        class="mt-3"
        variant="secondary"
        @click="page.load()"
        >{{ t('common.retry') }}</BaseButton
      >
    </div>

    <template v-else-if="ev">
      <!-- Sarlavha -->
      <section class="mb-4 rounded-xl border border-border bg-surface p-4" data-testid="event-head">
        <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h1 class="text-xl font-semibold text-fg sm:text-2xl">{{ ev.title }}</h1>
              <BaseBadge :tone="EVENT_TONE[ev.type]">{{
                t(`leads.events.types.${ev.type}`)
              }}</BaseBadge>
              <BaseBadge
                :tone="
                  ev.status === 'done' ? 'success' : ev.status === 'cancelled' ? 'danger' : 'info'
                "
                data-testid="event-status"
                >{{ t(`leads.events.status.${ev.status}`) }}</BaseBadge
              >
            </div>
            <p class="mt-1 text-sm text-fg">{{ evWhen(ev.startsAt, ev.endsAt) }}</p>
            <p v-if="ev.place" class="text-sm text-fg-muted">{{ ev.place }}</p>
            <p v-if="gradesText" class="text-[13px] text-fg-muted">
              {{ t('leads.events.form.grades') }}: {{ gradesText }}
            </p>
            <p v-if="ev.note" class="mt-1 whitespace-pre-line text-[13px] text-fg-muted">
              {{ ev.note }}
            </p>
          </div>
          <div v-if="editable" class="flex shrink-0 flex-wrap gap-2">
            <BaseButton
              variant="secondary"
              size="sm"
              data-testid="event-edit"
              @click="editOpen = true"
            >
              <Pencil class="h-4 w-4" aria-hidden="true" />{{ t('common.edit') }}
            </BaseButton>
            <BaseButton
              variant="secondary"
              size="sm"
              data-testid="event-finish"
              @click="finishEvent"
            >
              <Check class="h-4 w-4" aria-hidden="true" />{{ t('leads.events.page.finish') }}
            </BaseButton>
            <BaseButton variant="danger" size="sm" data-testid="event-cancel" @click="cancelEvent">
              {{ t('leads.events.page.cancelEvent') }}
            </BaseButton>
          </div>
        </div>
        <dl class="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm" data-testid="event-stats">
          <div>
            <dt class="text-[13px] text-fg-muted">{{ t('leads.events.card.registered') }}</dt>
            <dd class="font-semibold text-fg">
              {{ cap ? `${ev.registeredCount} / ${cap}` : ev.registeredCount }}
            </dd>
          </div>
          <div>
            <dt class="text-[13px] text-fg-muted">{{ t('leads.events.regStatus.attended') }}</dt>
            <dd class="font-semibold text-success">{{ ev.attendedCount }}</dd>
          </div>
          <div>
            <dt class="text-[13px] text-fg-muted">{{ t('leads.events.regStatus.no_show') }}</dt>
            <dd class="font-semibold text-danger">{{ ev.noShowCount }}</dd>
          </div>
          <div v-for="s in ev.slots" :key="s.at" data-testid="slot-stat">
            <dt class="text-[13px] text-fg-muted">
              {{ t('leads.events.regs.slot') }} {{ evTime(s.at) }}
            </dt>
            <dd class="font-semibold" :class="slotFull(s) ? 'text-danger' : 'text-fg'">
              {{ s.registeredCount }} / {{ s.capacity }}
            </dd>
          </div>
        </dl>
      </section>

      <!-- Imtihon sessiyasi (faqat test kuni) -->
      <section
        v-if="isTest"
        class="mb-4 flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
        data-testid="exam-panel"
      >
        <div class="min-w-0">
          <h2 class="flex items-center gap-2 text-sm font-semibold text-fg">
            <ClipboardCheck class="h-4 w-4 text-primary-600" aria-hidden="true" />{{
              t('leads.events.exam.title')
            }}
          </h2>
          <p v-if="ev.examSessionId" class="text-sm text-fg" data-testid="exam-linked">
            {{ sessionTitle || t('leads.events.exam.linkedUnknown') }}
          </p>
          <p v-else class="text-[13px] text-fg-muted" data-testid="exam-none">
            {{ t('leads.events.exam.needSession') }}
          </p>
        </div>
        <div
          v-if="canManage && ev.status !== 'cancelled'"
          class="flex flex-wrap items-center gap-3"
        >
          <BaseButton
            v-if="ev.status === 'planned'"
            variant="secondary"
            size="sm"
            data-testid="exam-link"
            @click="examOpen = true"
          >
            {{ ev.examSessionId ? t('leads.events.exam.change') : t('leads.events.exam.link') }}
          </BaseButton>
          <label class="inline-flex cursor-pointer items-center gap-2 text-sm text-fg">
            <input
              v-model="attendedOnly"
              type="checkbox"
              class="h-4 w-4 accent-primary-600"
              data-testid="push-attended-only"
            />
            {{ t('leads.events.exam.attendedOnly') }}
          </label>
          <BaseButton
            size="sm"
            :disabled="!canPush"
            :loading="pushing"
            data-testid="push-to-exam"
            @click="push"
          >
            {{ t('leads.events.exam.push', { n: pushN }) }}
          </BaseButton>
        </div>
      </section>

      <!-- Ishtirokchilar -->
      <section class="rounded-xl border border-border bg-surface" data-testid="regs-card">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-border p-4">
          <h2 class="text-sm font-semibold text-fg">{{ t('leads.events.regs.title') }}</h2>
          <div class="flex flex-wrap items-center gap-2">
            <BaseSelect
              v-model="filter"
              :options="filterOptions"
              :aria-label="t('leads.events.regs.filter')"
              class="w-40"
            />
            <BaseButton
              v-if="editable"
              size="sm"
              variant="secondary"
              data-testid="add-leads"
              @click="addOpen = true"
            >
              <Plus class="h-4 w-4" aria-hidden="true" />{{ t('leads.events.add.button') }}
            </BaseButton>
            <BaseButton
              v-if="editable"
              size="sm"
              variant="secondary"
              data-testid="walk-in"
              @click="walkInOpen = true"
            >
              {{ t('leads.events.walkin.button') }}
            </BaseButton>
          </div>
        </div>

        <EmptyState v-if="shownRegs.length === 0" :title="t('leads.events.regs.empty')" />
        <template v-else>
          <!-- Keng ekran: jadval -->
          <div class="hidden overflow-x-auto md:block">
            <table class="w-full text-sm" data-testid="regs-table">
              <thead>
                <tr class="text-left text-[13px] text-fg-muted">
                  <th class="px-4 py-2 font-medium">{{ t('leads.events.regs.child') }}</th>
                  <th class="px-3 py-2 font-medium">{{ t('leads.events.regs.parent') }}</th>
                  <th class="px-3 py-2 font-medium">{{ t('leads.events.regs.phone') }}</th>
                  <th v-if="hasSlots(ev)" class="px-3 py-2 font-medium">
                    {{ t('leads.events.regs.slot') }}
                  </th>
                  <th class="px-3 py-2 font-medium">{{ t('leads.events.regs.stage') }}</th>
                  <th class="px-4 py-2 font-medium">{{ t('leads.events.regs.status') }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-border">
                <tr
                  v-for="r in shownRegs"
                  :key="r.id"
                  :class="r.status === 'cancelled' ? 'opacity-60' : ''"
                  data-testid="reg-row"
                >
                  <td class="px-4 py-2.5">
                    <RouterLink
                      v-if="r.lead"
                      :to="{ name: 'lead-profile', params: { id: r.leadId } }"
                      class="font-semibold text-fg hover:text-primary-700 hover:underline"
                      >{{ r.lead.childFullName }}</RouterLink
                    >
                  </td>
                  <td class="px-3 py-2.5 text-fg">{{ r.lead?.contactName || '—' }}</td>
                  <td class="px-3 py-2.5 text-fg-muted">{{ r.lead?.phone }}</td>
                  <td v-if="hasSlots(ev)" class="px-3 py-2.5 text-fg">
                    {{ r.slotAt ? evTime(r.slotAt) : '—' }}
                  </td>
                  <td class="px-3 py-2.5">
                    <BaseBadge v-if="r.lead" :tone="STAGE_TONE[r.lead.stage]">{{
                      t(`leads.stages.${r.lead.stage}`)
                    }}</BaseBadge>
                  </td>
                  <td class="px-4 py-2.5">
                    <DropdownMenu
                      v-if="statusMenuOn && r.status !== 'cancelled'"
                      :items="menuItems(r)"
                      :label="
                        t('leads.events.regs.menuLabel', { name: r.lead?.childFullName ?? '' })
                      "
                      trigger-test-id="reg-menu"
                      trigger-class="inline-flex h-8 items-center gap-1 rounded-full border border-border px-2.5 text-[13px] font-medium text-fg hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
                      @select="(k) => onMenu(r, k)"
                    >
                      <template #trigger>
                        <span
                          :class="
                            r.status === 'attended'
                              ? 'text-success'
                              : r.status === 'no_show'
                                ? 'text-danger'
                                : ''
                          "
                          >{{ t(`leads.events.regStatus.${r.status}`) }}</span
                        >
                        <ChevronDown class="h-3.5 w-3.5" aria-hidden="true" />
                      </template>
                    </DropdownMenu>
                    <BaseBadge v-else :tone="REG_TONE[r.status]" data-testid="reg-status">{{
                      t(`leads.events.regStatus.${r.status}`)
                    }}</BaseBadge>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- Telefon: kartalar ro'yxati -->
          <ul class="divide-y divide-border md:hidden" data-testid="regs-cards">
            <li
              v-for="r in shownRegs"
              :key="r.id"
              class="flex items-start justify-between gap-3 p-4"
              :class="r.status === 'cancelled' ? 'opacity-60' : ''"
              data-testid="reg-card"
            >
              <div class="min-w-0">
                <RouterLink
                  v-if="r.lead"
                  :to="{ name: 'lead-profile', params: { id: r.leadId } }"
                  class="block truncate font-semibold text-fg"
                  >{{ r.lead.childFullName }}</RouterLink
                >
                <p class="truncate text-[13px] text-fg-muted">
                  {{ r.lead?.contactName || '—' }} · {{ r.lead?.phone }}
                </p>
                <p class="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-fg-muted">
                  <span v-if="r.slotAt">{{ evTime(r.slotAt) }}</span>
                  <BaseBadge v-if="r.lead" :tone="STAGE_TONE[r.lead.stage]">{{
                    t(`leads.stages.${r.lead.stage}`)
                  }}</BaseBadge>
                </p>
              </div>
              <DropdownMenu
                v-if="statusMenuOn && r.status !== 'cancelled'"
                :items="menuItems(r)"
                :label="t('leads.events.regs.menuLabel', { name: r.lead?.childFullName ?? '' })"
                trigger-test-id="reg-menu-m"
                trigger-class="inline-flex h-9 shrink-0 items-center gap-1 rounded-full border border-border px-3 text-[13px] font-medium text-fg hover:bg-surface-muted"
                @select="(k) => onMenu(r, k)"
              >
                <template #trigger>
                  {{ t(`leads.events.regStatus.${r.status}`) }}
                  <ChevronDown class="h-3.5 w-3.5" aria-hidden="true" />
                </template>
              </DropdownMenu>
              <BaseBadge v-else :tone="REG_TONE[r.status]">{{
                t(`leads.events.regStatus.${r.status}`)
              }}</BaseBadge>
            </li>
          </ul>
        </template>
      </section>

      <EventFormModal :open="editOpen" :event="ev" @close="editOpen = false" @saved="onSaved" />
      <EventAddLeadsModal
        :open="addOpen"
        :event="ev"
        :registered-ids="page.registeredLeadIds.value"
        @close="addOpen = false"
        @done="onAdded"
      />
      <EventWalkInDrawer
        :open="walkInOpen"
        :event="ev"
        @close="walkInOpen = false"
        @done="onWalkIn"
      />
      <EventExamLinkModal
        :open="examOpen"
        :current="ev.examSessionId"
        :loading="examBusy"
        @close="examOpen = false"
        @confirm="linkSession"
      />
      <EventPushResultModal :open="!!pushResult" :result="pushResult" @close="pushResult = null" />
      <BaseModal
        :open="!!moving"
        :title="t('leads.events.regs.moveTitle')"
        size="sm"
        @close="moving = null"
      >
        <BaseSelect
          v-model="moveSlotAt"
          :label="t('leads.events.regs.slot')"
          :options="slotOptions"
          data-testid="move-slot"
        />
        <template #footer>
          <BaseButton variant="secondary" :disabled="moveBusy" @click="moving = null">{{
            t('common.cancel')
          }}</BaseButton>
          <BaseButton
            :disabled="!moveSlotAt || moveSlotAt === moving?.slotAt"
            :loading="moveBusy"
            data-testid="move-save"
            @click="doMove"
          >
            {{ t('common.save') }}
          </BaseButton>
        </template>
      </BaseModal>
    </template>
  </div>
</template>
