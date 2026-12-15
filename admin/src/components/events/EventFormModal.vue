<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus, X } from 'lucide-vue-next'
import { admissionEventsApi, EVENT_TYPES } from '@/api/admissionEvents.api'
import type { AdmissionEvent } from '@/api/admissionEvents.api'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import type { SelectOption } from '@/components/ui/BaseSelect.vue'
import { useEventForm } from '@/composables/useEventForm'
import { useToast } from '@/composables/useToast'
import { detailedErrorMessage } from '@/utils/errors'

/** "+ Tadbir" va tahrirlash: tur (tahrirda o'zgarmaydi), vaqt, joy, sig'im yoki slotlar, sinflar */
const props = defineProps<{ open: boolean; event?: AdmissionEvent | null }>()
const emit = defineEmits<{ close: []; saved: [event: AdmissionEvent] }>()

const { t } = useI18n()
const toast = useToast()
const ef = useEventForm()
const { form, errors } = ef
const saving = ref(false)
const serverError = ref('')

watch(
  () => props.open,
  (o) => {
    if (!o) return
    serverError.value = ''
    if (props.event) ef.fromEvent(props.event)
    else ef.reset()
  },
  { immediate: true },
)

const isEdit = computed(() => !!props.event)
const typeOptions = computed<SelectOption[]>(() =>
  EVENT_TYPES.map((x) => ({ value: x, label: t(`leads.events.types.${x}`) })),
)
const usesSlots = computed(() => form.type !== 'open_day')
const gradeLabel = (g: number) => (g === 0 ? t('leads.gradePrep') : String(g))

function onType(v: string | null | undefined) {
  form.type = (v as typeof form.type) ?? 'open_day'
  if (form.type === 'open_day') form.slots = []
}

