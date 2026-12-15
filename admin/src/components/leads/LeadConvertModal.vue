<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { Check, CircleAlert, Info, TriangleAlert } from 'lucide-vue-next'
import { financeApi } from '@/api/finance.api'
import type { FeePlan } from '@/api/finance.api'
import type { LeadListItem, LeadRelation } from '@/api/leads.api'
import { LEAD_RELATIONS } from '@/api/leads.api'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import type { SelectOption } from '@/components/ui/BaseSelect.vue'
import { useLeadConvert } from '@/composables/useLeadConvert'
import type { ConvertOutcome } from '@/composables/useLeadConvert'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import { detailedErrorMessage } from '@/utils/errors'
import { formatDate } from '@/utils/format'
import { formatSom, normalizeDigits, validateSom } from '@/utils/money'
import { todayTashkent } from '@/utils/scoring'

/**
 * "Qabul qilish" ustasi (docs/LIDLAR_MAKET.html, 5-ekran): 1. O'quvchi, 2. Ota-ona, 3. Shartnoma (ixtiyoriy),
 * yakun. Har qadam serverda darhol saqlanadi; qayta ochilganda bajarilgan qadamlar o'tkazib yuboriladi.
 */
const props = defineProps<{
  open: boolean
  lead: Pick<LeadListItem, 'id' | 'childFullName' | 'relation' | 'contactName'> | null
}>()
const emit = defineEmits<{
  close: []
  /** Har qanday qadam saqlandi: lid/doska yangilanishi kerak */
  changed: []
  /** Lid "Qabul qilindi" ga o'tdi */
  finished: []
}>()

const { t } = useI18n()
const toast = useToast()
const auth = useAuthStore()

const leadId = computed(() => (props.open ? (props.lead?.id ?? null) : null))
const c = useLeadConvert(leadId, () => auth.hasPermission('finance.manage'))

// ---------- 1-qadam: o'quvchi ----------
const fullName = ref('')
const birthDate = ref('')
const classId = ref('')
const showErrors = ref(false)

// ---------- 2-qadam: ota-ona ----------
const relation = ref<LeadRelation>('mother')
const isPayer = ref(true)
const parentName = ref('')

// ---------- 3-qadam: shartnoma ----------
const plans = ref<FeePlan[]>([])
const plansFailed = ref(false)
const feePlanId = ref('')
const amount = ref('')
const startDate = ref('')

watch(
  () => [props.open, props.lead?.id] as const,
  ([o]) => {
    if (!o || !props.lead) {
      c.reset()
      return
    }
    showErrors.value = false
    relation.value = props.lead.relation
    parentName.value = props.lead.contactName ?? ''
    isPayer.value = true
    feePlanId.value = ''
    amount.value = ''
    startDate.value = todayTashkent()
    void c.load()
  },
  { immediate: true },
)

// Oldindan ko'rish kelganda forma maydonlarini to'ldiramiz
watch(
  () => c.preview.value,
  (p) => {
    if (!p) return
    fullName.value = p.lead.childFullName
    birthDate.value = p.lead.birthDate ?? ''
    const free = p.classes.find((x) => !x.full) ?? p.classes[0]
    classId.value = p.classes.length === 1 ? p.classes[0]!.id : (free?.id ?? '')
  },
)
watch(classId, () => (c.classFull.value = null))

const selectedClass = computed(() => c.preview.value?.classes.find((x) => x.id === classId.value))
const classOptions = computed<SelectOption[]>(() =>
  (c.preview.value?.classes ?? []).map((x) => ({
    value: x.id,
    label:
      x.capacity != null
        ? t('leads.convert.classOption', { name: x.name, count: x.count, capacity: x.capacity })
        : t('leads.convert.classOptionNoCap', { name: x.name, count: x.count }),
  })),
)
/** Tanlangan sinf to'la (oldindan ko'rish yoki server 409 bo'yicha): "Baribir qo'shish" kerak */
const full = computed(() => {
  if (c.classFull.value) return c.classFull.value
  const s = selectedClass.value
  return s?.full && s.capacity != null ? { capacity: s.capacity, count: s.count } : null
})
const fullClassName = computed(() => selectedClass.value?.name ?? '')

