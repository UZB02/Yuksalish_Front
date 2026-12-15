<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-vue-next'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import { slugifyKey } from '@/utils/leadsSettings'

/**
 * Lidlar sozlamasidagi ro'yxatlar muharriri: rad sabablari (matn), hujjatlar (nom + majburiy) va
 * suhbat mezonlari (nom). `key` faqat YANGI elementlarda nomdan yasaladi; saqlangan elementlarda
 * o'zgarmaydi (lidlardagi ma'lumot unga bog'liq). Butun massiv har safar to'liq chiqariladi.
 */
type Item = string | { key: string; title: string; required?: boolean }
const props = defineProps<{
  kind: 'reasons' | 'documents' | 'criteria'
  modelValue: Item[]
  label: string
  disabled?: boolean
  error?: string
  /** Server saqlagach oshadi: shu paytdan boshlab barcha kalitlar qulflanadi */
  resetToken?: number
  maxLen: number
}>()
const emit = defineEmits<{ 'update:modelValue': [value: Item[]] }>()
const { t } = useI18n()

const isText = props.kind === 'reasons'
const withRequired = props.kind === 'documents'

// Shu sessiyada qo'shilgan (hali saqlanmagan) kalitlar: faqat ularning nomi o'zgarsa kalit ham qayta yasaladi
const drafts = reactive(new Set<string>())
watch(
  () => props.resetToken,
  () => drafts.clear(),
)

const newTitle = ref('')
const newRequired = ref(false)

const titleOf = (it: Item) => (typeof it === 'string' ? it : it.title)
const keysOf = (list: Item[], skip = -1) =>
  list.flatMap((x, i) => (typeof x === 'string' || i === skip ? [] : [x.key]))

function emitList(list: Item[]) {
  emit('update:modelValue', list)
}

function add() {
  const title = newTitle.value.trim()
  if (!title || props.disabled) return
  if (isText) emitList([...props.modelValue, title])
  else {
    const key = slugifyKey(title, keysOf(props.modelValue))
    drafts.add(key)
    emitList([
      ...props.modelValue,
      { key, title, ...(withRequired ? { required: newRequired.value } : {}) },
    ])
  }
  newTitle.value = ''
  newRequired.value = false
}

function rename(i: number, title: string) {
  const list = props.modelValue.slice()
  const cur = list[i]!
  if (typeof cur === 'string') list[i] = title
  else {
    let key = cur.key
    if (drafts.has(key)) {
      drafts.delete(key)
      key = slugifyKey(title, keysOf(list, i))
      drafts.add(key)
    }
    list[i] = { ...cur, key, title }
  }
  emitList(list)
}

function setRequired(i: number, on: boolean) {
  const list = props.modelValue.slice()
  const cur = list[i]
  if (cur && typeof cur !== 'string') list[i] = { ...cur, required: on }
  emitList(list)
}

function remove(i: number) {
  const cur = props.modelValue[i]
  if (cur && typeof cur !== 'string') drafts.delete(cur.key)
  emitList(props.modelValue.filter((_, idx) => idx !== i))
}

function move(i: number, by: -1 | 1) {
  const j = i + by
  if (j < 0 || j >= props.modelValue.length) return
  const list = props.modelValue.slice()
  ;[list[i], list[j]] = [list[j]!, list[i]!]
  emitList(list)
}

const iconBtn =
  'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-muted hover:text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600 disabled:cursor-not-allowed disabled:opacity-40'
</script>

<template>
  <div class="space-y-2" :data-testid="`leads-list-${kind}`">
    <ul v-if="modelValue.length" class="space-y-1.5">
      <li
        v-for="(it, i) in modelValue"
        :key="i"
        class="flex flex-wrap items-center gap-1.5 sm:flex-nowrap"
        data-testid="leads-list-item"
      >
        <div class="flex shrink-0 items-center">
          <button
            type="button"
            :class="iconBtn"
            :disabled="disabled || i === 0"
            :aria-label="t('settingsLeads.list.up', { name: titleOf(it) })"
            data-testid="item-up"
            @click="move(i, -1)"
          >
            <ArrowUp class="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            :class="iconBtn"
            :disabled="disabled || i === modelValue.length - 1"
            :aria-label="t('settingsLeads.list.down', { name: titleOf(it) })"
            data-testid="item-down"
            @click="move(i, 1)"
          >
            <ArrowDown class="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <BaseInput
          class="min-w-0 flex-1"
          :model-value="titleOf(it)"
          :disabled="disabled"
          :maxlength="maxLen"
          :aria-label="`${label} ${i + 1}`"
          data-testid="item-title"
          @update:model-value="rename(i, $event)"
        />
        <label
          v-if="withRequired && typeof it !== 'string'"
          class="inline-flex shrink-0 cursor-pointer items-center gap-1.5 text-[13px] text-fg"
        >
          <input
            type="checkbox"
            class="h-4 w-4 rounded border-border accent-primary-600"
            :checked="!!it.required"
            :disabled="disabled"
            data-testid="item-required"
            @change="setRequired(i, ($event.target as HTMLInputElement).checked)"
          />
          {{ t('settingsLeads.list.required') }}
        </label>
        <button
          type="button"
          :class="iconBtn"
          :disabled="disabled"
          :aria-label="t('settingsLeads.list.remove', { name: titleOf(it) })"
          data-testid="item-remove"
          @click="remove(i)"
        >
          <Trash2 class="h-4 w-4" aria-hidden="true" />
        </button>
      </li>
    </ul>
    <p v-else class="text-[13px] text-fg-muted">{{ t('settingsLeads.list.empty') }}</p>

    <div class="flex flex-wrap items-center gap-2 pt-1 sm:flex-nowrap">
      <BaseInput
        v-model="newTitle"
        class="min-w-0 flex-1"
        :disabled="disabled"
        :maxlength="maxLen"
        :placeholder="t('settingsLeads.list.addPlaceholder')"
        :aria-label="t('settingsLeads.list.addLabel', { name: label })"
        data-testid="add-title"
        @keydown.enter.prevent="add"
      />
      <label
        v-if="withRequired"
        class="inline-flex shrink-0 cursor-pointer items-center gap-1.5 text-[13px] text-fg"
      >
        <input
          v-model="newRequired"
          type="checkbox"
          class="h-4 w-4 rounded border-border accent-primary-600"
          :disabled="disabled"
          data-testid="add-required"
        />
        {{ t('settingsLeads.list.required') }}
      </label>
      <BaseButton
        variant="secondary"
        :disabled="disabled || !newTitle.trim()"
        data-testid="add-btn"
        @click="add"
      >
        <Plus class="h-4 w-4" aria-hidden="true" />{{ t('settingsLeads.list.add') }}
      </BaseButton>
    </div>
    <p v-if="error" class="text-[13px] text-danger" role="alert" data-testid="list-error">
      {{ error }}
    </p>
  </div>
</template>
