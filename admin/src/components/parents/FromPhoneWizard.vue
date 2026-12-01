<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { CheckCircle2 } from 'lucide-vue-next'
import { isApiError } from '@/api/errors'
import { parentsApi } from '@/api/parents.api'
import type { FromPhoneCounts, FromPhonePreview, FromPhoneResult, SchoolClass } from '@/api/types'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import { useConfirm } from '@/composables/useConfirm'
import { useToast } from '@/composables/useToast'
import { detailedErrorMessage } from '@/utils/errors'
import { formatPhone } from '@/utils/parents'

const props = defineProps<{ open: boolean; classes: SchoolClass[] }>()
const emit = defineEmits<{ close: []; done: [] }>()

const { t } = useI18n()
const toast = useToast()
const { confirm } = useConfirm()

const classId = ref('')
const preview = ref<FromPhonePreview | null>(null)
const result = ref<FromPhoneResult | null>(null)
const checking = ref(false)
const confirming = ref(false)
const stale = ref(false)

watch(
  () => props.open,
  (o) => {
    if (!o) return
    classId.value = ''
    preview.value = null
    result.value = null
    stale.value = false
  },
)
// Qamrov o'zgarsa eski tekshiruv natijasi yaroqsiz
watch(classId, () => {
  preview.value = null
  stale.value = false
})

const classOptions = computed(() => [
  { value: '', label: t('parents.wizard.allClasses') },
  ...props.classes.map((c) => ({ value: c.id, label: c.name })),
])

const COUNT_KEYS: (keyof FromPhoneCounts)[] = [
  'students',
  'withPhone',
  'toCreate',
  'newParents',
  'alreadyLinked',
  'suspicious',
  'invalid',
  'foreign',
  'multiple',
  'notMobile',
]
const counts = computed(() =>
  preview.value ? COUNT_KEYS.map((k) => ({ key: k, n: preview.value!.counts[k] })) : [],
)
const toCreate = computed(() => preview.value?.counts.toCreate ?? 0)

async function check() {
  checking.value = true
  stale.value = false
  try {
    preview.value = await parentsApi.fromPhonePreview(classId.value || undefined)
  } catch (e) {
    toast.error(detailedErrorMessage(e, t))
  } finally {
    checking.value = false
  }
}

async function create() {
  if (!preview.value || toCreate.value === 0) return
  const ok = await confirm({
    title: t('parents.wizard.confirmTitle'),
    message: t('parents.wizard.confirmText', { n: toCreate.value }),
    confirmText: t('parents.wizard.confirmAction'),
    variant: 'danger',
  })
  if (!ok) return
  confirming.value = true
  try {
    result.value = await parentsApi.fromPhoneConfirm(toCreate.value, classId.value || undefined)
    emit('done')
  } catch (e) {
    // 409: tekshiruvdan keyin ma'lumot o'zgargan, qayta tekshirish kerak
    if (isApiError(e) && e.code === 'CONFLICT') {
      stale.value = true
      preview.value = null
    } else {
      toast.error(detailedErrorMessage(e, t))
    }
  } finally {
    confirming.value = false
  }
}
</script>

