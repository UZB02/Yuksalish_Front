<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, RouterView, useRoute } from 'vue-router'
import { bottomNav } from '@/lib/nav'
import { refreshUnread } from '@/stores/announcements'
import { kids, loadChildren, sectionOn } from '@/stores/children'
import Icon from './Icon.vue'
import StateBox from './StateBox.vue'

const { t } = useI18n()
const route = useRoute()

// O'qilmagan e'lonlar soni (qo'ng'iroqcha): ochilganda, sahifa almashganda, oyna fokusida. Polling yo'q
const onVisible = () => {
  if (document.visibilityState === 'visible') void refreshUnread()
}
onMounted(() => {
  if (!kids.loaded && !kids.loading) void loadChildren()
  void refreshUnread()
  window.addEventListener('focus', onVisible)
  document.addEventListener('visibilitychange', onVisible)
})
onBeforeUnmount(() => {
  window.removeEventListener('focus', onVisible)
  document.removeEventListener('visibilitychange', onVisible)
})
watch(
  () => route.fullPath,
  () => void refreshUnread(),
)

const items = computed(() => bottomNav.filter((i) => sectionOn(i.section)))
const needsChild = computed(() => !['add-child', 'profile', 'menu'].includes(String(route.name)))

function isActive(to: string) {
  // E'lonlar Bosh sahifadan (karta, qo'ng'iroqcha) ochiladi: "Bosh" belgilanadi
  if (to === '/') return route.path === '/' || route.path.startsWith('/announcements')
  return route.path === to || route.path.startsWith(`${to}/`)
}
// Ichki sahifada ham tegishli yorliq belgilanadi (masalan, /grades/:id -> Baholar)
const menuActive = computed(() => !items.value.some((i) => i.id !== 'menu' && isActive(i.to)))
</script>

<template>
  <div class="mx-auto flex min-h-dvh max-w-md flex-col">
    <main class="flex-1 px-4 pb-28 pt-[max(1rem,env(safe-area-inset-top))]">
      <StateBox v-if="needsChild && kids.loading && !kids.loaded" loading />
      <StateBox v-else-if="needsChild && kids.error" error @retry="loadChildren()" />
      <div
        v-else-if="needsChild && kids.loaded && !kids.children.length"
        class="card space-y-3 py-8 text-center"
      >
        <p class="text-fg-soft">{{ t('child.none') }}</p>
        <RouterLink to="/add-child" class="btn-primary">{{ t('menu.addChild') }}</RouterLink>
      </div>
      <RouterView v-else />
    </main>

    <nav
      class="fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      :aria-label="t('nav.label')"
    >
      <ul
        class="mx-auto flex max-w-md items-stretch gap-1 rounded-[22px] border border-line bg-surface p-1.5 shadow-lg"
      >
        <li v-for="item in items" :key="item.id" class="min-w-0 flex-1">
          <RouterLink
            :to="item.to"
            class="flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-2xl text-xs font-medium transition-colors"
            :class="
              (item.id === 'menu' ? menuActive : isActive(item.to))
                ? 'bg-brand text-brand-fg'
                : 'text-fg-soft'
            "
            :aria-current="
              (item.id === 'menu' ? menuActive : isActive(item.to)) ? 'page' : undefined
            "
          >
            <Icon
              :name="item.icon"
              :class="
                (item.id === 'menu' ? menuActive : isActive(item.to)) ? 'text-brand-soft' : ''
              "
            />
            <span class="max-w-full truncate px-1">{{ t(item.labelKey) }}</span>
          </RouterLink>
        </li>
      </ul>
    </nav>
  </div>
</template>
