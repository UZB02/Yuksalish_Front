<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RefreshCw } from 'lucide-vue-next'
import { leadsApi } from '@/api/leads.api'
import type { LeadPurgePreview } from '@/api/leads.api'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { errorMessage } from '@/utils/errors'

/**
 * "Keyingi tozalashda: rad etilgan X, qabul qilingan Y, eskirgan Z". Son SAQLANGAN sozlamalar bo'yicha
 * hisoblanadi (forma o'zgarishi hisobga olinmaydi); tozalash o'chiq bo'lsa ham ko'rsatiladi.
 */
const props = defineProps<{
  /** Superadmin tanlagan maktab; maktab adminida bo'sh (o'z maktabi) */
  schoolId?: string
  /** Saqlangandan keyin oshadi: sonni qayta olish */
  refreshKey?: number
}>()
const emit = defineEmits<{ school: [schoolId: string | undefined] }>()

const { t } = useI18n()
const data = ref<LeadPurgePreview | null>(null)
const loading = ref(true)
const error = ref('')

let seq = 0
async function load() {
  const my = ++seq
  loading.value = true
  error.value = ''
  try {
    const res = await leadsApi.purgePreview(props.schoolId)
    if (my === seq) data.value = res
  } catch (e) {
    if (my === seq) {
      data.value = null
      error.value = errorMessage(e, t)
    }
  } finally {
    if (my === seq) loading.value = false
  }
}

watch(
  () => [props.schoolId, props.refreshKey],
  () => {
    emit('school', props.schoolId)
    void load()
  },
  { immediate: true },
)
</script>

<template>
  <section
    class="rounded-xl border border-border bg-surface p-4"
    aria-labelledby="purge-preview-title"
    data-testid="purge-preview"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h3 id="purge-preview-title" class="text-sm font-semibold text-fg">
        {{ t('settingsLeads.purge.previewTitle') }}
      </h3>
      <BaseButton
        size="sm"
        variant="ghost"
        :loading="loading"
        :aria-label="t('settingsLeads.purge.refresh')"
        data-testid="purge-preview-refresh"
        @click="load"
      >
        <RefreshCw class="h-4 w-4" aria-hidden="true" />{{ t('settingsLeads.purge.refresh') }}
      </BaseButton>
    </div>
    <Skeleton v-if="loading && !data" class="mt-3 h-12 w-full" />
    <p
      v-else-if="error"
      class="mt-3 text-sm text-danger"
      role="alert"
      data-testid="purge-preview-error"
    >
      {{ error }}
    </p>
    <template v-else-if="data">
      <p class="mt-2 text-sm text-fg" data-testid="purge-preview-line">
        {{
          t('settingsLeads.purge.previewLine', {
            lost: data.lost,
            won: data.won,
            stale: data.stale,
          })
        }}
      </p>
      <dl class="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div v-for="k in ['lost', 'won', 'stale', 'total'] as const" :key="k">
          <dt class="text-[13px] text-fg-muted">{{ t(`settingsLeads.purge.counts.${k}`) }}</dt>
          <dd
            class="text-2xl font-semibold"
            :class="k === 'total' ? 'text-fg' : 'text-fg-muted'"
            :data-testid="`purge-count-${k}`"
          >
            {{ data[k] }}
          </dd>
        </div>
      </dl>
      <p class="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-fg-muted">
        <BaseBadge :tone="data.enabled ? 'danger' : 'neutral'" data-testid="purge-preview-state">
          {{ t(data.enabled ? 'settingsLeads.purge.stateOn' : 'settingsLeads.purge.stateOff') }}
        </BaseBadge>
        <span>{{
          t('settingsLeads.purge.rules', {
            lost: data.retentionDays,
            won: data.wonRetentionDays,
            stale: data.staleDays,
          })
        }}</span>
      </p>
      <p class="mt-1 text-[13px] text-fg-muted">{{ t('settingsLeads.purge.previewNote') }}</p>
    </template>
  </section>
</template>
