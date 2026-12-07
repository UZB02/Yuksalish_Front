import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useFinanceAccess } from '@/composables/useFinanceAccess'
import { useToast } from '@/composables/useToast'

export interface RecalcTarget {
  id: string
  number: string
  pending: boolean
}

/**
 * Qayta hisob oynasini boshqarish (Shartnoma sahifasi va O'quvchi kartasi umumiy):
 *  - `review(contract)` — qo'lda ochish ("Ko'rib chiqish");
 *  - `offer(contract, res)` — chegirma/kelishuv/tugatish javobida `needsRecalc=true` bo'lsa:
 *    finance.approve (yoki superadmin) bo'lsa oyna darhol ochiladi, aks holda "kutilmoqda" xabari.
 * Oyna yopilgach (`done`) sahifa ma'lumoti `reload` bilan qayta yuklanadi.
 */
export function useRecalcPrompt(reload: () => unknown) {
  const { t } = useI18n()
  const toast = useToast()
  const access = useFinanceAccess()
  const open = ref(false)
  const target = ref<RecalcTarget | null>(null)

  function review(c: { id: string; number: string; recalcPendingAt?: string | null }) {
    target.value = { id: c.id, number: c.number, pending: !!c.recalcPendingAt }
    open.value = true
  }

  function offer(c: { id: string; number: string }, res: { needsRecalc?: boolean } | undefined) {
    if (!res?.needsRecalc) return
    if (access.canRecalc.value) {
      target.value = { id: c.id, number: c.number, pending: true }
      open.value = true
    } else {
      toast.info(t('finance.recalc.pendingToast'))
    }
  }

  function close() {
    open.value = false
  }

  async function onDone() {
    await reload()
  }

  return { open, target, review, offer, close, onDone }
}
