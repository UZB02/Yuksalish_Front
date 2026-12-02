<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import Icon from '@/components/Icon.vue'
import { useInstall } from '@/lib/install'
import { accountItems, menuItems } from '@/lib/nav'
import { kids, probeSections, sectionOn } from '@/stores/children'

const { t } = useI18n()
const { installed } = useInstall()
// bo'lim 404 bo'lsa (sozlamada o'chiq) qator chiqmaydi
const items = computed(() => menuItems.filter((i) => sectionOn(i.section)))

onMounted(() => void probeSections())
watch(
  () => kids.currentId,
  () => void probeSections(),
)
</script>

<template>
  <div class="space-y-4">
    <ul v-if="items.length" class="card divide-y divide-line p-0" data-testid="menu-child-items">
      <li v-for="i in items" :key="i.id">
        <RouterLink :to="i.to" class="row">
          <span
            class="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand"
            ><Icon :name="i.icon"
          /></span>
          <span class="flex-1 font-semibold">{{ t(i.labelKey) }}</span>
          <Icon name="chevron" class="text-fg-soft" />
        </RouterLink>
      </li>
    </ul>
    <ul class="card divide-y divide-line p-0">
      <li v-for="i in accountItems" :key="i.id">
        <RouterLink :to="i.to" class="row">
          <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-muted"
            ><Icon :name="i.icon"
          /></span>
          <span class="flex-1 font-semibold">{{ t(i.labelKey) }}</span>
          <Icon name="chevron" class="text-fg-soft" />
        </RouterLink>
      </li>
      <li v-if="!installed">
        <RouterLink to="/install" class="row" data-testid="menu-install">
          <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-muted"
            ><Icon name="download"
          /></span>
          <span class="flex-1 font-semibold">{{ t('install.menuRow') }}</span>
          <Icon name="chevron" class="text-fg-soft" />
        </RouterLink>
      </li>
    </ul>
  </div>
</template>
