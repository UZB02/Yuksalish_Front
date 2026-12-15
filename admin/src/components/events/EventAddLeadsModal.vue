<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Search } from 'lucide-vue-next'
import { admissionEventsApi } from '@/api/admissionEvents.api'
import type { AdmissionEvent } from '@/api/admissionEvents.api'
import { leadsApi } from '@/api/leads.api'
import type { LeadListItem } from '@/api/leads.api'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import type { SelectOption } from '@/components/ui/BaseSelect.vue'
import { useDebounce } from '@/composables/useDebounce'
import { useToast } from '@/composables/useToast'
import { detailedErrorMessage } from '@/utils/errors'
import { evTime, hasSlots, slotFull } from '@/utils/events'
import { isOpenStage } from '@/utils/leads'

/** "+ Lid qo'shish": mavjud lidlarni qidirib ko'p tanlash, slot tanlash, yozish (sig'im 409 xabari) */
const props = defineProps<{
  open: boolean
  event: AdmissionEvent
  /** Allaqachon yozilgan (bekor qilinmagan) lidlar */
  registeredIds: Set<string>
}>()
const emit = defineEmits<{ close: []; done: [] }>()

const MAX = 100
const { t } = useI18n()
const toast = useToast()

const q = ref('')
const qd = useDebounce(q, 300)
const results = ref<LeadListItem[]>([])
const searching = ref(false)
const searchFailed = ref(false)
const selected = ref(new Map<string, LeadListItem>())
const slotAt = ref('')
const saving = ref(false)
const error = ref('')

async function search() {
  searching.value = true
  searchFailed.value = false
  try {
    results.value = (await leadsApi.list({ q: qd.value.trim() || undefined, limit: 20 })).items
  } catch {
    results.value = []
    searchFailed.value = true
  } finally {
    searching.value = false
  }
}

watch(
  () => props.open,
  (o) => {
    if (!o) return
    q.value = ''
    selected.value = new Map()
    slotAt.value = ''
    error.value = ''
    void search()
  },
  { immediate: true },
)
watch(qd, () => {
  if (props.open) void search()
})

const slotted = computed(() => hasSlots(props.event))
const slotOptions = computed<SelectOption[]>(() => [
  { value: '', label: t('leads.events.add.slotPlaceholder') },
  ...props.event.slots.map((s) => ({
    value: s.at,
    label: `${evTime(s.at)} · ${s.registeredCount} / ${s.capacity}${slotFull(s) ? ` · ${t('leads.events.add.slotFull')}` : ''}`,
    disabled: slotFull(s),
  })),
])

type Why = 'registered' | 'closed' | null
const whyBlocked = (l: LeadListItem): Why =>
  props.registeredIds.has(l.id) ? 'registered' : !isOpenStage(l.stage) ? 'closed' : null

function toggle(l: LeadListItem) {
  if (whyBlocked(l)) return
  const m = new Map(selected.value)
  if (m.has(l.id)) m.delete(l.id)
  else if (m.size < MAX) m.set(l.id, l)
  selected.value = m
}

const canSubmit = computed(
  () => selected.value.size > 0 && (!slotted.value || !!slotAt.value) && !saving.value,
)

async function submit() {
  if (!canSubmit.value) return
  saving.value = true
  error.value = ''
  try {
    const r = await admissionEventsApi.register(props.event.id, {
      leadIds: [...selected.value.keys()],
      slotAt: slotted.value ? slotAt.value : undefined,
    })
    toast.success(
      r.skipped.length
        ? t('leads.events.add.resultSkipped', { n: r.registered.length, m: r.skipped.length })
        : t('leads.events.add.result', { n: r.registered.length }),
    )
    emit('done')
  } catch (e) {
    // 409 (sig'im yetmadi) va boshqa tekshiruv xatolari: hech kim yozilmagan, tanlov saqlanadi
    error.value = detailedErrorMessage(e, t)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <BaseModal :open="open" :title="t('leads.events.add.title')" size="lg" @close="emit('close')">
    <div class="space-y-3">
      <div class="relative">
        <Search
          class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted"
          aria-hidden="true"
        />
        <input
          v-model="q"
          type="search"
          :placeholder="t('leads.events.add.search')"
          :aria-label="t('leads.events.add.search')"
          class="h-10 w-full rounded-lg border border-border bg-surface pl-9 pr-3 text-sm text-fg placeholder:text-fg-muted/70 focus:border-primary-500"
          data-testid="add-search"
        />
      </div>
      <BaseSelect
        v-if="slotted"
        v-model="slotAt"
        :label="t('leads.events.add.slot')"
        :options="slotOptions"
        required
        data-testid="add-slot"
      />
      <p v-if="searchFailed" class="text-[13px] text-danger" role="alert">
        {{ t('leads.loadError') }}
      </p>
      <ul
        class="max-h-72 divide-y divide-border overflow-y-auto rounded-lg border border-border"
        :aria-busy="searching"
        data-testid="add-results"
      >
        <li
          v-if="!searching && results.length === 0"
          class="px-3 py-6 text-center text-[13px] text-fg-muted"
        >
          {{ t('leads.events.add.empty') }}
        </li>
        <li v-for="l in results" :key="l.id">
          <label
            class="flex items-center gap-3 px-3 py-2.5 text-sm"
            :class="
              whyBlocked(l)
                ? 'cursor-not-allowed opacity-60'
                : 'cursor-pointer hover:bg-surface-muted'
            "
          >
            <input
              type="checkbox"
              class="h-4 w-4 shrink-0 accent-primary-600"
              :checked="selected.has(l.id) || whyBlocked(l) === 'registered'"
              :disabled="!!whyBlocked(l)"
              data-testid="add-lead"
              @change="toggle(l)"
            />
            <span class="min-w-0 flex-1">
              <b class="block truncate text-fg">{{ l.childFullName }}</b>
              <span class="block truncate text-[13px] text-fg-muted">
                {{ l.contactName || '—' }} · {{ l.phone }} · {{ t(`leads.stages.${l.stage}`) }}
              </span>
            </span>
            <span v-if="whyBlocked(l)" class="shrink-0 text-[13px] text-fg-muted">{{
              t(`leads.events.add.${whyBlocked(l)}`)
            }}</span>
          </label>
        </li>
      </ul>
      <p class="text-[13px] text-fg-muted" data-testid="add-count">
        {{ t('leads.events.add.selected', { n: selected.size }) }}
        <template v-if="selected.size >= MAX">
          · {{ t('leads.events.add.max', { n: MAX }) }}</template
        >
      </p>
      <p
        v-if="error"
        class="whitespace-pre-line text-sm text-danger"
        role="alert"
        data-testid="add-error"
      >
        {{ error }}
      </p>
    </div>
    <template #footer>
      <BaseButton variant="secondary" :disabled="saving" @click="emit('close')">{{
        t('common.cancel')
      }}</BaseButton>
      <BaseButton :disabled="!canSubmit" :loading="saving" data-testid="add-submit" @click="submit">
        {{ t('leads.events.add.submit', { n: selected.size }) }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
