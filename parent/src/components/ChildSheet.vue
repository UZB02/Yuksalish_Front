<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { kids, selectChild } from '@/stores/children'
import Avatar from './Avatar.vue'
import BottomSheet from './BottomSheet.vue'
import Icon from './Icon.vue'

defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()

function pick(id: string) {
  selectChild(id)
  emit('close')
}
</script>

<template>
  <BottomSheet :open="open" :title="t('child.choose')" @close="emit('close')">
    <ul class="divide-y divide-line">
      <li v-for="c in kids.children" :key="c.linkId">
        <button
          type="button"
          class="row"
          :aria-pressed="c.linkId === kids.currentId"
          data-testid="child-option"
          @click="pick(c.linkId)"
        >
          <Avatar
            :name="c.fullName"
            :photo-path="c.hasPhoto ? `/parent/children/${c.linkId}/photo` : null"
            :size="44"
          />
          <span class="min-w-0 flex-1">
            <span class="block truncate font-semibold">{{ c.fullName }}</span>
            <span class="block truncate text-sm text-fg-soft"
              >{{ c.className }} · {{ c.schoolName }}</span
            >
          </span>
          <Icon v-if="c.linkId === kids.currentId" name="check" class="text-brand" />
        </button>
      </li>
    </ul>
    <RouterLink to="/add-child" class="row mt-2 rounded-xl text-brand" @click="emit('close')">
      <Icon name="plus" />
      <span class="font-semibold">{{ t('menu.addChild') }}</span>
    </RouterLink>
  </BottomSheet>
</template>
