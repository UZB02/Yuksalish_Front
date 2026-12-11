<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { BlockGroup } from '@/api/types'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'

/** Guruh yaratish / tahrirlash. O'qituvchi tanlash faqat tuzuvchiga (o'qituvchi guruhi o'ziniki). */
const props = defineProps<{
  open: boolean
  group: BlockGroup | null
  defaultName: string
  contributors: { id: string; fullName: string }[]
  composer: boolean
  busy: boolean
}>()
const emit = defineEmits<{
  close: []
  save: [body: { name: string; teacherId?: string | null }]
  remove: []
}>()
const { t } = useI18n()

const name = ref('')
const teacherId = ref('')
const error = ref('')
watch(
  () => props.open,
  (o) => {
    if (!o) return
    name.value = props.group?.name ?? props.defaultName
    teacherId.value = props.group?.teacherId ?? ''
    error.value = ''
  },
  { immediate: true },
)
const options = computed(() => [
  { value: '', label: t('examBlocks.groups.noTeacher') },
  ...props.contributors.map((c) => ({ value: c.id, label: c.fullName })),
])
function submit() {
  const n = name.value.trim()
  if (!n) {
    error.value = t('examBlocks.groups.nameRequired')
    return
  }
  emit('save', {
    name: n,
    ...(props.composer ? { teacherId: teacherId.value || null } : {}),
  })
}
</script>

<template>
  <BaseModal
    :open="open"
    :title="group ? t('examBlocks.groups.editTitle') : t('examBlocks.groups.createTitle')"
    size="sm"
    persistent
    @close="emit('close')"
  >
    <form class="space-y-3" data-testid="group-form" @submit.prevent="submit">
      <BaseInput
        v-model="name"
        :label="t('examBlocks.groups.name')"
        :maxlength="60"
        :error="error"
        data-testid="group-name"
      />
      <BaseSelect
        v-if="composer"
        v-model="teacherId"
        :label="t('examBlocks.groups.teacher')"
        :options="options"
        data-testid="group-teacher-select"
      />
      <p v-else class="text-xs text-fg-muted">{{ t('examBlocks.groups.ownHint') }}</p>
      <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
        <BaseButton
          v-if="group"
          type="button"
          variant="danger"
          :disabled="busy"
          data-testid="group-delete"
          @click="emit('remove')"
        >
          {{ t('examBlocks.groups.delete') }}
        </BaseButton>
        <span v-else />
        <div class="flex gap-2">
          <BaseButton type="button" variant="secondary" @click="emit('close')">
            {{ t('common.cancel') }}
          </BaseButton>
          <BaseButton type="submit" :loading="busy" data-testid="group-save">
            {{ t('common.save') }}
          </BaseButton>
        </div>
      </div>
    </form>
  </BaseModal>
</template>
