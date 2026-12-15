<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { AlertTriangle, Info } from 'lucide-vue-next'
import { academicYearsApi } from '@/api/academicYears.api'
import { admissionEventsApi } from '@/api/admissionEvents.api'
import type { AdmissionEvent } from '@/api/admissionEvents.api'
import type { AcademicYear } from '@/api/types'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import type { SelectOption } from '@/components/ui/BaseSelect.vue'
import LeadFormFields from '@/components/leads/LeadFormFields.vue'
import SideDrawer from '@/components/leads/SideDrawer.vue'
import { useNewLead } from '@/composables/useNewLead'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import { detailedErrorMessage } from '@/utils/errors'
import { evTime, hasSlots, slotFull } from '@/utils/events'

/**
 * "Kelib qoldi" (walk-in): yangi oila lid sifatida yaratiladi va darhol "Keldi" bo'ladi.
 * Forma maydonlari va takror ogohlantirishi L1 "Yangi lid" bilan bir xil (useNewLead qayta ishlatiladi).
 */
const props = defineProps<{ open: boolean; event: AdmissionEvent }>()
const emit = defineEmits<{ close: []; done: [] }>()

const { t } = useI18n()
const router = useRouter()
const toast = useToast()
const auth = useAuthStore()

const slotAt = ref('')
const slotError = ref(false)

const nl = useNewLead(
  { source: 'open_day' },
  {
    create: async (p) => {
      // Manba backendda doim `open_day`: yuborilmaydi
      const body = { ...p } as Record<string, unknown>
      delete body.source
      const r = await admissionEventsApi.walkIn(props.event.id, {
        ...(body as Omit<typeof p, 'source'>),
        slotAt: hasSlots(props.event) ? slotAt.value : undefined,
      })
      return { id: r.lead.id }
    },
  },
)
const { form, errors } = nl

const years = ref<AcademicYear[]>([])
onMounted(async () => {
  try {
    years.value = (await academicYearsApi.list()).items
  } catch {
    // ixtiyoriy
  }
})

watch(
  () => props.open,
  (o) => {
    if (!o) return
    nl.reset()
    form.source = 'open_day'
    if (auth.user?.id) form.ownerId = auth.user.id
    slotAt.value = ''
    slotError.value = false
  },
  { immediate: true },
)

const ownerOptions = computed<SelectOption[]>(() => [
  { value: '', label: t('leads.form.ownerNone') },
  ...(auth.user ? [{ value: auth.user.id, label: t('leads.form.ownerMe') }] : []),
])
const yearOptions = computed<SelectOption[]>(() =>
  years.value.map((y) => ({ value: y.id, label: y.name })),
)
const slotOptions = computed<SelectOption[]>(() => [
  { value: '', label: t('leads.events.add.slotPlaceholder') },
  ...props.event.slots.map((s) => ({
    value: s.at,
    label: `${evTime(s.at)} · ${s.registeredCount} / ${s.capacity}${slotFull(s) ? ` · ${t('leads.events.add.slotFull')}` : ''}`,
    disabled: slotFull(s),
  })),
])

const topDuplicate = computed(() => nl.duplicates.value.find((d) => d.similarName))
const phoneHint = computed(() => (nl.checking.value ? t('leads.duplicate.checking') : undefined))

function openExisting(id: string) {
  emit('close')
  void router.push({ name: 'lead-profile', params: { id } })
}

async function save() {
  slotError.value = hasSlots(props.event) && !slotAt.value
  if (slotError.value) return
  const r = await nl.submit()
  if (r.status === 'created') {
    toast.success(t('leads.events.walkin.created'))
    emit('done')
  } else if (r.status === 'error') {
    toast.error(detailedErrorMessage(r.error, t))
  }
}
</script>

<template>
  <SideDrawer :open="open" :title="t('leads.events.walkin.title')" @close="emit('close')">
    <form id="walkin-form" class="space-y-4" novalidate @submit.prevent="save">
      <p class="text-[13px] text-fg-muted">{{ t('leads.events.walkin.hint') }}</p>
      <BaseSelect
        v-if="hasSlots(event)"
        v-model="slotAt"
        :label="t('leads.events.add.slot')"
        :options="slotOptions"
        required
        :error="slotError ? t('leads.events.add.slotRequired') : undefined"
        data-testid="walkin-slot"
      />
      <LeadFormFields
        :form="form"
        :errors="errors"
        :owner-options="ownerOptions"
        :year-options="yearOptions"
        :phone-hint="phoneHint"
        hide-source
      >
        <template #after-phone>
          <div
            v-if="nl.showDuplicateWarning.value && topDuplicate"
            class="rounded-lg border border-warning/40 bg-warning-soft px-3 py-2.5 text-[13px] text-fg"
            role="alert"
            data-testid="dup-warning"
          >
            <p class="flex items-start gap-2">
              <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
              <span>
                {{ t('leads.duplicate.warning') }}
                <b>{{ topDuplicate.childFullName }}</b>
                ({{ t(`leads.stages.${topDuplicate.stage}`)
                }}<template v-if="topDuplicate.ownerName">
                  , {{ t('leads.duplicate.owner', { name: topDuplicate.ownerName }) }}</template
                >)
              </span>
            </p>
            <div class="mt-2 flex flex-wrap gap-2">
              <BaseButton
                v-if="topDuplicate.canOpen"
                size="sm"
                variant="secondary"
                data-testid="dup-open"
                @click="openExisting(topDuplicate.id)"
              >
                {{ t('leads.duplicate.openExisting') }}
              </BaseButton>
              <BaseButton
                size="sm"
                variant="ghost"
                data-testid="dup-continue"
                @click="nl.continueAnyway()"
              >
                {{ t('leads.duplicate.otherChild') }}
              </BaseButton>
            </div>
          </div>
          <p
            v-else-if="nl.showSiblingNote.value"
            class="flex items-start gap-2 rounded-lg bg-surface-muted px-3 py-2 text-[13px] text-fg-muted"
            data-testid="dup-sibling"
          >
            <Info class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {{ t('leads.duplicate.sibling', { n: nl.duplicates.value.length }) }}
          </p>
        </template>
      </LeadFormFields>
    </form>
    <template #footer>
      <BaseButton variant="secondary" :disabled="nl.submitting.value" @click="emit('close')">
        {{ t('common.cancel') }}
      </BaseButton>
      <BaseButton
        type="submit"
        form="walkin-form"
        :loading="nl.submitting.value"
        data-testid="walkin-save"
      >
        {{ t('leads.events.walkin.save') }}
      </BaseButton>
    </template>
  </SideDrawer>
</template>