async function save() {
  serverError.value = ''
  if (!ef.validate()) return
  saving.value = true
  try {
    const saved = props.event
      ? await admissionEventsApi.update(props.event.id, ef.toPatchPayload())
      : await admissionEventsApi.create(ef.toCreatePayload())
    toast.success(t(isEdit.value ? 'leads.events.form.saved' : 'leads.events.form.created'))
    emit('saved', saved)
  } catch (e) {
    serverError.value = detailedErrorMessage(e, t)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <BaseModal
    :open="open"
    :title="t(isEdit ? 'leads.events.form.titleEdit' : 'leads.events.form.titleNew')"
    size="lg"
    persistent
    @close="emit('close')"
  >
    <form id="event-form" class="space-y-4" novalidate @submit.prevent="save">
      <BaseSelect
        :model-value="form.type"
        :label="t('leads.events.form.type')"
        :options="typeOptions"
        :disabled="isEdit"
        data-testid="event-type"
        @update:model-value="onType"
      />
      <BaseInput
        v-model="form.title"
        :label="t('leads.events.form.title')"
        required
        maxlength="150"
        :error="errors.title ? t('leads.form.required') : undefined"
        data-testid="event-title"
      />
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <BaseInput
          v-model="form.startsAt"
          type="datetime-local"
          :label="t('leads.events.form.startsAt')"
          required
          :error="errors.startsAt ? t('leads.form.required') : undefined"
          data-testid="event-starts"
        />
        <BaseInput
          v-model="form.endsAt"
          type="datetime-local"
          :label="t('leads.events.form.endsAt')"
          :error="errors.endsAt ? t('leads.events.form.endsOrder') : undefined"
          data-testid="event-ends"
        />
      </div>
      <p class="-mt-2 text-[13px] text-fg-muted">{{ t('leads.events.form.tzHint') }}</p>
      <BaseInput v-model="form.place" :label="t('leads.events.form.place')" maxlength="200" />

      <BaseInput
        v-if="!usesSlots"
        v-model="form.capacity"
        inputmode="numeric"
        :label="t('leads.events.form.capacity')"
        :hint="t('leads.events.form.capacityHint')"
        :error="errors.capacity ? t('leads.events.form.number') : undefined"
        data-testid="event-capacity"
      />

      <fieldset v-else class="rounded-lg border border-border p-3" data-testid="slots-box">
        <legend class="px-1 text-sm font-medium text-fg">{{ t('leads.events.form.slots') }}</legend>
        <p class="mb-2 text-[13px] text-fg-muted">{{ t('leads.events.form.slotsHint') }}</p>
        <ul class="space-y-2">
          <li
            v-for="(row, i) in form.slots"
            :key="i"
            class="grid grid-cols-[1fr_5.5rem_2.25rem] items-end gap-2 sm:grid-cols-[1fr_8rem_2.25rem]"
            data-testid="slot-row"
          >
            <BaseInput
              v-model="row.at"
              type="datetime-local"
              :label="t('leads.events.form.slotTime')"
              :error="
                errors.slots[i] === 'time'
                  ? t('leads.events.form.slotTimeErr')
                  : errors.slots[i] === 'duplicate'
                    ? t('leads.events.form.slotDuplicate')
                    : undefined
              "
            />
            <BaseInput
              v-model="row.capacity"
              inputmode="numeric"
              :label="t('leads.events.form.slotCapacity')"
              :error="
                errors.slots[i] === 'capacity' ? t('leads.events.form.slotCapacityErr') : undefined
              "
            />
            <button
              type="button"
              class="mb-0.5 inline-flex h-10 w-9 items-center justify-center rounded-lg text-fg-muted hover:bg-surface-muted hover:text-danger"
              :aria-label="t('leads.events.form.removeSlot')"
              :title="t('leads.events.form.removeSlot')"
              data-testid="slot-remove"
              @click="ef.removeSlot(i)"
            >
              <X class="h-4 w-4" aria-hidden="true" />
            </button>
          </li>
        </ul>
        <BaseButton
          class="mt-2"
          size="sm"
          variant="secondary"
          data-testid="slot-add"
          @click="ef.addSlot()"
        >
          <Plus class="h-4 w-4" aria-hidden="true" />{{ t('leads.events.form.addSlot') }}
        </BaseButton>
      </fieldset>

      <fieldset class="rounded-lg border border-border p-3">
        <legend class="px-1 text-sm font-medium text-fg">
          {{ t('leads.events.form.grades') }}
        </legend>
        <p class="mb-2 text-[13px] text-fg-muted">{{ t('leads.events.form.gradesHint') }}</p>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="g in 12"
            :key="g - 1"
            type="button"
            class="h-9 min-w-9 rounded-lg border px-2 text-[13px] font-medium transition-colors"
            :class="
              form.targetGrades.includes(g - 1)
                ? 'border-primary-600 bg-primary-100 text-primary-700'
                : 'border-border text-fg hover:bg-surface-muted'
            "
            :aria-pressed="form.targetGrades.includes(g - 1)"
            :aria-label="t('leads.grade', { n: g - 1 })"
            data-testid="grade-chip"
            @click="ef.toggleGrade(g - 1)"
          >
            {{ gradeLabel(g - 1) }}
          </button>
        </div>
      </fieldset>

      <div>
        <label class="mb-1 block text-sm font-medium text-fg" for="event-note">{{
          t('leads.events.form.note')
        }}</label>
        <textarea
          id="event-note"
          v-model="form.note"
          rows="2"
          maxlength="1000"
          class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-fg focus:border-primary-500"
        />
      </div>
      <p
        v-if="serverError"
        class="whitespace-pre-line text-sm text-danger"
        role="alert"
        data-testid="event-error"
      >
        {{ serverError }}
      </p>
    </form>
    <template #footer>
      <BaseButton variant="secondary" :disabled="saving" @click="emit('close')">{{
        t('common.cancel')
      }}</BaseButton>
      <BaseButton type="submit" form="event-form" :loading="saving" data-testid="event-save">{{
        t('common.save')
      }}</BaseButton>
    </template>
  </BaseModal>
</template>
