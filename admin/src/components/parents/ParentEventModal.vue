<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { toApiError } from '@/api/errors'
import { parentEventsApi } from '@/api/parentEvents.api'
import type {
  AnnouncementAudiencePayload,
  ParentEvent,
  ParentEventKind,
  ParentEventPayload,
} from '@/api/types'
import AudiencePicker from '@/components/parents/AudiencePicker.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseCheckbox from '@/components/ui/BaseCheckbox.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { useToast } from '@/composables/useToast'
import { detailedErrorMessage } from '@/utils/errors'
import {
  EVENT_DESCRIPTION_MAX,
  EVENT_PLACE_MAX,
  EVENT_TITLE_MAX,
  tashkentParts,
  toIso,
} from '@/utils/parentEvents'

const props = defineProps<{ open: boolean; event?: ParentEvent | null }>()
const emit = defineEmits<{ close: []; saved: [event: ParentEvent] }>()

const { t } = useI18n()
const toast = useToast()

const kind = ref<ParentEventKind>('meeting')
const title = ref('')
const description = ref('')
const date = ref('')
const start = ref('')
const end = ref('')
const place = ref('')
const rsvp = ref(true)
/** `datetime-local` qiymati: yyyy-mm-ddTHH:MM (Toshkent) */
const rsvpUntil = ref('')
const audience = ref<AnnouncementAudiencePayload | null>(null)
const noOwnClasses = ref(false)
const errors = ref<Record<string, string>>({})
const submitError = ref('')
const submitting = ref(false)

const local = (iso: string) => {
  const p = tashkentParts(iso)
  return `${p.date}T${p.time}`
}

function reset() {
  const e = props.event
  const from = e ? tashkentParts(e.startsAt) : null
  kind.value = e?.kind ?? 'meeting'
  title.value = e?.title ?? ''
  description.value = e?.description ?? ''
  date.value = from?.date ?? ''
  start.value = from?.time ?? ''
  end.value = e ? tashkentParts(e.endsAt).time : ''
  place.value = e?.place ?? ''
  rsvp.value = e?.rsvp ?? true
  rsvpUntil.value = e?.rsvpUntil ? local(e.rsvpUntil) : ''
  audience.value = null
  noOwnClasses.value = false
  errors.value = {}
  submitError.value = ''
}
watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) reset()
  },
  { immediate: true },
)

/** Ko'p kunlik tadbir (API orqali): sana o'zgarmasa tugash kuni saqlanadi */
const endDate = computed(() => {
  const e = props.event
  if (e && tashkentParts(e.startsAt).date === date.value) return tashkentParts(e.endsAt).date
  return date.value
})

function onAudience(value: AnnouncementAudiencePayload | null) {
  audience.value = value
  if (value) errors.value = { ...errors.value, audience: '' }
}

function validate(): ParentEventPayload | null {
  const e: Record<string, string> = {}
  const f = 'parents.events.form'
  if (!title.value.trim()) e.title = t(`${f}.titleRequired`)
  if (!date.value) e.date = t(`${f}.dateRequired`)
  if (!start.value) e.start = t(`${f}.timeRequired`)
  if (!end.value) e.end = t(`${f}.timeRequired`)
  const startsAt = date.value && start.value ? toIso(date.value, start.value) : ''
  const endsAt = date.value && end.value ? toIso(endDate.value, end.value) : ''
  if (startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt)) {
    e.end = t(`${f}.endBeforeStart`)
  }
  const moved = !props.event || Date.parse(startsAt) !== Date.parse(props.event.startsAt)
  if (startsAt && moved && Date.parse(startsAt) <= Date.now()) e.date = t(`${f}.startPast`)
  const until = rsvp.value && rsvpUntil.value ? `${rsvpUntil.value}:00+05:00` : null
  if (startsAt && until && Date.parse(until) > Date.parse(startsAt)) {
    e.rsvpUntil = t(`${f}.rsvpAfterStart`)
  }
  if (!audience.value) e.audience = t(`${f}.audienceRequired`)
  errors.value = e
  if (Object.keys(e).length || !audience.value) return null
  return {
    kind: kind.value,
    title: title.value.trim(),
    description: description.value.trim(),
    startsAt,
    endsAt,
    place: place.value.trim(),
    audience: audience.value,
    rsvp: rsvp.value,
    rsvpUntil: until,
  }
}

/** PATCH qisman: faqat o'zgargan maydonlar (o'zgarmagan auditoriya qayta tekshirilmaydi) */
function changes(e: ParentEvent, p: ParentEventPayload): Partial<ParentEventPayload> {
  const out: Partial<ParentEventPayload> = {}
  const sameTime = (a: string | null, b: string | null) =>
    a && b ? Date.parse(a) === Date.parse(b) : a === b
  if (p.kind !== e.kind) out.kind = p.kind
  if (p.title !== e.title) out.title = p.title
  if (p.description !== e.description) out.description = p.description
  if (!sameTime(p.startsAt, e.startsAt)) out.startsAt = p.startsAt
  if (!sameTime(p.endsAt, e.endsAt)) out.endsAt = p.endsAt
  if (p.place !== e.place) out.place = p.place
  if (p.rsvp !== e.rsvp) out.rsvp = p.rsvp
  if (!sameTime(p.rsvpUntil, e.rsvpUntil)) out.rsvpUntil = p.rsvpUntil
  const ids = (a: AnnouncementAudiencePayload) =>
    JSON.stringify([
      a.type,
      [...('classIds' in a ? a.classIds : 'studentIds' in a ? a.studentIds : [])].sort(),
    ])
  const before: AnnouncementAudiencePayload =
    e.audience.type === 'classes'
      ? { type: 'classes', classIds: e.audience.classes.map((c) => c.id) }
      : e.audience.type === 'students'
        ? { type: 'students', studentIds: e.audience.students.map((s) => s.id) }
        : { type: 'school' }
  if (ids(p.audience) !== ids(before)) out.audience = p.audience
  return out
}

