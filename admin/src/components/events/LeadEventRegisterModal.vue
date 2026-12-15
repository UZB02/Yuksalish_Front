<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { admissionEventsApi } from '@/api/admissionEvents.api'
import type { AdmissionEvent } from '@/api/admissionEvents.api'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import type { SelectOption } from '@/components/ui/BaseSelect.vue'
import { useToast } from '@/composables/useToast'
import { detailedErrorMessage } from '@/utils/errors'
import { evTime, evWhen, hasSlots, slotFull, tashkentDate, totalCapacity } from '@/utils/events'

/** Lid profilidan "Tadbirga yozish": kelgusi tadbirlar ro'yxati va (bo'lsa) slot */
const props = defineProps<{
  open: boolean
  leadId: string
  /** Allaqachon yozilgan (bekor qilinmagan) tadbirlar */
  registeredEventIds: Set<string>
}>()
const emit = defineEmits<{ close: []; done: [] }>()

const { t } = useI18n()
const toast = useToast()
const events = ref<AdmissionEvent[]>([])
const loading = ref(false)
const failed = ref(false)
const pickedId = ref('')
const slotAt = ref('')
const saving = ref(false)
const error = ref('')

watch(
  () => props.open,
  async (o) => {
    if (!o) return
    pickedId.value = ''
    slotAt.value = ''
    error.value = ''
    failed.value = false
    loading.value = true
    try {
      const r = await admissionEventsApi.list({ status: 'planned', from: tashkentDate() })
      const now = Date.now()
      events.value = r.items.filter((e) => new Date(e.endsAt ?? e.startsAt).getTime() >= now)
    } catch {
      events.value = []
      failed.value = true
    } finally {
      loading.value = false
    }
  },
  { immediate: true },
)

const picked = computed(() => events.value.find((e) => e.id === pickedId.value) ?? null)
const slotted = computed(() => !!picked.value && hasSlots(picked.value))
const slotOptions = computed<SelectOption[]>(() => [
  { value: '', label: t('leads.events.add.slotPlaceholder') },
  ...(picked.value?.slots ?? []).map((s) => ({
    value: s.at,
    label: `${evTime(s.at)} · ${s.registeredCount} / ${s.capacity}${slotFull(s) ? ` · ${t('leads.events.add.slotFull')}` : ''}`,
    disabled: slotFull(s),
  })),
])
const canSubmit = computed(
  () => !!picked.value && (!slotted.value || !!slotAt.value) && !saving.value,
)

function pick(e: AdmissionEvent) {
  if (props.registeredEventIds.has(e.id)) return
  pickedId.value = e.id
  slotAt.value = ''
  error.value = ''
}

async function submit() {
  if (!picked.value || !canSubmit.value) return
  saving.value = true
  error.value = ''
  try {
    await admissionEventsApi.register(picked.value.id, {
      leadIds: [props.leadId],
      slotAt: slotted.value ? slotAt.value : undefined,
    })
    toast.success(t('leads.events.profile.registered'))
    emit('done')
  } catch (e) {
    error.value = detailedErrorMessage(e, t)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <BaseModal :open="open" :title="t('leads.events.profile.registerTitle')" @close="emit('close')">
    <div class="space-y-3">
      <p v-if="failed" class="text-sm text-danger" role="alert">{{ t('leads.loadError') }}</p>
      <p
        v-else-if="!loading && events.length === 0"
        class="rounded-lg bg-surface-muted px-3 py-2 text-sm text-fg-muted"
        data-testid="reg-no-events"
      >
        {{ t('leads.events.profile.noUpcoming') }}
      </p>
      <ul
        v-else
        class="max-h-64 space-y-1.5 overflow-y-auto"
        role="radiogroup"
        :aria-label="t('leads.events.title')"
      >
        <li v-for="e in events" :key="e.id">
          <button
            type="button"
            role="radio"
            :aria-checked="pickedId === e.id"
            :disabled="registeredEventIds.has(e.id)"
            class="w-full rounded-lg border px-3 py-2 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60"
            :class="
              pickedId === e.id
                ? 'border-primary-600 bg-primary-100/60'
                : 'border-border hover:bg-surface-muted'
            "
            data-testid="reg-event"
            @click="pick(e)"
          >
            <b class="block text-fg">{{ e.title }}</b>
            <span class="block text-[13px] text-fg-muted">
              {{ t(`leads.events.types.${e.type}`) }} · {{ evWhen(e.startsAt, e.endsAt) }}
              <template v-if="totalCapacity(e)">
                · {{ e.registeredCount }} / {{ totalCapacity(e) }}</template
              >
              <template v-if="registeredEventIds.has(e.id)">
                · {{ t('leads.events.add.registered') }}</template
              >
            </span>
          </button>
        </li>
      </ul>
      <BaseSelect
        v-if="slotted"
        v-model="slotAt"
        :label="t('leads.events.add.slot')"
        :options="slotOptions"
        required
        data-testid="reg-slot"
      />
      <p
        v-if="error"
        class="whitespace-pre-line text-sm text-danger"
        role="alert"
        data-testid="reg-error"
      >
        {{ error }}
      </p>
    </div>
    <template #footer>
      <BaseButton variant="secondary" :disabled="saving" @click="emit('close')">{{
        t('common.cancel')
      }}</BaseButton>
      <BaseButton :disabled="!canSubmit" :loading="saving" data-testid="reg-submit" @click="submit">
        {{ t('leads.events.profile.submit') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
