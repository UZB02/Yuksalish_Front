<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  FileSpreadsheet,
  FileUp,
  FileText,
  Library,
  Lock,
  PenLine,
  Pencil,
  ScanText,
  Shuffle,
  Trash2,
  TriangleAlert,
  TypeOutline,
  Undo2,
} from 'lucide-vue-next'
import { examsApi } from '@/api/exams.api'
import type { MyBlockDetail } from '@/api/types'
import NeedsSchool from '@/components/domain/NeedsSchool.vue'
import FileTestEditor from '@/components/exams/FileTestEditor.vue'
import PasteQuestions from '@/components/exams/PasteQuestions.vue'
import RandomPickModal from '@/components/exams/RandomPickModal.vue'

/** OCR: komponent ham, og'ir kutubxonalar ham faqat "Rasm / PDF" yorlig'i ochilganda yuklanadi */
const OcrQuestions = defineAsyncComponent(() => import('@/components/exams/OcrQuestions.vue'))
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { useConfirm } from '@/composables/useConfirm'
import { useNeedsSchool } from '@/composables/useNeedsSchool'
import { useToast } from '@/composables/useToast'
import { useExamAssignmentsStore } from '@/stores/examAssignments'
import { detailedErrorMessage } from '@/utils/errors'
import { fmtDateTime } from '@/utils/examSessions'
import { ruleLabel } from '@/utils/examRules'
import { deadlineLeft, taskStatus } from '@/utils/examTasks'
import QuestionPickerModal from './QuestionPickerModal.vue'
import { useTopicOptions } from './useTopicOptions'

/**
 * "Menga biriktirilgan imtihon bloki": biriktirilgan o'qituvchi faqat O'Z blokini ko'radi (imtihon nomi, fan,
 * maqsad, muddat, hozirgi savollar). Savol qo'shish: bankdan tanlash, blok ichida yozish, Word/Excel import.
 * Muddat o'tgach, blok "tayyor" deb belgilangach yoki imtihon qoralamadan chiqqach faqat o'qish uchun.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const { confirm } = useConfirm()
const needsSchool = useNeedsSchool()
const examAssignments = useExamAssignmentsStore()

const sessionId = computed(() => String(route.params.sessionId))
const blockId = computed(() => String(route.params.blockId))
const data = ref<MyBlockDetail | null>(null)
const loading = ref(true)
const error = ref('')
const busy = ref(false)
const pickerOpen = ref(false)
const randomOpen = ref(false)
const { topics: allTopics, load: loadTopics } = useTopicOptions()
const topics = computed(() =>
  allTopics.value.filter((x) => x.subjectId === data.value?.block.subjectId),
)

async function load() {
  if (needsSchool.value) return
  loading.value = true
  error.value = ''
  try {
    data.value = await examsApi.myBlock(sessionId.value, blockId.value)
    // Yon menyu nishoni va kartochka yangilansin (savol qo'shildi/olindi, tayyor belgisi o'zgardi)
    void examAssignments.refresh()
  } catch (e) {
    data.value = null
    error.value = detailedErrorMessage(e, t)
  } finally {
    loading.value = false
  }
}
onMounted(load)
/** Fayl testi saqlangach: sahifa (son, tayyorlik) yangilanadi, tahrirlagich qayta ochilmaydi */
async function refresh() {
  try {
    data.value = await examsApi.myBlock(sessionId.value, blockId.value)
    void examAssignments.refresh()
  } catch {
    /* eski ko'rinish qoladi */
  }
}

const progressTone = computed(() =>
  data.value && data.value.block.count >= data.value.block.targetCount ? 'success' : 'warning',
)
const lockText = computed(() =>
  data.value?.block.lockReason ? t(`examTasks.locked.${data.value.block.lockReason}`) : '',
)

