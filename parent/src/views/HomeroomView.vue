<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import Avatar from '@/components/Avatar.vue'
import Icon from '@/components/Icon.vue'
import PageHead from '@/components/PageHead.vue'
import StateBox from '@/components/StateBox.vue'
import { useChildLoad } from '@/lib/load'
import { showPhone } from '@/lib/phone'
import type { Homeroom } from '@/lib/types'
import { currentChild, kids } from '@/stores/children'

const { t } = useI18n()
const { data, loading, error, hidden, reload } = useChildLoad<{ homeroom: Homeroom | null }>(
  (id) => `/parent/children/${id}/homeroom`,
  { section: 'homeroom' },
)
const child = computed(() => currentChild())
</script>

<template>
  <div class="space-y-4">
    <PageHead :title="t('menu.homeroom')" back />

    <StateBox
      :loading="loading && !data"
      :error="error"
      :hidden="hidden"
      :empty="!!data && !data.homeroom"
      :empty-text="t('homeroom.none')"
      @retry="reload"
    >
      <div v-if="data?.homeroom" class="space-y-4">
        <section class="hero space-y-3 py-6 text-center">
          <Avatar
            class="mx-auto ring-4 ring-brand-fg/15"
            :name="data.homeroom.fullName"
            :photo-path="
              data.homeroom.hasPhoto ? `/parent/children/${kids.currentId}/homeroom/photo` : null
            "
            :size="88"
          />
          <div>
            <h2 class="text-xl font-bold [overflow-wrap:anywhere]">{{ data.homeroom.fullName }}</h2>
            <p class="hero-sub text-sm">{{ t('homeroom.role') }}</p>
          </div>
          <div v-if="data.homeroom.contactPhone" class="flex gap-2">
            <a
              :href="`tel:${data.homeroom.contactPhone}`"
              class="btn flex-1 bg-brand-soft text-brand"
              ><Icon name="phone" />{{ t('homeroom.call') }}</a
            >
            <a :href="`sms:${data.homeroom.contactPhone}`" class="btn hero-in flex-1"
              ><Icon name="sms" />{{ t('homeroom.sms') }}</a
            >
          </div>
        </section>

        <dl class="card divide-y divide-line py-1">
          <div
            v-if="data.homeroom.contactPhone"
            class="flex items-center justify-between gap-3 py-3"
          >
            <dt class="text-fg-soft">{{ t('homeroom.phone') }}</dt>
            <dd class="font-semibold">{{ showPhone(data.homeroom.contactPhone) }}</dd>
          </div>
          <div v-if="child" class="flex items-center justify-between gap-3 py-3">
            <dt class="text-fg-soft">{{ t('homeroom.class') }}</dt>
            <dd class="text-right font-semibold">{{ child.className }}</dd>
          </div>
          <div
            v-if="data.homeroom.subjects.length"
            class="flex items-center justify-between gap-3 py-3"
          >
            <dt class="text-fg-soft">{{ t('homeroom.subjects') }}</dt>
            <dd class="text-right font-semibold">{{ data.homeroom.subjects.join(', ') }}</dd>
          </div>
        </dl>

        <p
          v-if="data.homeroom.contactPhone"
          class="rounded-2xl bg-warn/15 px-4 py-3 text-sm text-warn"
        >
          {{ t('homeroom.callNote') }}
        </p>
      </div>
    </StateBox>
  </div>
</template>
