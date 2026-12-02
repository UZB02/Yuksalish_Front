<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  Ban,
  CheckCircle2,
  HeartHandshake,
  KeyRound,
  Pencil,
  Phone,
  Trash2,
  UserPlus,
} from 'lucide-vue-next'
import { parentsApi } from '@/api/parents.api'
import type { ParentLinkItem, StudentInvite, StudentParents } from '@/api/types'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import DropdownMenu, { type DropdownItem } from '@/components/ui/DropdownMenu.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { useConfirm } from '@/composables/useConfirm'
import { useParentLinkActions } from '@/composables/useParentLinkActions'
import { useAuthStore } from '@/stores/auth'
import { useToast } from '@/composables/useToast'
import { errorMessage, detailedErrorMessage } from '@/utils/errors'
import { formatDate, formatDateTimeTashkent } from '@/utils/format'
import { formatPhone, statusTone } from '@/utils/parents'
import ParentFormModal from './ParentFormModal.vue'
import ParentPhoneChangeModal from './ParentPhoneChangeModal.vue'
import ParentPhoneVerifiedBadge from './ParentPhoneVerifiedBadge.vue'
import ParentInviteModal from './ParentInviteModal.vue'

const props = defineProps<{
  studentId: string
  studentName: string
  className?: string
  /** O'quvchi faol emas: taklif kodi berilmaydi */
  inviteDisabled?: boolean
}>()

const { t } = useI18n()
const toast = useToast()
const { confirm } = useConfirm()
const auth = useAuthStore()

const data = ref<StudentParents | null>(null)
const loading = ref(true)
const error = ref('')
let seq = 0

async function load(silent = false) {
  const current = ++seq
  if (!silent) loading.value = true
  error.value = ''
  try {
    const res = await parentsApi.forStudent(props.studentId)
    if (current === seq) data.value = res
  } catch (e) {
    if (current === seq && !silent) {
      data.value = null
      error.value = errorMessage(e, t)
    }
  } finally {
    if (current === seq) loading.value = false
  }
}
onMounted(() => load())
watch(
  () => props.studentId,
  () => load(),
)

const actions = useParentLinkActions(() => load(true))
const parents = computed(() => data.value?.parents ?? [])

// ---- Qo'shish / tahrirlash ----
const formOpen = ref(false)
const editing = ref<ParentLinkItem | null>(null)
function openAdd() {
  editing.value = null
  formOpen.value = true
}
function openEdit(link: ParentLinkItem) {
  editing.value = link
  formOpen.value = true
}

// ---- Telefonni o'zgartirish (faqat superadmin) ----
const phoneLink = ref<ParentLinkItem | null>(null)
const phoneOpen = ref(false)

// ---- Taklif kodi (kod faqat bir marta ko'rsatiladi) ----
const invite = ref<StudentInvite | null>(null)
const inviteOpen = ref(false)
const inviting = ref(false)
async function createInvite() {
  if (data.value?.activeInvite) {
    const ok = await confirm({
      title: t('parents.invite.replaceTitle'),
      message: t('parents.invite.replaceText'),
      confirmText: t('parents.invite.replaceConfirm'),
      variant: 'danger',
    })
    if (!ok) return
  }
  inviting.value = true
  try {
    invite.value = await parentsApi.invite(props.studentId)
    inviteOpen.value = true
    await load(true)
  } catch (e) {
    toast.error(detailedErrorMessage(e, t))
  } finally {
    inviting.value = false
  }
}
function closeInvite() {
  inviteOpen.value = false
  // Kod xotiradan o'chiriladi: qayta ko'rsatilmaydi
  invite.value = null
}

function menuItems(l: ParentLinkItem): DropdownItem[] {
  const items: DropdownItem[] = [{ key: 'edit', label: t('parents.actions.edit'), icon: Pencil }]
  if (l.status === 'pending') {
    items.push({ key: 'confirm', label: t('parents.actions.confirm'), icon: CheckCircle2 })
  }
  items.push(
    l.status === 'blocked'
      ? { key: 'unblock', label: t('parents.actions.unblock'), icon: CheckCircle2 }
      : { key: 'block', label: t('parents.actions.block'), icon: Ban, danger: true },
  )
  if (auth.isSuperadmin && l.parent) {
    items.push({ key: 'phone', label: t('parents.phoneChange.action'), icon: Phone })
  }
  items.push({
    key: 'remove',
    label: t('parents.actions.remove'),
    icon: Trash2,
    danger: true,
    separator: true,
  })
  return items
}

function onMenu(l: ParentLinkItem, key: string) {
  if (key === 'edit') openEdit(l)
  else if (key === 'confirm') void actions.approve(l)
  else if (key === 'block') void actions.block(l, props.studentName)
  else if (key === 'unblock') void actions.unblock(l, props.studentName)
  else if (key === 'phone') {
    phoneLink.value = l
    phoneOpen.value = true
  } else if (key === 'remove') void actions.remove(l, props.studentName)
}