const stepOrder = computed<{ key: 'student' | 'parent' | 'contract'; label: string }[]>(() => {
  const list: { key: 'student' | 'parent' | 'contract'; label: string }[] = [
    { key: 'student', label: t('leads.convert.steps.student') },
    { key: 'parent', label: t('leads.convert.steps.parent') },
  ]
  if (c.showContract.value) list.push({ key: 'contract', label: t('leads.convert.steps.contract') })
  return list
})
function stepState(key: 'student' | 'parent' | 'contract'): 'done' | 'current' | 'todo' {
  const s = c.state.value
  const done = key === 'student' ? !!s?.student : key === 'parent' ? !!s?.parent : !!s?.contract
  if (done) return 'done'
  return c.step.value === key ? 'current' : 'todo'
}

// Shartnoma qadamiga o'tganda tariflarni yuklaymiz (talabalar sinfining o'quv yili bo'yicha)
watch(
  () => c.step.value,
  async (s) => {
    if (s !== 'contract') return
    plansFailed.value = false
    const st = c.state.value?.student
    const yearId = c.preview.value?.classes.find((x) => x.id === st?.classId)?.academicYearId
    try {
      plans.value = (await financeApi.feePlans({ academicYearId: yearId, isActive: true })).items
    } catch {
      plans.value = []
      plansFailed.value = true
    }
  },
  { immediate: true },
)
const planOptions = computed<SelectOption[]>(() => [
  { value: '', label: t('leads.convert.noPlan') },
  ...plans.value.map((p) => ({ value: p.id, label: `${p.name} - ${formatSom(p.monthlyAmount)}` })),
])
watch(feePlanId, (id) => {
  const p = plans.value.find((x) => x.id === id)
  if (p) amount.value = String(p.monthlyAmount)
})
const amountNumber = computed(() => {
  const digits = amount.value.replace(/\D/g, '')
  return digits ? Number(normalizeDigits(digits)) : null
})
const amountError = computed(() => {
  if (!showErrors.value) return ''
  const e = validateSom(amountNumber.value, 1_000_000_000)
  return e ? t('leads.convert.amountInvalid') : ''
})

// ---------- Harakatlar ----------
function report(o: ConvertOutcome): boolean {
  if (o.ok) {
    emit('changed')
    return true
  }
  if (o.kind === 'classFull') return false
  if (o.kind === 'busy') toast.error(t('leads.convert.busy'))
  else if (o.kind === 'error') toast.error(detailedErrorMessage(o.error, t))
  return false
}

async function submitStudent() {
  showErrors.value = true
  if (!classId.value || fullName.value.trim().length < 2) return
  const o = await c.createStudent(
    { classId: classId.value, fullName: fullName.value, birthDate: birthDate.value || null },
    !!full.value,
  )
  if (report(o)) showErrors.value = false
}
async function linkExisting(id: string) {
  report(await c.linkStudent(id))
}
async function submitParent() {
  showErrors.value = true
  const exists = c.preview.value?.parent.exists
  if (!exists && parentName.value.trim().length < 2) return
  const o = await c.saveParent({
    relation: relation.value,
    isPayer: isPayer.value,
    fullName: parentName.value.trim() || undefined,
  })
  if (report(o)) showErrors.value = false
}
async function submitContract() {
  showErrors.value = true
  if (!startDate.value || (!feePlanId.value && validateSom(amountNumber.value, 1_000_000_000))) {
    return
  }
  const plan = plans.value.find((p) => p.id === feePlanId.value)
  const edited = amountNumber.value !== null && (!plan || amountNumber.value !== plan.monthlyAmount)
  const o = await c.saveContract({
    feePlanId: feePlanId.value || null,
    monthlyAmount: edited ? (amountNumber.value ?? undefined) : undefined,
    startDate: startDate.value,
  })
  if (!report(o)) return
  await finish()
}
async function finish() {
  const o = await c.finish()
  if (report(o)) {
    toast.success(t('leads.convert.finished'))
    emit('finished')
  }
}

