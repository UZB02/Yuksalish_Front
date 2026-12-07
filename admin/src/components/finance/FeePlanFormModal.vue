<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { classesApi } from '@/api/classes.api'
import type { SchoolClass } from '@/api/types'
import { financeApi, type FeePlan } from '@/api/finance.api'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseCheckbox from '@/components/ui/BaseCheckbox.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseSelect, { type SelectOption } from '@/components/ui/BaseSelect.vue'
import { financeErrorMessage } from '@/utils/financeErrors'
import { validateSom } from '@/utils/money'
import MoneyInput from './MoneyInput.vue'

/**
 * Tarif yaratish/tahrirlash (finance.manage). Sinflar /classes dan: ruxsat bo'lmasa (403) sinf tanlovi
 * yashiriladi va faqat darajalar (1–11) qoladi. Tarif nusxa: shartnomadagi summa tarifdan KEYIN
 * o'zgarmaydi, shuning uchun tahrirlash eski shartnomalarga ta'sir qilmaydi.
 */
const props = defineProps<{
  open: boolean
  plan: FeePlan | null
  years: SelectOption[]
  defaultYearId: string
}>()
const emit = defineEmits<{ close: []; done: [plan: FeePlan] }>()

const { t } = useI18n()
const GRADES = Array.from({ length: 12 }, (_, i) => i + 1)

const name = ref('')
const yearId = ref('')
const amount = ref<number | null>(null)
const dueDay = ref('')
const classIds = ref<string[]>([])
const grades = ref<number[]>([])
const isActive = ref(true)
const submitting = ref(false)
const serverError = ref('')
const classes = ref<SchoolClass[]>([])
const classesFailed = ref(false)
let classSeq = 0

const editing = computed(() => !!props.plan)

async function loadClasses() {
  const my = ++classSeq
  classesFailed.value = false
  classes.value = []
  if (!yearId.value) return
  try {
    const res = await classesApi.list({ academicYearId: yearId.value, limit: 100 })
    if (my === classSeq) classes.value = res.items
  } catch {
    if (my === classSeq) classesFailed.value = true // 403: sinf tanlovi yashiriladi
  }
}

watch(
  () => props.open,
  (o) => {
    if (!o) return
    const p = props.plan
    name.value = p?.name ?? ''
    yearId.value = p?.academicYearId ?? props.defaultYearId
    amount.value = p?.monthlyAmount ?? null
    dueDay.value = p?.dueDay != null ? String(p.dueDay) : ''
    classIds.value = [...(p?.classIds ?? [])]
    grades.value = [...(p?.gradeLevels ?? [])]
    isActive.value = p?.isActive ?? true
    serverError.value = ''
    submitting.value = false
    void loadClasses()
  },
  { immediate: true },
)

watch(yearId, () => void loadClasses())

const nameOk = computed(() => name.value.trim().length >= 1 && name.value.trim().length <= 100)
const dueDayNum = computed(() => (dueDay.value.trim() === '' ? null : Number(dueDay.value)))
const dueDayOk = computed(
  () =>
    dueDayNum.value === null ||
    (Number.isInteger(dueDayNum.value) && dueDayNum.value >= 1 && dueDayNum.value <= 28),
)
const valid = computed(
  () =>
    nameOk.value &&
    dueDayOk.value &&
    !!yearId.value &&
    amount.value !== null &&
    validateSom(amount.value) === null,
)

function toggle<T>(list: T[], v: T): T[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v]
}

async function onSubmit() {
  if (!valid.value || submitting.value || amount.value === null) return
  submitting.value = true
  serverError.value = ''
  try {
    const body = {
      name: name.value.trim(),
      classIds: classIds.value,
      gradeLevels: [...grades.value].sort((a, b) => a - b),
      monthlyAmount: amount.value,
      dueDay: dueDayNum.value,
    }
    const saved = props.plan
      ? await financeApi.updateFeePlan(props.plan.id, { ...body, isActive: isActive.value })
      : await financeApi.createFeePlan({ ...body, academicYearId: yearId.value })
    emit('done', saved)
    emit('close')
  } catch (e) {
    serverError.value = financeErrorMessage(e, t)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <BaseModal
    :open="open"
    :title="editing ? t('finance.plans.editTitle') : t('finance.plans.createTitle')"
    :description="t('finance.plans.formNote')"
    persistent
    @close="emit('close')"
  >
    <form class="space-y-4" @submit.prevent="onSubmit">
      <BaseInput
        v-model="name"
        :label="t('finance.plans.name')"
        maxlength="100"
        required
        :disabled="submitting"
        data-testid="plan-name"
      />
      <BaseSelect
        v-model="yearId"
        :label="t('finance.plans.year')"
        :options="years"
        :disabled="submitting || editing"
      />
      <MoneyInput
        v-model="amount"
        :label="t('finance.plans.monthly')"
        :suffix="t('finance.money.unit')"
        :disabled="submitting"
      />
      <BaseInput
        v-model="dueDay"
        type="number"
        min="1"
        max="28"
        inputmode="numeric"
        :label="t('finance.plans.dueDay')"
        :hint="t('finance.plans.dueDayHint')"
        :error="dueDayOk ? undefined : t('finance.plans.dueDayRule')"
        :disabled="submitting"
        data-testid="plan-dueday"
      />
      <fieldset>
        <legend class="mb-1.5 text-sm font-medium text-fg">{{ t('finance.plans.grades') }}</legend>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="g in GRADES"
            :key="g"
            type="button"
            :aria-pressed="grades.includes(g)"
            :disabled="submitting"
            class="h-9 min-w-9 rounded-lg border px-2 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
            :class="
              grades.includes(g)
                ? 'border-primary-600 bg-primary-100 text-primary-700'
                : 'border-border bg-surface text-fg-muted hover:text-fg'
            "
            :data-testid="`plan-grade-${g}`"
            @click="grades = toggle(grades, g)"
          >
            {{ g }}
          </button>
        </div>
      </fieldset>
      <fieldset v-if="!classesFailed && classes.length > 0" data-testid="plan-classes">
        <legend class="mb-1.5 text-sm font-medium text-fg">{{ t('finance.plans.classes') }}</legend>
        <div class="grid max-h-40 grid-cols-2 gap-x-3 gap-y-1.5 overflow-auto sm:grid-cols-3">
          <BaseCheckbox
            v-for="c in classes"
            :key="c.id"
            :model-value="classIds.includes(c.id)"
            :label="c.name"
            :disabled="submitting"
            @update:model-value="classIds = toggle(classIds, c.id)"
          />
        </div>
      </fieldset>
      <BaseCheckbox
        v-if="editing"
        v-model="isActive"
        :label="t('finance.plans.activeLabel')"
        :disabled="submitting"
      />
      <p
        v-if="serverError"
        class="whitespace-pre-line rounded-lg bg-danger-soft p-3 text-sm text-danger"
        role="alert"
        data-testid="plan-error"
      >
        {{ serverError }}
      </p>
      <button type="submit" class="hidden" tabindex="-1" aria-hidden="true" />
    </form>
    <template #footer>
      <BaseButton variant="secondary" :disabled="submitting" @click="emit('close')">
        {{ t('common.cancel') }}
      </BaseButton>
      <BaseButton
        :loading="submitting"
        :disabled="!valid || submitting"
        data-testid="plan-submit"
        @click="onSubmit"
      >
        {{ t('common.save') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