async function submit() {
  if (submitting.value) return
  submitError.value = ''
  const payload = validate()
  if (!payload) return
  submitting.value = true
  try {
    const e = props.event
    let saved: ParentEvent
    if (e) {
      const patch = changes(e, payload)
      if (!Object.keys(patch).length) {
        emit('close')
        return
      }
      saved = await parentEventsApi.update(e.id, patch)
    } else saved = await parentEventsApi.create(payload)
    toast.success(t(e ? 'parents.events.form.saved' : 'parents.events.form.created'))
    emit('saved', saved)
  } catch (err) {
    const e = toApiError(err)
    // 429 (kunlik limit): serverning aniq xabari; 400/409: sababi
    submitError.value =
      e.code === 'RATE_LIMITED' && e.message && !/^Request failed/.test(e.message)
        ? e.message
        : detailedErrorMessage(e, t)
  } finally {
    submitting.value = false
  }
}

const inputClass =
  'block w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-fg focus:border-primary-500'
</script>

<template>
  <BaseModal
    :open="open"
    :title="t(event ? 'parents.events.form.editTitle' : 'parents.events.form.createTitle')"
    size="lg"
    persistent
    @close="emit('close')"
  >
    <form class="space-y-4" novalidate data-testid="event-form" @submit.prevent="submit">
      <div>
        <div id="event-kind-label" class="mb-1.5 text-sm font-medium text-fg">
          {{ t('parents.events.form.kind') }}
        </div>
        <div
          class="flex overflow-hidden rounded-lg border border-border"
          role="radiogroup"
          aria-labelledby="event-kind-label"
        >
          <button
            v-for="k in ['meeting', 'event'] as const"
            :key="k"
            type="button"
            role="radio"
            :aria-checked="kind === k"
            class="flex-1 px-3 py-2 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
            :class="
              kind === k
                ? 'bg-primary-100 text-primary-700'
                : 'text-fg-muted hover:bg-surface-muted'
            "
            :data-testid="`event-kind-${k}`"
            @click="kind = k"
          >
            {{ t(`parents.events.kind.${k}`) }}
          </button>
        </div>
      </div>

      <BaseInput
        v-model="title"
        :label="t('parents.events.form.subject')"
        :maxlength="EVENT_TITLE_MAX"
        :error="errors.title"
        data-testid="event-title"
      />
      <div>
        <label for="event-description" class="mb-1.5 block text-sm font-medium text-fg">
          {{ t('parents.events.form.description') }}
        </label>
        <textarea
          id="event-description"
          v-model="description"
          rows="4"
          :maxlength="EVENT_DESCRIPTION_MAX"
          :class="[inputClass, 'resize-y']"
          data-testid="event-description"
        />
      </div>

      <div class="grid gap-3 sm:grid-cols-3">
        <BaseInput
          v-model="date"
          type="date"
          :label="t('parents.events.form.date')"
          :error="errors.date"
          data-testid="event-date"
        />
        <BaseInput
          v-model="start"
          type="time"
          :label="t('parents.events.form.start')"
          :error="errors.start"
          data-testid="event-start"
        />
        <BaseInput
          v-model="end"
          type="time"
          :label="t('parents.events.form.end')"
          :error="errors.end"
          data-testid="event-end"
        />
      </div>
      <p class="text-xs text-fg-muted">{{ t('parents.events.form.timeHint') }}</p>

      <BaseInput
        v-model="place"
        :label="t('parents.events.form.place')"
        :maxlength="EVENT_PLACE_MAX"
        data-testid="event-place"
      />

      <AudiencePicker
        :initial="event?.audience"
        :error="errors.audience"
        :no-classes-text="t('parents.events.form.noOwnClasses')"
        @update:model-value="onAudience"
        @update:no-own-classes="noOwnClasses = $event"
      />

      <BaseCheckbox
        v-model="rsvp"
        :label="t('parents.events.form.rsvp')"
        data-testid="event-rsvp"
      />
      <BaseInput
        v-if="rsvp"
        v-model="rsvpUntil"
        type="datetime-local"
        :label="t('parents.events.form.rsvpUntil')"
        :hint="t('parents.events.form.rsvpHint')"
        :error="errors.rsvpUntil"
        data-testid="event-rsvp-until"
      />

      <p
        v-if="submitError"
        class="whitespace-pre-line rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger"
        role="alert"
        data-testid="event-error"
      >
        <strong class="block">{{ t('parents.events.form.errorTitle') }}</strong>
        {{ submitError }}
      </p>
    </form>
    <template #footer>
      <BaseButton variant="secondary" data-testid="event-close" @click="emit('close')">
        {{ t('parents.events.form.close') }}
      </BaseButton>
      <BaseButton
        :disabled="noOwnClasses"
        :loading="submitting"
        data-testid="event-submit"
        @click="submit"
      >
        {{ t(event ? 'parents.events.form.save' : 'parents.events.form.create') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