async function openPicker() {
  await loadTopics().catch(() => undefined)
  pickerOpen.value = true
}
async function openRandom() {
  await loadTopics().catch(() => undefined)
  randomOpen.value = true
}
// ---- Tasodifiy tanlash qoidalari: sonini o'zgartirish va olib tashlash ----
const editRule = ref<{ id: string; count: string } | null>(null)
async function saveRuleCount() {
  const e = editRule.value
  if (!e) return
  const n = Math.floor(Number(e.count))
  if (!Number.isFinite(n) || n < 1 || n > 200) {
    toast.error(t('errors.codes.VALIDATION_ERROR'))
    return
  }
  busy.value = true
  try {
    await examsApi.updateBlockRule(sessionId.value, blockId.value, e.id, n)
    toast.success(t('examBlocks.myBlock.ruleUpdated'))
    editRule.value = null
    await load()
  } catch (err) {
    toast.error(detailedErrorMessage(err, t))
  } finally {
    busy.value = false
  }
}
async function removeRule(ruleId: string) {
  const ok = await confirm({
    title: t('examBlocks.myBlock.ruleRemoveTitle'),
    message: t('examBlocks.myBlock.ruleRemoveText'),
    confirmText: t('common.delete'),
    variant: 'danger',
  })
  if (!ok) return
  busy.value = true
  try {
    await examsApi.removeBlockRule(sessionId.value, blockId.value, ruleId)
    toast.success(t('examBlocks.myBlock.ruleRemoved'))
    await load()
  } catch (err) {
    toast.error(detailedErrorMessage(err, t))
  } finally {
    busy.value = false
  }
}
async function onPicked(ids: string[]) {
  pickerOpen.value = false
  if (!ids.length) return
  busy.value = true
  try {
    const r = await examsApi.addToBlock(sessionId.value, blockId.value, ids)
    toast.success(t('examBlocks.myBlock.added', { n: r.added }))
    await load()
  } catch (e) {
    toast.error(detailedErrorMessage(e, t))
  } finally {
    busy.value = false
  }
}
async function removeQ(qid: string) {
  const ok = await confirm({
    title: t('examBlocks.myBlock.removeTitle'),
    message: t('examBlocks.myBlock.removeText'),
    confirmText: t('common.delete'),
    variant: 'danger',
  })
  if (!ok) return
  busy.value = true
  try {
    await examsApi.removeFromBlock(sessionId.value, blockId.value, qid)
    await load()
  } catch (e) {
    toast.error(detailedErrorMessage(e, t))
  } finally {
    busy.value = false
  }
}
const isComposer = computed(() => data.value?.role === 'composer')
/** "Tayyor" belgisi: o'qituvchi muddatgacha qaytara oladi; tuzuvchi qo'ygan belgini faqat tuzuvchi qaytaradi */
const isReady = computed(() => data.value?.block.status === 'ready')
/** "Fayl + kalit" bloki (§22): savollar banki o'rniga fayl testi tahrirlanadi */
const isFile = computed(() => data.value?.block.content === 'file')
/** Usulni almashtirish (savollar banki <-> fayl+kalit): tahrir ochiq bo'lganda; boshqa usul mazmuni o'chmaydi */
async function switchMode(to: 'bank' | 'file') {
  const d = data.value
  if (!d || busy.value) return
  const from = d.block.content === 'file' ? 'file' : 'bank'
  if (to === from) return
  if (d.block.hasBank || d.block.hasFile || d.block.count > 0) {
    const ok = await confirm({
      title: t('fileTest.switchTitle'),
      message: t(to === 'file' ? 'fileTest.switchToFile' : 'fileTest.switchToBank'),
      confirmText: t('fileTest.switchConfirm'),
    })
    if (!ok) return
  }
  busy.value = true
  try {
    await examsApi.setBlockContent(sessionId.value, blockId.value, { content: to, from })
    toast.success(t('fileTest.switched'))
    await load()
  } catch (e) {
    toast.error(detailedErrorMessage(e, t))
    await load()
  } finally {
    busy.value = false
  }
}
const fileEditor = ref<InstanceType<typeof FileTestEditor> | null>(null)
async function toggleReady() {
  if (!data.value) return
  busy.value = true
  try {
    // Saqlanmagan fayl testi bilan "tayyor" bo'lmaydi: avval saqlanadi (server to'liqlikni tekshiradi)
    if (isFile.value && !isReady.value && fileEditor.value?.dirty) await fileEditor.value.save()
    await examsApi.markBlockReady(sessionId.value, blockId.value, !isReady.value)
    toast.success(
      t(
        isComposer.value
          ? isReady.value
            ? 'examBlocks.myBlock.composerUnapproved'
            : 'examBlocks.myBlock.composerApproved'
          : isReady.value
            ? 'examBlocks.myBlock.readyOff'
            : 'examBlocks.myBlock.readyOn',
      ),
    )
    await load()
  } catch (e) {
    toast.error(detailedErrorMessage(e, t))
  } finally {
    busy.value = false
  }
}
const query = () => ({ blockSession: sessionId.value, block: blockId.value })
const writeNew = () => void router.push({ name: 'exam-question-create', query: query() })
const importInto = (kind: 'word' | 'excel') =>
  void router.push({ name: 'exam-question-import', query: { ...query(), kind } })

