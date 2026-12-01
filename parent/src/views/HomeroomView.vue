<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import Avatar from '@/components/Avatar.vue'
import Icon from '@/components/Icon.vue'
import StateBox from '@/components/StateBox.vue'
import { useChildLoad } from '@/lib/load'
import { showPhone } from '@/lib/phone'
import type { Homeroom } from '@/lib/types'
import { kids } from '@/stores/children'

const { t } = useI18n()
const { data, loading, error, hidden, reload } = useChildLoad<{ homeroom: Homeroom | null }>(
  (id) => `/parent/children/${id}/homeroom`,
  { section: 'homeroom' },
)
</script>

<template>
  <StateBox
    :loading="loading && !data"
    :error="error"
    :hidden="hidden"
    :empty="!!data && !data.homeroom"
    :empty-text="t('homeroom.none')"
    @retry="reload"
  >
    <div v-if="data?.homeroom" class="card space-y-4 text-center">
      <Avatar
        class="mx-auto"
        :name="data.homeroom.fullName"
        :photo-path="
          data.homeroom.hasPhoto ? `/parent/children/${kids.currentId}/homeroom/photo` : null
        "
        :size="96"
      />
      <div>
        <h2 class="text-xl font-bold">{{ data.homeroom.fullName }}</h2>
        <p class="text-sm text-fg-soft">{{ t('homeroom.role') }}</p>
        <p v-if="data.homeroom.subjects.length" class="mt-1 text-sm text-fg-soft">
          {{ data.homeroom.subjects.join(', ') }}
        </p>
      </div>
      <template v-if="data.homeroom.contactPhone">
        <p class="font-semibold">{{ showPhone(data.homeroom.contactPhone) }}</p>
        <div class="flex gap-2">
          <a :href="`tel:${data.homeroom.contactPhone}`" class="btn-primary flex-1"
            ><Icon name="phone" />{{ t('homeroom.call') }}</a
          >
          <a :href="`sms:${data.homeroom.contactPhone}`" class="btn-ghost flex-1"
            ><Icon name="sms" />{{ t('homeroom.sms') }}</a
          >
        </div>
      </template>
    </div>
  </StateBox>
</template>
