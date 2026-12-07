<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Download } from 'lucide-vue-next'
import { downloadFile } from '@/api/download'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useToast } from '@/composables/useToast'
import { financeErrorMessage } from '@/utils/financeErrors'

/** Hisobotni Excel (xlsx) ko'rinishida yuklaydi. Yuklanayotganda o'chiq; xato — toast. */
const props = withDefaults(
  defineProps<{
    url: string
    params?: Record<string, unknown>
    fallbackName: string
    disabled?: boolean
    /** `?format=xlsx` qo'shilsinmi (eksport-only manzillarda false) */
    withFormat?: boolean
  }>(),
  { withFormat: true },
)

const { t } = useI18n()
const toast = useToast()
const busy = ref(false)

async function run() {
  if (busy.value) return
  busy.value = true
  try {
    await downloadFile(props.url, {
      params: props.withFormat ? { ...props.params, format: 'xlsx' } : props.params,
      fallbackName: props.fallbackName,
    })
  } catch (e) {
    toast.error(financeErrorMessage(e, t))
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <BaseButton
    variant="secondary"
    :loading="busy"
    :disabled="disabled"
    data-testid="report-excel"
    @click="run"
  >
    <Download v-if="!busy" class="h-4 w-4" aria-hidden="true" />
    {{ t('finance.reports.excel') }}
  </BaseButton>
</template>
