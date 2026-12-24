<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import Avatar from '@/components/Avatar.vue'
import Icon from '@/components/Icon.vue'
import PageHead from '@/components/PageHead.vue'
import { useInstall } from '@/lib/install'
import { menuItems } from '@/lib/nav'
import { showPhone } from '@/lib/phone'
import { ann } from '@/stores/announcements'
import { kids, probeSections, sectionOn } from '@/stores/children'
import { session } from '@/stores/session'

const { t } = useI18n()
const { installed } = useInstall()
// bo'lim 404 bo'lsa (sozlamada o'chiq) element chiqmaydi
const visible = computed(() =>
  menuItems.filter((i) =>
    // moliya, tadbirlar va uy vazifasi: faqat summary tasdiqlagan bo'lsa; qolganlari 404 bo'lmaguncha ko'rinadi
    i.section === 'finance' || i.section === 'events' || i.section === 'homework'
      ? kids.sections[i.section] === true
      : sectionOn(i.section),
  ),
)
const tiles = computed(() => visible.value.filter((i) => i.id !== 'homeroom'))
const homeroom = computed(() => visible.value.find((i) => i.id === 'homeroom'))
const me = computed(() => session.parent)

onMounted(() => void probeSections())
watch(
  () => kids.currentId,
  () => void probeSections(),
)
</script>

<template>
  <div class="space-y-4">
    <PageHead :title="t('nav.menu')" />

    <RouterLink
      to="/profile"
      class="hero flex items-center gap-3"
      :aria-label="t('menu.profile')"
      data-testid="menu-profile"
    >
      <Avatar :name="me?.fullName ?? '?'" :size="48" />
      <span class="min-w-0 flex-1">
        <span class="block truncate font-bold">{{ me?.fullName }}</span>
        <span class="hero-sub block text-sm">
          <template v-if="me">{{ showPhone(me.phone) }}</template>
          <template v-if="kids.children.length">
            · {{ t('menu.kidsCount', { n: kids.children.length }) }}</template
          >
        </span>
      </span>
      <span
        class="shrink-0 rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand"
        >{{ t('profile.title') }}</span
      >
    </RouterLink>

    <ul v-if="tiles.length" class="grid grid-cols-2 gap-3" data-testid="menu-child-items">
      <li v-for="i in tiles" :key="i.id">
        <RouterLink :to="i.to" class="card flex h-full min-h-28 flex-col justify-between gap-3">
          <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-brand"
            ><Icon :name="i.icon"
          /></span>
          <span class="font-semibold leading-tight [overflow-wrap:anywhere]">{{
            t(i.labelKey)
          }}</span>
        </RouterLink>
      </li>
    </ul>

    <ul class="card divide-y divide-line p-0 px-1">
      <li v-if="homeroom">
        <RouterLink :to="homeroom.to" class="row">
          <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-brand"
            ><Icon name="user"
          /></span>
          <span class="flex-1 font-semibold">{{ t('menu.homeroom') }}</span>
          <Icon name="chevron" class="text-fg-soft" />
        </RouterLink>
      </li>
      <li>
        <RouterLink to="/announcements" class="row" data-testid="menu-announcements">
          <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-brand"
            ><Icon name="bell"
          /></span>
          <span class="flex-1 font-semibold">{{ t('ann.title') }}</span>
          <span
            v-if="ann.unread > 0"
            class="rounded-full bg-bad px-2 py-0.5 text-xs font-bold text-brand-fg"
            data-testid="menu-announcements-badge"
            >{{ ann.unread }}</span
          >
          <Icon name="chevron" class="text-fg-soft" />
        </RouterLink>
      </li>
      <li v-if="kids.sections.surveys === true">
        <RouterLink to="/surveys" class="row" data-testid="menu-surveys">
          <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-brand"
            ><Icon name="doc"
          /></span>
          <span class="flex-1 font-semibold">{{ t('surveys.title') }}</span>
          <span
            v-if="(kids.summary?.surveysPending ?? 0) > 0"
            class="rounded-full bg-bad px-2 py-0.5 text-xs font-bold text-brand-fg"
            data-testid="menu-surveys-badge"
            >{{ kids.summary?.surveysPending }}</span
          >
          <Icon name="chevron" class="text-fg-soft" />
        </RouterLink>
      </li>
      <li>
        <RouterLink to="/add-child" class="row">
          <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-brand"
            ><Icon name="plus"
          /></span>
          <span class="min-w-0 flex-1">
            <span class="block font-semibold">{{ t('menu.addChild') }}</span>
            <span class="block text-sm text-fg-soft">{{ t('menu.addChildSub') }}</span>
          </span>
          <Icon name="chevron" class="text-fg-soft" />
        </RouterLink>
      </li>
      <li>
        <RouterLink to="/profile" class="row">
          <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-brand"
            ><Icon name="sms"
          /></span>
          <span class="min-w-0 flex-1">
            <span class="block font-semibold">{{ t('menu.telegram') }}</span>
            <span v-if="me" class="block text-sm text-fg-soft">{{
              me.telegramLinked ? t('menu.tgLinked') : t('menu.tgUnlinked')
            }}</span>
          </span>
          <Icon name="chevron" class="text-fg-soft" />
        </RouterLink>
      </li>
      <li v-if="!installed">
        <RouterLink to="/install" class="row" data-testid="menu-install">
          <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-brand"
            ><Icon name="download"
          /></span>
          <span class="min-w-0 flex-1">
            <span class="block font-semibold">{{ t('install.menuRow') }}</span>
            <span class="block text-sm text-fg-soft">{{ t('menu.installSub') }}</span>
          </span>
          <Icon name="chevron" class="text-fg-soft" />
        </RouterLink>
      </li>
    </ul>
  </div>
</template>