type Tab = 'paste' | 'ocr' | 'word' | 'excel' | 'bank' | 'single'
const TABS: { key: Tab; icon: typeof FileText }[] = [
  { key: 'paste', icon: TypeOutline },
  { key: 'ocr', icon: ScanText },
  { key: 'word', icon: FileText },
  { key: 'excel', icon: FileSpreadsheet },
  { key: 'bank', icon: Library },
  { key: 'single', icon: PenLine },
]
const tab = ref<Tab>('paste')
const status = computed(() =>
  data.value
    ? taskStatus({ ...data.value.block, blockStatus: data.value.block.status })
    : 'collecting',
)
const leftText = computed(() => {
  const l = deadlineLeft(data.value?.exam.contribDeadline)
  if (l.kind === 'overdue') return t('examTasks.overdue')
  if (l.kind === 'soon') return t('examTasks.soon')
  if (l.kind === 'hours') return t('examTasks.hoursLeft', { n: l.n })
  if (l.kind === 'days') return t('examTasks.daysLeft', { n: l.n })
  return ''
})
const deadlineOverdue = computed(
  () => deadlineLeft(data.value?.exam.contribDeadline).kind === 'overdue',
)
const taskTopics = computed(() => topics.value.map((x) => ({ id: x.id, name: x.label })))

/** Sarlavhadagi "ogohlantirishlar": faqat mavjud ma'lumotdan (yangi so'rov yo'q) */
interface Warn {
  tone: 'warn' | 'bad'
  text: string
  sub?: string
}
const fileWarnings = ref<Warn[]>([])
const showChecks = ref(false)
const headerEl = ref<HTMLElement | null>(null)
const canEdit = computed(() => !!data.value && !data.value.block.locked)
const bankWarnings = computed<Warn[]>(() => {
  const d = data.value
  if (!d) return []
  const w: Warn[] = []
  const { count, targetCount } = d.block
  if (count < targetCount)
    w.push({
      tone: 'warn',
      text: t('examBlocks.myBlock.warnShort', { n: count, target: targetCount }),
    })
  for (const r of d.rules) {
    if (r.poolSize !== undefined && r.poolSize < r.count)
      w.push({
        tone: 'warn',
        text: t('examBlocks.myBlock.warnRulePool'),
        sub: t('examBlocks.myBlock.warnRuleNeed', { n: r.count, have: r.poolSize }),
      })
  }
  const missing = d.questions.filter((q) => q.missing).length
  if (missing) w.push({ tone: 'bad', text: t('examBlocks.myBlock.warnMissing', { n: missing }) })
  return w
})
const warnings = computed<Warn[]>(() => {
  if (!canEdit.value) return []
  return isFile.value ? fileWarnings.value : bankWarnings.value
})
const readyLabel = computed(() =>
  isComposer.value
    ? isReady.value
      ? t('examBlocks.myBlock.composerUnapprove')
      : t('examBlocks.myBlock.composerApprove')
    : isReady.value
      ? t('examBlocks.myBlock.undoReady')
      : t('examBlocks.myBlock.markReady'),
)
const progressPct = computed(() => {
  const b = data.value?.block
  return b && b.targetCount > 0 ? Math.min(100, Math.round((b.count / b.targetCount) * 100)) : 0
})
function openChecks() {
  showChecks.value = !showChecks.value
  headerEl.value?.scrollIntoView?.({ block: 'start' })
}
async function onPasted() {
  await load()
}
onMounted(() => void loadTopics().catch(() => undefined))
</script>

