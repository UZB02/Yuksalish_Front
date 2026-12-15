<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { authApi } from '@/api/auth.api'
import BaseSwitch from '@/components/ui/BaseSwitch.vue'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import { errorMessage } from '@/utils/errors'

/** Xodimning shaxsiy kaliti: lidlar eslatmalari (xulosa, vazifa, SLA) Telegramda kelsinmi. Faqat `leads.view` egasiga. */
const { t } = useI18n()
const auth = useAuthStore()
const toast = useToast()
const saving = ref(false)

const visible = computed(() => !auth.isSuperadmin && auth.hasPermission('leads.view'))
// Server standarti: yoqiq (maydon yo'q bo'lsa ham)
const on = computed(() => auth.user?.leadNotify !== false)

async function toggle(next: boolean) {
  if (saving.value) return
  saving.value = true
  try {
    auth.user = await authApi.updateMe({ leadNotify: next })
    toast.success(t('profile.leadNotify.saved'))
  } catch (e) {
    toast.error(errorMessage(e, t))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section
    v-if="visible"
    class="card p-6"
    :aria-label="t('profile.leadNotify.title')"
    data-testid="lead-notify-card"
  >
    <h2 class="mb-1 text-base font-semibold text-fg">{{ t('profile.leadNotify.title') }}</h2>
    <p class="mb-4 text-sm text-fg-muted">{{ t('profile.leadNotify.hint') }}</p>
    <BaseSwitch
      :model-value="on"
      :disabled="saving"
      :label="on ? t('settings.yes') : t('settings.no')"
      :aria-label="t('profile.leadNotify.title')"
      data-testid="lead-notify-switch"
      @update:model-value="toggle"
    />
  </section>
</template>