<template>
  <BaseModal
    :open="open"
    :title="t('parents.wizard.title')"
    size="lg"
    persistent
    @close="emit('close')"
  >
    <!-- 3-qadam: natija -->
    <div v-if="result" class="space-y-3 text-center" data-testid="wizard-result">
      <CheckCircle2 class="mx-auto h-10 w-10 text-success" aria-hidden="true" />
      <h3 class="text-base font-semibold text-fg">{{ t('parents.wizard.resultTitle') }}</h3>
      <ul class="space-y-1 text-sm text-fg-muted">
        <li data-testid="wizard-created">
          {{ t('parents.wizard.resultCreated', { n: result.created }) }}
        </li>
        <li>{{ t('parents.wizard.resultParents', { n: result.newParents }) }}</li>
        <li v-if="result.skipped > 0">
          {{ t('parents.wizard.resultSkipped', { n: result.skipped }) }}
        </li>
      </ul>
    </div>

    <div v-else class="space-y-4">
      <p class="text-sm text-fg-muted">{{ t('parents.wizard.intro') }}</p>
      <div class="flex flex-wrap items-end gap-3">
        <BaseSelect
          v-model="classId"
          class="min-w-[12rem] flex-1"
          :label="t('parents.wizard.scope')"
          :options="classOptions"
          data-testid="wizard-class"
        />
        <BaseButton
          variant="secondary"
          :loading="checking"
          data-testid="wizard-check"
          @click="check"
        >
          {{ preview ? t('parents.wizard.again') : t('parents.wizard.check') }}
        </BaseButton>
      </div>

      <p
        v-if="stale"
        class="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning"
        role="alert"
        data-testid="wizard-stale"
      >
        {{ t('parents.wizard.changed') }}
      </p>

      <!-- 1-qadam: tekshiruv natijasi (hech narsa yaratilmagan) -->
      <template v-if="preview">
        <section :aria-label="t('parents.wizard.summary')" data-testid="wizard-preview">
          <h3 class="mb-2 text-sm font-semibold text-fg">{{ t('parents.wizard.summary') }}</h3>
          <dl class="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <div
              v-for="c in counts"
              :key="c.key"
              class="rounded-lg border border-border px-3 py-2"
              :class="c.key === 'toCreate' ? 'border-primary-600/40 bg-primary-50' : ''"
            >
              <dt class="text-xs text-fg-muted">{{ t(`parents.wizard.counts.${c.key}`) }}</dt>
              <dd class="text-lg font-semibold text-fg" :data-testid="`wizard-count-${c.key}`">
                {{ c.n }}
              </dd>
            </div>
          </dl>
        </section>

        <section v-if="preview.samples.length" data-testid="wizard-samples">
          <h3 class="mb-1 text-sm font-semibold text-fg">{{ t('parents.wizard.samplesTitle') }}</h3>
          <ul class="divide-y divide-border rounded-lg border border-border text-sm">
            <li
              v-for="s in preview.samples"
              :key="s.studentId"
              class="flex flex-wrap justify-between gap-x-3 px-3 py-1.5"
            >
              <span class="min-w-0 break-words text-fg">{{ s.fullName }} · {{ s.className }}</span>
              <span class="text-fg-muted">{{ formatPhone(s.phone) }}</span>
            </li>
          </ul>
        </section>

        <section v-if="preview.skipped.length" data-testid="wizard-skipped">
          <h3 class="mb-1 text-sm font-semibold text-fg">{{ t('parents.wizard.skippedTitle') }}</h3>
          <ul class="divide-y divide-border rounded-lg border border-border text-sm">
            <li
              v-for="(s, i) in preview.skipped"
              :key="`${s.fullName}-${i}`"
              class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-1.5"
            >
              <span class="min-w-0 break-words text-fg">{{ s.fullName }} · {{ s.className }}</span>
              <span class="flex items-center gap-2">
                <span class="text-xs text-fg-muted">{{ s.value }}</span>
                <BaseBadge tone="warning">{{ t(`parents.wizard.reasons.${s.reason}`) }}</BaseBadge>
              </span>
            </li>
          </ul>
          <p class="mt-1 text-xs text-fg-muted">{{ t('parents.wizard.listNote') }}</p>
        </section>

        <p class="text-xs text-fg-muted">{{ t('parents.wizard.relationNote') }}</p>
        <p v-if="toCreate === 0" class="text-sm text-fg-muted" data-testid="wizard-nothing">
          {{ t('parents.wizard.nothing') }}
        </p>
      </template>
    </div>

    <template #footer>
      <BaseButton variant="secondary" data-testid="wizard-close" @click="emit('close')">
        {{ result ? t('parents.wizard.close') : t('common.cancel') }}
      </BaseButton>
      <BaseButton
        v-if="!result && preview && toCreate > 0"
        :loading="confirming"
        data-testid="wizard-confirm"
        @click="create"
      >
        {{ t('parents.wizard.confirmButton', { n: toCreate }) }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