function createdBy(l: ParentLinkItem): string {
  return l.createdBy
    ? t('parents.createdByAdmin', { name: l.createdBy.fullName })
    : t('parents.createdByParent')
}
</script>

<template>
  <section
    class="card p-4 sm:p-5"
    aria-labelledby="student-parents-title"
    data-testid="student-parents"
  >
    <header class="mb-3 flex flex-wrap items-center gap-3">
      <span
        class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-600"
      >
        <HeartHandshake class="h-[1.125rem] w-[1.125rem]" aria-hidden="true" />
      </span>
      <!-- Tor kartada sarlavha siqilib bo'linmasin: joy yetmasa tugmalar keyingi qatorga tushadi -->
      <h2
        id="student-parents-title"
        class="min-w-[9rem] flex-1 whitespace-nowrap text-base font-semibold text-fg"
      >
        {{ t('parents.student.title') }}<span v-if="data"> ({{ parents.length }})</span>
      </h2>
      <div class="flex flex-wrap gap-2">
        <BaseButton
          variant="secondary"
          size="sm"
          :loading="inviting"
          :disabled="loading || inviteDisabled"
          data-testid="parent-invite-btn"
          @click="createInvite"
        >
          <KeyRound class="h-4 w-4" aria-hidden="true" /> {{ t('parents.actions.invite') }}
        </BaseButton>
        <BaseButton size="sm" :disabled="loading" data-testid="parent-add-btn" @click="openAdd">
          <UserPlus class="h-4 w-4" aria-hidden="true" /> {{ t('parents.actions.add') }}
        </BaseButton>
      </div>
    </header>

    <p
      v-if="data?.activeInvite"
      class="mb-3 rounded-lg bg-surface-muted px-3 py-2 text-xs text-fg-muted"
      data-testid="parent-active-invite"
    >
      {{ t('parents.student.activeInvite', { date: formatDate(data.activeInvite.expiresAt) }) }}
    </p>

    <div v-if="loading" class="space-y-2">
      <Skeleton class="h-14 w-full" />
      <Skeleton class="h-14 w-full" />
    </div>
    <EmptyState v-else-if="error" :title="t('parents.student.loadFailed')" :description="error">
      <BaseButton variant="secondary" @click="load()">{{ t('common.retry') }}</BaseButton>
    </EmptyState>
    <p
      v-else-if="parents.length === 0"
      class="py-4 text-center text-sm text-fg-muted"
      data-testid="parents-empty"
    >
      {{ t('parents.student.empty') }}
    </p>
    <ul v-else class="divide-y divide-border" data-testid="parents-list">
      <li
        v-for="l in parents"
        :key="l.id"
        class="flex items-start gap-3 py-3"
        data-testid="parent-row"
      >
        <div class="min-w-0 flex-1 space-y-1">
          <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span class="min-w-0 break-words font-medium text-fg">{{ l.parent?.fullName }}</span>
            <BaseBadge tone="neutral">{{ t(`parents.relations.${l.relation}`) }}</BaseBadge>
            <ParentPhoneVerifiedBadge v-if="l.parent?.phoneVerifiedAt" />
            <BaseBadge :tone="statusTone(l.status)" data-testid="parent-status">
              {{ t(`parents.statuses.${l.status}`) }}
            </BaseBadge>
          </div>
          <p class="text-sm text-fg-muted">
            <a
              v-if="l.parent"
              :href="`tel:${l.parent.phone}`"
              class="hover:text-primary-600 hover:underline"
              >{{ formatPhone(l.parent.phone) }}</a
            >
            <span aria-hidden="true"> · </span>
            {{
              l.parent?.activated
                ? t('parents.account.activated')
                : t('parents.account.notActivated')
            }}
          </p>
          <p class="text-xs text-fg-muted" :title="formatDateTimeTashkent(l.createdAt)">
            {{ t(`parents.sources.${l.source}`) }} · {{ createdBy(l) }} ·
            {{ formatDateTimeTashkent(l.createdAt) }}
          </p>
        </div>
        <DropdownMenu
          :items="menuItems(l)"
          :label="`${t('parents.actions.more')}: ${l.parent?.fullName ?? ''}`"
          :trigger-test-id="`parent-menu-${l.id}`"
          @select="onMenu(l, $event)"
        />
      </li>
    </ul>

    <ParentFormModal
      :open="formOpen"
      :student-id="studentId"
      :student-name="studentName"
      :link="editing"
      @close="formOpen = false"
      @saved="load(true)"
    />
    <ParentPhoneChangeModal
      :open="phoneOpen"
      :parent="phoneLink?.parent ?? null"
      @close="phoneOpen = false"
      @done="load(true)"
    />
    <ParentInviteModal
      :open="inviteOpen"
      :invite="invite"
      :class-name="className"
      @close="closeInvite"
    />
  </section>
</template>