<template>
  <NeedsSchool v-if="needsSchool" />
  <div v-else-if="loading" class="mx-auto max-w-[1600px] space-y-3" aria-busy="true">
    <RouterLink
      :to="{ name: 'exam-tasks' }"
      class="inline-flex items-center gap-1.5 text-sm text-fg-muted hover:text-fg"
    >
      <ArrowLeft class="h-4 w-4" aria-hidden="true" />
      {{ t('examTasks.backToTasks') }}
    </RouterLink>
    <Skeleton class="h-24 w-full" />
    <Skeleton class="h-48 w-full" />
  </div>
  <div v-else-if="error || !data" class="card mx-auto max-w-5xl">
    <EmptyState :title="t('errors.loadFailed')" :description="error">
      <BaseButton variant="secondary" @click="load">{{ t('common.retry') }}</BaseButton>
    </EmptyState>
  </div>

  <div v-else class="mx-auto max-w-[1600px]">
    <!-- Ixcham sarlavha kartasi: sarlavha, chiplar, usul almashtirgich, ogohlantirishlar, asosiy tugma -->
    <header ref="headerEl" class="card mb-3 p-3">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
        <RouterLink
          :to="
            isComposer
              ? { name: 'exam-session', params: { id: sessionId } }
              : { name: 'exam-tasks' }
          "
          class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-fg hover:bg-surface-muted"
          :aria-label="isComposer ? t('examBlocks.myBlock.backToExam') : t('examTasks.backToTasks')"
          :title="isComposer ? t('examBlocks.myBlock.backToExam') : t('examTasks.backToTasks')"
          data-testid="myblock-back"
        >
          <ArrowLeft class="h-4 w-4" aria-hidden="true" />
          <span class="sr-only">
            {{ isComposer ? t('examBlocks.myBlock.backToExam') : t('examTasks.backToTasks') }}
          </span>
        </RouterLink>

        <div class="min-w-0 flex-1 basis-56">
          <h1 class="truncate text-lg font-semibold text-fg">
            <span data-testid="myblock-title">
              {{
                t('examTasks.pageTitle', { subject: data.block.subjectName ?? data.block.title })
              }}
            </span>
            <span class="font-normal text-fg-muted">
              ·
              <span data-testid="myblock-exam">{{ data.exam.title }}</span>
            </span>
          </h1>
          <div class="mt-0.5 flex flex-wrap items-center gap-2 text-sm" data-testid="myblock-info">
            <span class="text-fg-muted">{{ data.block.subjectName }}</span>
            <span class="inline-flex items-center gap-1">
              <BaseBadge :tone="progressTone" data-testid="myblock-progress">
                {{ data.block.count }}/{{ data.block.targetCount }}
              </BaseBadge>
              <span class="text-xs text-fg-muted">{{ t('examBlocks.myBlock.questionsUnit') }}</span>
            </span>
            <span
              class="inline-flex items-center gap-1 text-fg-muted"
              data-testid="myblock-deadline"
            >
              <Calendar class="h-3.5 w-3.5" aria-hidden="true" />
              {{ data.exam.contribDeadline ? fmtDateTime(data.exam.contribDeadline) : '—' }}
            </span>
            <BaseBadge
              v-if="leftText"
              :tone="deadlineOverdue ? 'danger' : 'warning'"
              data-testid="myblock-left"
            >
              <Clock v-if="!deadlineOverdue" class="h-3 w-3" aria-hidden="true" />
              {{ leftText }}
            </BaseBadge>
            <span data-testid="myblock-status">
              <BaseBadge
                :tone="
                  status === 'collecting'
                    ? 'warning'
                    : status === 'readonly'
                      ? 'neutral'
                      : 'success'
                "
                :data-testid="isReady ? 'myblock-ready-badge' : undefined"
              >
                <Lock v-if="status === 'readonly'" class="h-3 w-3" aria-hidden="true" />
                <Check v-else-if="status !== 'collecting'" class="h-3 w-3" aria-hidden="true" />
                {{ t(`examTasks.status.${status}`) }}
              </BaseBadge>
            </span>
          </div>
        </div>

        <div
          v-if="!data.block.locked"
          class="order-last inline-flex w-full rounded-lg border border-border bg-surface-muted p-0.5 md:order-none md:w-auto"
          role="radiogroup"
          :aria-label="t('fileTest.modeTitle')"
          data-testid="myblock-mode"
        >
          <button
            v-for="m in ['bank', 'file'] as const"
            :key="m"
            type="button"
            role="radio"
            :aria-checked="(isFile ? 'file' : 'bank') === m"
            :disabled="busy"
            class="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium disabled:opacity-60"
            :class="
              (isFile ? 'file' : 'bank') === m
                ? 'bg-surface text-fg shadow-sm'
                : 'text-fg-muted hover:text-fg'
            "
            :data-testid="`mode-${m}`"
            @click="switchMode(m)"
          >
            <Library v-if="m === 'bank'" class="h-4 w-4" aria-hidden="true" />
            <FileUp v-else class="h-4 w-4" aria-hidden="true" />
            {{ t(m === 'bank' ? 'fileTest.modeBankShort' : 'fileTest.modeFile') }}
          </button>
        </div>

        <div v-if="canEdit" class="hidden items-center gap-3 lg:flex">
          <button
            v-if="warnings.length"
            type="button"
            class="inline-flex items-center gap-1 text-sm text-warning hover:underline"
            :aria-expanded="showChecks"
            data-testid="myblock-warnings-btn"
            @click="showChecks = !showChecks"
          >
            <TriangleAlert class="h-4 w-4" aria-hidden="true" />
            {{ t('examBlocks.myBlock.warningsCount', { n: warnings.length }) }}
          </button>
          <div v-if="data.block.canMarkReady" data-testid="myblock-ready-box">
            <BaseButton
              :variant="isReady ? 'secondary' : 'primary'"
              :loading="busy"
              data-testid="myblock-ready"
              @click="toggleReady"
            >
              <Undo2 v-if="isReady" class="h-4 w-4" aria-hidden="true" />
              <Check v-else class="h-4 w-4" aria-hidden="true" />
              {{ readyLabel }}
            </BaseButton>
          </div>
        </div>
      </div>

      <ul
        v-if="showChecks && warnings.length"
        class="mt-3 space-y-2 border-t border-border pt-3 text-sm"
        data-testid="myblock-checks"
      >
        <li v-for="(w, i) in warnings" :key="i" class="flex items-start gap-2">
          <TriangleAlert
            class="mt-0.5 h-4 w-4 shrink-0"
            :class="w.tone === 'bad' ? 'text-danger' : 'text-warning'"
            aria-hidden="true"
          />
          <span class="min-w-0">
            <span class="text-fg">{{ w.text }}</span>
            <span v-if="w.sub" class="block text-xs text-fg-muted">{{ w.sub }}</span>
          </span>
        </li>
      </ul>
    </header>

    <p
      v-if="data.block.locked"
      class="mb-3 flex items-start gap-2 rounded-xl border border-warning bg-warning-soft px-4 py-3 text-sm text-warning"
      data-testid="myblock-locked"
    >
      <Lock class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{{ lockText }}</span>
    </p>

    <FileTestEditor
      v-if="isFile"
      ref="fileEditor"
      :session-id="sessionId"
      :block-id="blockId"
      @changed="refresh"
      @state="fileWarnings = $event"
    />

    <!-- Bank rejimi: usullar | tanlangan usul paneli | savollar ro'yxati -->
    <div
      v-else
      class="grid grid-cols-1 gap-3 lg:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-[220px_minmax(0,1fr)_minmax(0,1fr)]"
    >
      <template v-if="!data.block.locked">
        <nav
          class="card min-w-0 p-2 lg:row-span-2 xl:row-span-1"
          :aria-label="t('examBlocks.myBlock.methodTitle')"
        >
          <p
            class="hidden px-2 pb-1 pt-1 text-xs font-medium uppercase tracking-wide text-fg-muted lg:block"
          >
            {{ t('examBlocks.myBlock.methodTitle') }}
          </p>
          <div
            role="tablist"
            aria-orientation="vertical"
            class="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible"
            data-testid="myblock-tabs"
          >
            <button
              v-for="tb in TABS"
              :key="tb.key"
              type="button"
              role="tab"
              :aria-selected="tab === tb.key"
              class="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium"
              :class="
                tab === tb.key
                  ? 'bg-primary-50 text-primary-700 dark:bg-primary-900/40 dark:text-primary-200'
                  : 'text-fg-muted hover:text-fg'
              "
              :data-testid="`tab-${tb.key}`"
              @click="tab = tb.key"
            >
              <component :is="tb.icon" class="h-4 w-4" aria-hidden="true" />
              {{ t(`examTasks.tabs.${tb.key}`) }}
            </button>
          </div>
        </nav>

        <section class="card min-w-0 space-y-3 p-3" data-testid="myblock-actions">
          <h2 class="text-sm font-semibold text-fg">{{ t(`examTasks.tabs.${tab}`) }}</h2>
          <PasteQuestions
            v-if="tab === 'paste'"
            mode="block"
            :session-id="sessionId"
            :block-id="blockId"
            :topics="taskTopics"
            :exam-title="data.exam.title"
            @committed="onPasted"
          />
          <OcrQuestions
            v-else-if="tab === 'ocr'"
            mode="block"
            :session-id="sessionId"
            :block-id="blockId"
            :topics="taskTopics"
            :exam-title="data.exam.title"
            @committed="onPasted"
          />
          <div v-else class="space-y-3" :data-testid="`tab-panel-${tab}`">
            <p class="text-sm text-fg-muted">{{ t(`examTasks.tabHelp.${tab}`) }}</p>
            <div class="flex flex-wrap gap-2">
              <BaseButton
                v-if="tab === 'word'"
                variant="secondary"
                data-testid="myblock-import-word"
                @click="importInto('word')"
              >
                <FileText class="h-4 w-4" aria-hidden="true" /> {{ t('examTasks.chooseWord') }}
              </BaseButton>
              <BaseButton
                v-else-if="tab === 'excel'"
                variant="secondary"
                data-testid="myblock-import-excel"
                @click="importInto('excel')"
              >
                <FileSpreadsheet class="h-4 w-4" aria-hidden="true" />
                {{ t('examTasks.chooseExcel') }}
              </BaseButton>
              <BaseButton
                v-else-if="tab === 'bank'"
                variant="secondary"
                :loading="busy"
                data-testid="myblock-pick"
                @click="openPicker"
              >
                <Library class="h-4 w-4" aria-hidden="true" /> {{ t('examTasks.pickBank') }}
              </BaseButton>
              <BaseButton
                v-if="tab === 'bank'"
                variant="secondary"
                data-testid="myblock-random"
                @click="openRandom"
              >
                <Shuffle class="h-4 w-4" aria-hidden="true" /> {{ t('randomPick.open') }}
              </BaseButton>
              <BaseButton v-else variant="secondary" data-testid="myblock-write" @click="writeNew">
                <PenLine class="h-4 w-4" aria-hidden="true" /> {{ t('examTasks.writeOne') }}
              </BaseButton>
            </div>
          </div>
        </section>
      </template>

      <section
        class="card min-w-0 p-3"
        :class="
          data.block.locked ? 'lg:col-span-2 xl:col-span-3' : 'lg:col-start-2 xl:col-start-auto'
        "
        data-testid="myblock-questions"
      >
        <header class="mb-1 flex flex-wrap items-center gap-2">
          <h2 class="text-sm font-semibold text-fg">
            {{ t('examTasks.questionsTitle', { n: data.questions.length }) }}
          </h2>
          <BaseBadge :tone="progressTone">
            {{ data.block.count }}/{{ data.block.targetCount }}
          </BaseBadge>
        </header>
        <div
          class="h-2 overflow-hidden rounded-full bg-surface-muted"
          role="progressbar"
          aria-valuemin="0"
          :aria-valuemax="data.block.targetCount"
          :aria-valuenow="data.block.count"
        >
          <div
            class="h-full rounded-full"
            :class="progressTone === 'success' ? 'bg-success' : 'bg-warning'"
            :style="{ width: `${progressPct}%` }"
          />
        </div>
        <p v-if="data.questions.length === 0" class="mt-3 text-sm text-fg-muted">
          {{ t('examBlocks.myBlock.empty') }}
        </p>
        <ul v-else class="mt-2 divide-y divide-border text-sm">
          <li
            v-for="(q, i) in data.questions"
            :key="q.id"
            class="flex items-center gap-3 py-2"
            :data-testid="`myblock-q-${i}`"
          >
            <span class="w-6 text-right text-fg-muted">{{ i + 1 }}</span>
            <span class="min-w-0 flex-1 truncate" :class="q.missing ? 'text-danger' : 'text-fg'">
              {{ q.missing ? t('examBlocks.myBlock.missing') : q.preview || '—' }}
            </span>
            <span v-if="q.type" class="hidden text-xs text-fg-muted sm:inline">
              {{ t(`exams.types.${q.type}`) }}
            </span>
            <BaseBadge v-if="q.source === 'composer'" tone="primary">
              {{ t('examBlocks.myBlock.byComposer') }}
            </BaseBadge>
            <span v-else class="hidden text-xs text-fg-muted sm:inline">{{ q.addedByName }}</span>
            <BaseButton
              v-if="q.canRemove"
              variant="ghost"
              size="sm"
              :aria-label="t('examBlocks.removeQuestion')"
              :title="t('examBlocks.removeQuestion')"
              :data-testid="`myblock-remove-${i}`"
              @click="removeQ(q.id)"
            >
              <Trash2 class="h-4 w-4 text-danger" aria-hidden="true" />
            </BaseButton>
          </li>
        </ul>
        <ul v-if="data.rules.length" class="mt-2 space-y-2 text-sm" data-testid="myblock-rules">
          <li
            v-for="(r, i) in data.rules"
            :key="r.ruleId ?? `w${i}`"
            class="flex flex-wrap items-center gap-2 rounded-lg border p-3 text-fg-muted"
            :class="
              r.poolSize !== undefined && r.poolSize < r.count
                ? 'border-warning bg-warning-soft/50'
                : 'border-border'
            "
            :data-testid="`myblock-rule-${i}`"
          >
            <Shuffle class="h-4 w-4 shrink-0" aria-hidden="true" />
            <span class="min-w-0 flex-1 break-words text-fg" data-testid="rule-text">
              {{ ruleLabel(t, r) }}
            </span>
            <span v-if="r.poolSize !== undefined" class="text-xs" data-testid="rule-pool">
              {{ t('examBlocks.myBlock.randomRulePool', { n: r.poolSize }) }}
            </span>
            <template v-if="r.ruleId && r.canRemove">
              <template v-if="editRule?.id === r.ruleId">
                <input
                  v-model="editRule.count"
                  type="number"
                  min="1"
                  max="200"
                  class="w-20 rounded-lg border border-border bg-surface px-2 py-1 text-sm text-fg"
                  :aria-label="t('examBlocks.myBlock.ruleCount')"
                  data-testid="rule-count-input"
                />
                <BaseButton
                  size="sm"
                  :loading="busy"
                  data-testid="rule-count-save"
                  @click="saveRuleCount"
                >
                  {{ t('examBlocks.myBlock.ruleSave') }}
                </BaseButton>
              </template>
              <BaseButton
                v-else
                variant="ghost"
                size="sm"
                :aria-label="t('examBlocks.myBlock.ruleEdit')"
                :title="t('examBlocks.myBlock.ruleEdit')"
                data-testid="rule-edit"
                @click="editRule = { id: r.ruleId, count: String(r.count) }"
              >
                <Pencil class="h-4 w-4" aria-hidden="true" />
              </BaseButton>
              <BaseButton
                variant="ghost"
                size="sm"
                :aria-label="t('examBlocks.removeQuestion')"
                :title="t('examBlocks.removeQuestion')"
                data-testid="rule-remove"
                @click="removeRule(r.ruleId)"
              >
                <Trash2 class="h-4 w-4 text-danger" aria-hidden="true" />
              </BaseButton>
            </template>
            <p
              v-if="r.poolSize !== undefined && r.poolSize < r.count"
              class="w-full text-xs text-warning"
              data-testid="rule-warning"
            >
              {{ t('examBlocks.myBlock.ruleNotEnough', { n: r.count, have: r.poolSize }) }}
            </p>
          </li>
        </ul>
      </section>
    </div>

    <!-- Telefon: pastda yopishqoq qator -->
    <div
      v-if="canEdit && (warnings.length || data.block.canMarkReady)"
      class="sticky bottom-0 z-10 -mx-4 mt-3 flex items-center gap-2 border-t border-border bg-surface px-4 py-2 sm:-mx-6 sm:px-6 lg:hidden"
      data-testid="myblock-mobilebar"
    >
      <button
        v-if="warnings.length"
        type="button"
        class="inline-flex min-w-0 flex-1 items-center gap-1 text-left text-sm text-warning"
        :aria-expanded="showChecks"
        @click="openChecks"
      >
        <TriangleAlert class="h-4 w-4 shrink-0" aria-hidden="true" />
        <span class="truncate">
          {{ t('examBlocks.myBlock.warningsCount', { n: warnings.length }) }}
        </span>
      </button>
      <span v-else class="flex-1" />
      <BaseButton
        v-if="data.block.canMarkReady"
        :variant="isReady ? 'secondary' : 'primary'"
        :loading="busy"
        data-testid="myblock-ready-mobile"
        @click="toggleReady"
      >
        <Undo2 v-if="isReady" class="h-4 w-4" aria-hidden="true" />
        <Check v-else class="h-4 w-4" aria-hidden="true" />
        {{ readyLabel }}
      </BaseButton>
    </div>

    <RandomPickModal
      :open="randomOpen"
      :session-id="sessionId"
      :block-id="blockId"
      :topics="taskTopics"
      @close="randomOpen = false"
      @changed="load"
    />
    <QuestionPickerModal
      :open="pickerOpen"
      :topics="topics"
      :selected="[]"
      @close="pickerOpen = false"
      @confirm="onPicked"
    />
  </div>
</template>
