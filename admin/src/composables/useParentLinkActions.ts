import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { parentsApi } from '@/api/parents.api'
import type { ParentLinkItem } from '@/api/types'
import { useConfirm } from '@/composables/useConfirm'
import { useToast } from '@/composables/useToast'
import { detailedErrorMessage } from '@/utils/errors'

/**
 * Ota-ona ulanishi amallari (bloklash/ochish/tasdiqlash/o'chirish) — tasdiq oynasi va xabarlar bilan.
 * O'quvchi kartasi va "Ota-onalar" sahifasi uchun umumiy. `onChanged` muvaffaqiyatdan keyin chaqiriladi.
 */
export function useParentLinkActions(onChanged: () => void | Promise<void>) {
  const { t } = useI18n()
  const { confirm } = useConfirm()
  const toast = useToast()
  /** Hozir ishlayotgan ulanish id si (tugmalarni bloklash uchun) */
  const busyId = ref('')

  async function run(link: ParentLinkItem, fn: () => Promise<unknown>, okKey: string) {
    busyId.value = link.id
    try {
      await fn()
      toast.success(t(okKey))
      await onChanged()
    } catch (e) {
      toast.error(detailedErrorMessage(e, t))
    } finally {
      busyId.value = ''
    }
  }

  const names = (link: ParentLinkItem, studentName: string) => ({
    parent: link.parent?.fullName ?? '-',
    student: studentName,
  })

  async function block(link: ParentLinkItem, studentName: string) {
    const ok = await confirm({
      title: t('parents.confirmDialog.blockTitle'),
      message: t('parents.confirmDialog.blockText', names(link, studentName)),
      confirmText: t('parents.confirmDialog.blockConfirm'),
      variant: 'danger',
    })
    if (ok)
      await run(
        link,
        () => parentsApi.updateLink(link.id, { status: 'blocked' }),
        'parents.toasts.blocked',
      )
  }

  async function unblock(link: ParentLinkItem, studentName: string) {
    const ok = await confirm({
      title: t('parents.confirmDialog.unblockTitle'),
      message: t('parents.confirmDialog.unblockText', names(link, studentName)),
      confirmText: t('parents.confirmDialog.unblockConfirm'),
    })
    if (ok)
      await run(
        link,
        () => parentsApi.updateLink(link.id, { status: 'active' }),
        'parents.toasts.unblocked',
      )
  }

  /** pending -> active */
  const approve = (link: ParentLinkItem) =>
    run(
      link,
      () => parentsApi.updateLink(link.id, { status: 'active' }),
      'parents.toasts.confirmed',
    )

  async function remove(link: ParentLinkItem, studentName: string) {
    const ok = await confirm({
      title: t('parents.confirmDialog.removeTitle'),
      message: t('parents.confirmDialog.removeText', names(link, studentName)),
      confirmText: t('parents.confirmDialog.removeConfirm'),
      variant: 'danger',
    })
    if (ok) await run(link, () => parentsApi.removeLink(link.id), 'parents.toasts.removed')
  }

  return { busyId, block, unblock, approve, remove }
}