const done = computed(() => c.state.value?.finished === true)
const missingText = computed(() =>
  (c.preview.value?.missingDocuments ?? []).map((d) => d.title).join(', '),
)
const dupes = computed(() => c.preview.value?.duplicates ?? [])
const relationOptions = computed<SelectOption[]>(() =>
  LEAD_RELATIONS.map((r) => ({ value: r, label: t(`leads.relation.${r}`) })),
)
</script>

<template>
  <BaseModal
    :open="open"
    :title="t('leads.convert.title', { name: lead?.childFullName ?? '' })"
    size="lg"
    persistent
    @close="emit('close')"
  >
    <div v-if="c.loading.value" class="py-10 text-center text-sm text-fg-muted" role="status">
      {{ t('common.loading') }}
    </div>
    <div v-else-if="c.loadError.value" class="py-8 text-center" role="alert">
      <p class="text-sm text-fg">{{ t('leads.convert.loadError') }}</p>
      <BaseButton class="mt-3" variant="secondary" @click="c.load()">
        {{ t('common.retry') }}
      </BaseButton>
    </div>

    <div v-else-if="c.preview.value" class="space-y-4" data-testid="convert-wizard">
      <!-- Qadamlar -->
      <ol class="flex gap-1.5 text-[13px] font-medium" :aria-label="t('leads.convert.stepsLabel')">
        <li
          v-for="(s, i) in stepOrder"
          :key="s.key"
          class="flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg border px-2 py-2"
          :class="{
            'border-success/40 bg-success-soft text-success': stepState(s.key) === 'done',
            'border-primary-600 bg-primary-600 text-white': stepState(s.key) === 'current',
            'border-border bg-surface text-fg-muted': stepState(s.key) === 'todo',
          }"
          :aria-current="stepState(s.key) === 'current' ? 'step' : undefined"
          :data-testid="`wz-${s.key}`"
          :data-state="stepState(s.key)"
        >
          <Check v-if="stepState(s.key) === 'done'" class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span class="truncate">{{ i + 1 }}. {{ s.label }}</span>
        </li>
      </ol>

      <!-- Yakun -->
      <div v-if="done" class="space-y-3" data-testid="step-done">
        <div
          class="flex gap-2.5 rounded-lg border border-success/40 bg-success-soft px-3 py-2.5 text-sm text-fg"
        >
          <Check class="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
          <p>{{ t('leads.convert.doneText') }}</p>
        </div>
        <ul class="space-y-1.5 text-sm">
          <li v-if="c.state.value?.student">
            <RouterLink
              :to="{ name: 'student-profile', params: { id: c.state.value.student.id } }"
              class="font-medium text-primary-700 hover:underline"
              data-testid="link-student"
            >
              {{ t('leads.convert.openStudent', { name: c.state.value.student.fullName }) }}
            </RouterLink>
            <span v-if="c.state.value.student.className" class="text-fg-muted">
              · {{ c.state.value.student.className }}
            </span>
          </li>
          <li v-if="c.state.value?.contract?.id">
            <RouterLink
              :to="{ name: 'finance-contract', params: { id: c.state.value.contract.id } }"
              class="font-medium text-primary-700 hover:underline"
              data-testid="link-contract"
            >
              {{ t('leads.convert.openContract') }}
            </RouterLink>
          </li>
        </ul>
      </div>

      <!-- 1. O'quvchi -->
      <form
        v-else-if="c.step.value === 'student'"
        id="convert-student"
        class="space-y-4"
        novalidate
        data-testid="step-student"
        @submit.prevent="submitStudent"
      >
        <div
          v-if="full"
          class="flex gap-2.5 rounded-lg border border-warning/40 bg-warning-soft px-3 py-2.5 text-sm text-fg"
          role="alert"
          data-testid="class-full"
        >
          <TriangleAlert class="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
          <p>
            <b>{{
              t('leads.convert.classFull', {
                name: fullClassName,
                count: full.count,
                capacity: full.capacity,
              })
            }}</b>
            {{ t('leads.convert.classFullHint') }}
          </p>
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <BaseInput
            v-model="fullName"
            :label="t('leads.convert.fullName')"
            :error="showErrors && fullName.trim().length < 2 ? t('leads.form.required') : ''"
            required
          />
          <div>
            <label for="convert-birth" class="mb-1.5 block text-sm font-medium text-fg">
              {{ t('leads.convert.birthDate') }}
            </label>
            <input
              id="convert-birth"
              v-model="birthDate"
              type="date"
              class="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-fg focus:border-primary-500"
            />
          </div>
          <BaseSelect
            v-model="classId"
            class="sm:col-span-2"
            :label="t('leads.convert.class')"
            :placeholder="t('leads.convert.classPlaceholder')"
            :options="classOptions"
            :error="showErrors && !classId ? t('leads.form.required') : ''"
            required
          />
        </div>

        <p
          v-if="!c.preview.value.classes.length"
          class="rounded-lg bg-warning-soft px-3 py-2 text-[13px] text-fg"
          data-testid="no-classes"
        >
          {{ t('leads.convert.noClasses') }}
        </p>

        <div
          v-if="dupes.length"
          class="space-y-2 rounded-lg border border-warning/40 bg-warning-soft px-3 py-2.5"
          data-testid="duplicates"
        >
          <p class="flex items-center gap-2 text-sm font-medium text-fg">
            <CircleAlert class="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
            {{ t('leads.convert.duplicateFound') }}
          </p>
          <ul class="space-y-1.5">
            <li
              v-for="d in dupes"
              :key="d.id"
              class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg"
              data-testid="duplicate-item"
            >
              <span class="min-w-0 flex-1">
                {{ d.fullName
                }}<template v-if="d.birthDate">, {{ formatDate(d.birthDate) }}</template>
                <span v-if="d.className" class="text-fg-muted"> · {{ d.className }}</span>
              </span>
              <span v-if="d.linkedToOtherLead" class="text-[13px] text-fg-muted">
                {{ t('leads.convert.linkedOther') }}
              </span>
              <BaseButton
                v-else
                size="sm"
                variant="secondary"
                :disabled="c.busy.value"
                data-testid="link-existing"
                @click="linkExisting(d.id)"
              >
                {{ t('leads.convert.linkExisting') }}
              </BaseButton>
            </li>
          </ul>
        </div>
        <p
          v-else
          class="flex items-center gap-2 rounded-lg bg-success-soft px-3 py-2 text-[13px] text-fg"
        >
          <Check class="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
          {{ t('leads.convert.noDuplicate') }}
        </p>

        <p v-if="missingText" class="text-[13px] text-fg-muted" data-testid="missing-docs">
          {{ t('leads.convert.missingDocs', { list: missingText }) }}
        </p>
      </form>

      <!-- 2. Ota-ona -->
      <form
        v-else-if="c.step.value === 'parent'"
        id="convert-parent"
        class="space-y-4"
        novalidate
        data-testid="step-parent"
        @submit.prevent="submitParent"
      >
        <div
          class="flex gap-2.5 rounded-lg bg-primary-50 px-3 py-2.5 text-sm text-fg"
          data-testid="student-created"
        >
          <Info class="mt-0.5 h-4 w-4 shrink-0 text-primary-600" aria-hidden="true" />
          <p>
            {{
              t('leads.convert.studentSaved', {
                name: c.state.value?.student?.fullName ?? '',
                class: c.state.value?.student?.className ?? '—',
              })
            }}
          </p>
        </div>
        <p
          v-if="c.preview.value.parent.exists"
          class="rounded-lg bg-success-soft px-3 py-2 text-sm text-fg"
          data-testid="parent-found"
        >
          {{ t('leads.convert.parentFound', { name: c.preview.value.parent.fullName ?? '' }) }}
        </p>
        <div class="grid gap-4 sm:grid-cols-2">
          <BaseInput
            v-if="!c.preview.value.parent.exists"
            v-model="parentName"
            class="sm:col-span-2"
            :label="t('leads.form.parentName')"
            :error="showErrors && parentName.trim().length < 2 ? t('leads.form.required') : ''"
            required
          />
          <BaseSelect
            v-model="relation"
            :label="t('leads.form.relation')"
            :options="relationOptions"
          />
          <label class="flex cursor-pointer items-center gap-2.5 self-end pb-2 text-sm text-fg">
            <input
              v-model="isPayer"
              type="checkbox"
              class="h-4 w-4 accent-primary-600"
              data-testid="is-payer"
            />
            {{ t('leads.convert.isPayer') }}
          </label>
        </div>
      </form>

      <!-- 3. Shartnoma -->
      <form
        v-else-if="c.step.value === 'contract'"
        id="convert-contract"
        class="space-y-4"
        novalidate
        data-testid="step-contract"
        @submit.prevent="submitContract"
      >
        <div class="grid gap-4 sm:grid-cols-2">
          <BaseSelect
            v-model="feePlanId"
            :label="t('leads.convert.feePlan')"
            :options="planOptions"
          />
          <BaseInput
            v-model="amount"
            inputmode="numeric"
            :label="t('leads.convert.amount')"
            :error="amountError"
            :hint="plansFailed ? t('leads.convert.plansFailed') : undefined"
            data-testid="amount"
          />
          <div>
            <label for="convert-start" class="mb-1.5 block text-sm font-medium text-fg">
              {{ t('leads.convert.startDate') }}
            </label>
            <input
              id="convert-start"
              v-model="startDate"
              type="date"
              class="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-fg focus:border-primary-500"
            />
          </div>
        </div>
        <p class="text-[13px] text-fg-muted">{{ t('leads.convert.contractHint') }}</p>
      </form>

      <!-- Shartnoma qadami yo'q (ruxsat yoki moliya o'chiq): yakunlash -->
      <div v-else class="space-y-3" data-testid="step-finish">
        <div class="flex gap-2.5 rounded-lg bg-primary-50 px-3 py-2.5 text-sm text-fg">
          <Info class="mt-0.5 h-4 w-4 shrink-0 text-primary-600" aria-hidden="true" />
          <p>
            {{
              t('leads.convert.readyToFinish', {
                name: c.state.value?.student?.fullName ?? '',
                class: c.state.value?.student?.className ?? '—',
              })
            }}
          </p>
        </div>
        <p v-if="!c.showContract.value" class="text-[13px] text-fg-muted">
          {{ t('leads.convert.noContractStep') }}
        </p>
      </div>
    </div>

    <template #footer>
      <template v-if="done">
        <BaseButton data-testid="convert-close" @click="emit('close')">
          {{ t('common.close') }}
        </BaseButton>
      </template>
      <template v-else-if="c.preview.value && !c.loading.value">
        <BaseButton variant="secondary" :disabled="c.busy.value" @click="emit('close')">
          {{ t('leads.convert.later') }}
        </BaseButton>
        <BaseButton
          v-if="c.step.value === 'student'"
          type="submit"
          form="convert-student"
          :variant="full ? 'danger' : 'primary'"
          :loading="c.busy.value"
          data-testid="submit-student"
        >
          {{ full ? t('leads.convert.addAnyway') : t('leads.convert.createStudent') }}
        </BaseButton>
        <BaseButton
          v-else-if="c.step.value === 'parent'"
          type="submit"
          form="convert-parent"
          :loading="c.busy.value"
          data-testid="submit-parent"
        >
          {{ t('leads.convert.saveParent') }}
        </BaseButton>
        <template v-else-if="c.step.value === 'contract'">
          <BaseButton
            variant="secondary"
            :disabled="c.busy.value"
            data-testid="finish-no-contract"
            @click="finish"
          >
            {{ t('leads.convert.finishNoContract') }}
          </BaseButton>
          <BaseButton
            type="submit"
            form="convert-contract"
            :loading="c.busy.value"
            data-testid="submit-contract"
          >
            {{ t('leads.convert.createContract') }}
          </BaseButton>
        </template>
        <BaseButton
          v-else-if="c.step.value === 'finish'"
          :loading="c.busy.value"
          data-testid="finish"
          @click="finish"
        >
          {{ t('leads.convert.finish') }}
        </BaseButton>
      </template>
    </template>
  </BaseModal>
</template>
