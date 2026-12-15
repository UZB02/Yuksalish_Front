<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-vue-next'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import { LEAD_TEMPLATE_VARS, LEADS_LIMITS, slugifyKey } from '@/utils/leadsSettings'

/** Xabar shablonlari muharriri: nom, matn, o'zgaruvchi chiplari (kursor o'rniga qo'shiladi) va oldindan ko'rish. */
interface Tpl {
  key: string
  title: string
  text: string
}
const props = defineProps<{
  modelValue: Tpl[]
  disabled?: boolean
  error?: string
  resetToken?: number
}>()
const emit = defineEmits<{ 'update:modelValue': [value: Tpl[]] }>()
const { t } = useI18n()

const drafts = reactive(new Set<string>())
watch(
  () => props.resetToken,
  () => drafts.clear(),
)
const newTitle = ref('')
const areas = new Map<number, HTMLTextAreaElement>()

const sample = computed<Record<string, string>>(() => ({
  bola: t('settingsLeads.templates.sample.bola'),
  ota_ona: t('settingsLeads.templates.sample.ota_ona'),
  sana: t('settingsLeads.templates.sample.sana'),
  vaqt: t('settingsLeads.templates.sample.vaqt'),
  manzil: t('settingsLeads.templates.sample.manzil'),
  maktab: t('settingsLeads.templates.sample.maktab'),
}))
const preview = (text: string) =>
  text.replace(/\{([a-z_]+)\}/g, (m, k: string) => sample.value[k] ?? m)

const keysOf = (list: Tpl[], skip = -1) => list.filter((_, i) => i !== skip).map((x) => x.key)

function patch(i: number, p: Partial<Tpl>) {
  const list = props.modelValue.slice()
  list[i] = { ...list[i]!, ...p }
  emit('update:modelValue', list)
}
function rename(i: number, title: string) {
  const cur = props.modelValue[i]!
  let key = cur.key
  if (drafts.has(key)) {
    drafts.delete(key)
    key = slugifyKey(title, keysOf(props.modelValue, i), 'shablon')
    drafts.add(key)
  }
  patch(i, { title, key })
}
function add() {
  const title = newTitle.value.trim()
  if (!title || props.disabled) return
  const key = slugifyKey(title, keysOf(props.modelValue), 'shablon')
  drafts.add(key)
  emit('update:modelValue', [
    ...props.modelValue,
    { key, title, text: t('settingsLeads.templates.newText') },
  ])
  newTitle.value = ''
}
function remove(i: number) {
  drafts.delete(props.modelValue[i]!.key)
  emit(
    'update:modelValue',
    props.modelValue.filter((_, idx) => idx !== i),
  )
}
function move(i: number, by: -1 | 1) {
  const j = i + by
  if (j < 0 || j >= props.modelValue.length) return
  const list = props.modelValue.slice()
  ;[list[i], list[j]] = [list[j]!, list[i]!]
  emit('update:modelValue', list)
}
function insertVar(i: number, name: string) {
  const el = areas.get(i)
  const cur = props.modelValue[i]!
  const token = `{${name}}`
  const start = el?.selectionStart ?? cur.text.length
  const end = el?.selectionEnd ?? cur.text.length
  patch(i, { text: cur.text.slice(0, start) + token + cur.text.slice(end) })
  void nextTick(() => {
    if (!el) return
    el.focus()
    el.setSelectionRange(start + token.length, start + token.length)
  })
}

const tok = (v: string) => `{${v}}`

const iconBtn =
  'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-muted hover:text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600 disabled:cursor-not-allowed disabled:opacity-40'
</script>

<template>
  <div class="space-y-3" data-testid="leads-templates">
    <p v-if="!modelValue.length" class="text-[13px] text-fg-muted">
      {{ t('settingsLeads.templates.empty') }}
    </p>
    <article
      v-for="(tpl, i) in modelValue"
      :key="i"
      class="space-y-2.5 rounded-lg border border-border bg-surface-muted/40 p-3"
      data-testid="template-item"
    >
      <div class="flex items-center gap-1.5">
        <BaseInput
          class="min-w-0 flex-1"
          :model-value="tpl.title"
          :disabled="disabled"
          :maxlength="LEADS_LIMITS.templates.title"
          :aria-label="t('settingsLeads.templates.titleLabel', { n: i + 1 })"
          data-testid="template-title"
          @update:model-value="rename(i, $event)"
        />
        <button
          type="button"
          :class="iconBtn"
          :disabled="disabled || i === 0"
          :aria-label="t('settingsLeads.list.up', { name: tpl.title })"
          data-testid="template-up"
          @click="move(i, -1)"
        >
          <ArrowUp class="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          :class="iconBtn"
          :disabled="disabled || i === modelValue.length - 1"
          :aria-label="t('settingsLeads.list.down', { name: tpl.title })"
          data-testid="template-down"
          @click="move(i, 1)"
        >
          <ArrowDown class="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          :class="iconBtn"
          :disabled="disabled"
          :aria-label="t('settingsLeads.list.remove', { name: tpl.title })"
          data-testid="template-remove"
          @click="remove(i)"
        >
          <Trash2 class="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <textarea
        :ref="(el) => (el ? areas.set(i, el as HTMLTextAreaElement) : areas.delete(i))"
        :value="tpl.text"
        :disabled="disabled"
        :maxlength="LEADS_LIMITS.templates.text"
        rows="4"
        :aria-label="t('settingsLeads.templates.textLabel', { name: tpl.title })"
        class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm leading-6 text-fg transition-colors focus:border-primary-500 disabled:cursor-not-allowed disabled:opacity-70"
        data-testid="template-text"
        @input="patch(i, { text: ($event.target as HTMLTextAreaElement).value })"
      />
      <div class="flex flex-wrap items-center gap-1.5">
        <span class="text-[13px] text-fg-muted">{{ t('settingsLeads.templates.insert') }}</span>
        <button
          v-for="v in LEAD_TEMPLATE_VARS"
          :key="v"
          type="button"
          :disabled="disabled"
          class="rounded-full border border-border bg-surface px-2.5 py-1 font-mono text-[13px] text-primary-700 transition-colors hover:bg-primary-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600 disabled:opacity-50"
          :aria-label="t('settingsLeads.templates.insertVar', { v: tok(v) })"
          :data-testid="`var-${v}`"
          @click="insertVar(i, v)"
        >
          {{ tok(v) }}
        </button>
      </div>
      <div class="rounded-lg bg-surface px-3 py-2" data-testid="template-preview">
        <p class="text-[13px] font-medium text-fg-muted">
          {{ t('settingsLeads.templates.preview') }}
        </p>
        <p class="mt-0.5 whitespace-pre-line break-words text-sm text-fg">
          {{ preview(tpl.text) }}
        </p>
      </div>
    </article>

    <div class="flex flex-wrap items-center gap-2 sm:flex-nowrap">
      <BaseInput
        v-model="newTitle"
        class="min-w-0 flex-1"
        :disabled="disabled"
        :maxlength="LEADS_LIMITS.templates.title"
        :placeholder="t('settingsLeads.templates.addPlaceholder')"
        :aria-label="t('settingsLeads.templates.addLabel')"
        data-testid="template-add-title"
        @keydown.enter.prevent="add"
      />
      <BaseButton
        variant="secondary"
        :disabled="disabled || !newTitle.trim()"
        data-testid="template-add"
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
