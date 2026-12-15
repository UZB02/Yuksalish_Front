<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { AlertTriangle, Info } from 'lucide-vue-next'
import { academicYearsApi } from '@/api/academicYears.api'
import type { AcademicYear } from '@/api/types'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import type { SelectOption } from '@/components/ui/BaseSelect.vue'
import { useNewLead } from '@/composables/useNewLead'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import { detailedErrorMessage } from '@/utils/errors'
import { localAt } from '@/utils/leads'
import { LEAD_TASK_TYPES } from '@/api/leads.api'
import { ref } from 'vue'
import LeadFormFields from './LeadFormFields.vue'
import SideDrawer from './SideDrawer.vue'

const props = defineProps<{
  open: boolean
  /** Doskadagi mas'ullar (xodim ro'yxati API si yo'q: faqat ma'lum xodimlar) */
  knownOwners: { id: string; name: string }[]
}>()
const emit = defineEmits<{ close: []; created: [id: string] }>()

const { t } = useI18n()
const router = useRouter()
const toast = useToast()
const auth = useAuthStore()

const nl = useNewLead()
const { form, errors } = nl

const years = ref<AcademicYear[]>([])
onMounted(async () => {
  try {
    years.value = (await academicYearsApi.list()).items
  } catch {
    // Ruxsat yo'q yoki xato: "o'quv yili" ixtiyoriy, bo'sh qoladi
  }
})

const ownerOptions = computed<SelectOption[]>(() => {
  const me = auth.user
  const list: SelectOption[] = [{ value: '', label: t('leads.form.ownerNone') }]
  if (me) list.push({ value: me.id, label: t('leads.form.ownerMe') })
  for (const o of props.knownOwners) {
    if (o.id !== me?.id) list.push({ value: o.id, label: o.name })
  }
  return list
})
const yearOptions = computed<SelectOption[]>(() =>
  years.value.map((y) => ({ value: y.id, label: y.name })),
)
const taskTypeOptions = computed<SelectOption[]>(() =>
  LEAD_TASK_TYPES.map((x) => ({ value: x, label: t(`leads.taskTypes.${x}`) })),
)

watch(
  () => props.open,
  (o) => {
    if (o) {
      nl.reset()
      // Mas'ul standarti: men (backend ham yaratganga biriktiradi); birinchi vazifa: ertaga 10:00 qo'ng'iroq
      if (auth.user?.id) form.ownerId = auth.user.id
      form.taskDueAt = localAt(new Date(), 1, 10)
    }
  },
  { immediate: true },
)

const topDuplicate = computed(() => nl.duplicates.value.find((d) => d.similarName))
const phoneHint = computed(() => (nl.checking.value ? t('leads.duplicate.checking') : undefined))

function openExisting(id: string) {
  emit('close')
  void router.push({ name: 'lead-profile', params: { id } })
}

async function save() {
  const r = await nl.submit()
  if (r.status === 'created') {
    toast.success(r.taskFailed ? t('leads.new.createdTaskFailed') : t('leads.new.created'))
    emit('created', r.id)
  } else if (r.status === 'error') {
    toast.error(detailedErrorMessage(r.error, t))
  }
}
</script>

<template>
  <SideDrawer :open="open" :title="t('leads.new.title')" @close="emit('close')">
    <form id="new-lead-form" class="space-y-4" novalidate @submit.prevent="save">
      <LeadFormFields
        :form="form"
        :errors="errors"
        :owner-options="ownerOptions"
        :year-options="yearOptions"
        :phone-hint="phoneHint"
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
          <p
            v-if="nl.existingFamily.value"
            class="text-[13px] text-fg-muted"
            data-testid="dup-family"
          >
            {{ t('leads.duplicate.family') }}
          </p>
        </template>

        <div class="rounded-lg border border-border p-3">
          <label class="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-fg">
            <input
              v-model="form.taskEnabled"
              type="checkbox"
              class="h-4 w-4 accent-primary-600"
              data-testid="first-task-toggle"
            />
            {{ t('leads.new.firstTask') }}
          </label>
          <div v-if="form.taskEnabled" class="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <BaseSelect
              v-model="form.taskType"
              :label="t('leads.task.type')"
              :options="taskTypeOptions"
            />
            <BaseInput
              v-model="form.taskDueAt"
              type="datetime-local"
              :label="t('leads.task.dueAt')"
              :error="errors.taskDueAt ? t('leads.form.required') : undefined"
            />
          </div>
        </div>
      </LeadFormFields>
    </form>
    <template #footer>
      <BaseButton variant="secondary" :disabled="nl.submitting.value" @click="emit('close')">
        {{ t('common.cancel') }}
      </BaseButton>
      <BaseButton
        type="submit"
        form="new-lead-form"
        :loading="nl.submitting.value"
        data-testid="new-lead-save"
      >
        {{ t('common.save') }}
      </BaseButton>
    </template>
  </SideDrawer>
</template>
