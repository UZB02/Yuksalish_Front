<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { bottomNav, TAB_ROUTES } from '@/lib/nav'
import { currentChild, kids, loadChildren, sectionOn } from '@/stores/children'
import Avatar from './Avatar.vue'
import ChildSheet from './ChildSheet.vue'
import Icon from './Icon.vue'
import StateBox from './StateBox.vue'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const sheet = ref(false)

onMounted(() => {
  if (!kids.loaded && !kids.loading) void loadChildren()
})

const child = computed(() => currentChild())
const isTab = computed(() => TAB_ROUTES.includes(String(route.name)))
const title = computed(() => (route.meta.title ? t(route.meta.title) : ''))
const items = computed(() => bottomNav.filter((i) => sectionOn(i.section)))
const photoPath = computed(() =>
  child.value?.hasPhoto ? `/parent/children/${child.value.linkId}/photo` : null,
)
const ownHead = computed(() => ['home', 'grades', 'attendance'].includes(String(route.name)))
const needsChild = computed(() => !['add-child', 'profile', 'menu'].includes(String(route.name)))

function back() {
  if (window.history.state?.back) router.back()
  else void router.replace('/')
}
function isActive(to: string) {
  return to === '/' ? route.path === '/' : route.path === to || route.path.startsWith(`${to}/`)
}
// Ichki sahifada ham tegishli yorliq belgilanadi (masalan, /grades/:id -> Baholar)
const menuActive = computed(() => !items.value.some((i) => isActive(i.to)))
</script>

<template>
  <div class="mx-auto flex min-h-dvh max-w-md flex-col">
    <header
      v-if="!ownHead"
      class="sticky top-0 z-30 flex min-h-16 items-center gap-2 border-b border-line bg-surface px-3 pt-[env(safe-area-inset-top)]"
    >
      <template v-if="isTab">
        <button
          type="button"
          class="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-xl px-1 text-left"
          :aria-label="t('child.choose')"
          aria-haspopup="dialog"
          @click="sheet = true"
        >
          <Avatar v-if="child" :name="child.fullName" :photo-path="photoPath" :size="40" />
          <span class="min-w-0 flex-1">
            <span class="block truncate font-bold leading-tight">{{
              child?.fullName ?? t('app.name')
            }}</span>
            <span v-if="child" class="block truncate text-sm text-fg-soft"
              >{{ child.className }} · {{ child.schoolName }}</span
            >
          </span>
          <Icon name="down" class="text-fg-soft" />
        </button>
      </template>
      <template v-else>
        <button
          type="button"
          class="flex h-12 w-12 items-center justify-center rounded-full"
          :aria-label="t('common.back')"
          @click="back"
        >
          <Icon name="back" />
        </button>
        <h1 class="min-w-0 flex-1 truncate text-lg font-bold">{{ title }}</h1>
        <button
          v-if="child && needsChild"
          type="button"
          class="flex h-12 w-12 items-center justify-center rounded-full"
          :aria-label="t('child.choose')"
          aria-haspopup="dialog"
          @click="sheet = true"
        >
          <Avatar :name="child.fullName" :photo-path="photoPath" :size="36" />
        </button>
      </template>
    </header>

    <main
      class="flex-1 px-4 pb-28"
      :class="ownHead ? 'pt-[max(1rem,env(safe-area-inset-top))]' : 'pt-4'"
    >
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

    <ChildSheet :open="sheet" @close="sheet = false" />
  </div>
</template>
