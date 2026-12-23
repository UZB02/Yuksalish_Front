<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import TopicBar from '@/components/TopicBar.vue'
import { api, isNotFound } from '@/lib/http'
import type { ExamTopicsSummary } from '@/lib/types'

/** Farzand almashganda ota komponent `:key` bilan qayta yaratadi */
const props = defineProps<{ linkId: string }>()
const { t } = useI18n()

const subjects = ref<ExamTopicsSummary['subjects']>([])
const selected = ref<string | null>(null)
const topics = ref<ExamTopicsSummary['topics'] | null>(null)
const error = ref(false)
let seq = 0

const weak = computed(() => topics.value?.filter((x) => x.weak) ?? [])

async function load() {
  const mine = ++seq
  topics.value = null
  error.value = false
  const path = `/parent/children/${props.linkId}/exam-topics`
  const query = selected.value ? `?subjectId=${encodeURIComponent(selected.value)}` : ''
  try {
    const r = await api<ExamTopicsSummary>(path + query)
    if (mine !== seq) return
    subjects.value = r.subjects
    // Filtrsiz javob hamma fanni qo'shib beradi: bir nechta fan bo'lsa birinchisini alohida so'raymiz
    if (!selected.value && r.subjects.length) {
      selected.value = r.subjects[0].id
      if (r.subjects.length > 1) return load()
    }
    topics.value = r.topics
  } catch (e) {
    if (mine !== seq) return
    // 404 = maktab sozlamasi o'chiq: karta umuman ko'rinmaydi
    if (isNotFound(e)) subjects.value = []
    error.value = !isNotFound(e)
  }
}

function select(id: string) {
  if (id === selected.value) return
  selected.value = id
  load()
}

onMounted(load)
</script>

<template>
  <section v-if="subjects.length || error" class="card" data-testid="weak-topics">
    <h2 class="font-bold">{{ t('exams.topics.weakTitle') }}</h2>
    <p class="text-xs text-fg-soft">{{ t('exams.topics.weakHint') }}</p>

    <div
      v-if="subjects.length"
      class="mt-3 flex flex-wrap gap-2"
      role="group"
      :aria-label="t('exams.topics.subjects')"
    >
      <button
        v-for="s in subjects"
        :key="s.id"
        type="button"
        class="chip"
        :class="{ 'border-brand bg-brand text-brand-fg': selected === s.id }"
        :aria-pressed="selected === s.id"
        @click="select(s.id)"
      >
        {{ s.name }}
      </button>
    </div>

    <div v-if="error" class="mt-3 space-y-2" role="alert">
      <p class="text-sm text-fg-soft">{{ t('err.generic') }}</p>
      <button type="button" class="btn-ghost" @click="load">{{ t('common.retry') }}</button>
    </div>
    <div
      v-else-if="!topics"
      class="mt-3 h-12 animate-pulse rounded-2xl bg-muted"
      role="status"
      :aria-label="t('common.loading')"
    />
    <p v-else-if="!weak.length" class="mt-3 text-sm">{{ t('exams.topics.allGood') }}</p>
    <ul v-else class="mt-3 space-y-3">
      <li v-for="topic in weak" :key="topic.name">
        <TopicBar
          :name="topic.name"
          :correct="topic.correct"
          :total="topic.total"
          :percent="topic.percent"
          :note="t('exams.topics.inExams', { n: topic.exams })"
        />
      </li>
    </ul>
  </section>
</template>
