import { ref } from 'vue'
import { financeApi } from '@/api/finance.api'
import { saveBlob } from '@/api/download'

/**
 * Kvitansiya PDF (blob, autentifikatsiya bilan) ni yangi oynada ochadi. Popup bloklangan bo'lsa
 * faylni yuklab oladi. Oyna bosish paytida DARHOL ochiladi (async dan keyin ochilsa brauzer bloklaydi).
 */
export function useReceiptPrint() {
  const printing = ref<string | null>(null)

  async function print(entryId: string, receiptNo: string | null = null): Promise<void> {
    if (printing.value) return
    printing.value = entryId
    const win = typeof window !== 'undefined' ? window.open('', '_blank') : null
    try {
      const blob = await financeApi.receiptPdf(entryId)
      const url = URL.createObjectURL(blob)
      if (win) {
        win.location.href = url
        setTimeout(() => URL.revokeObjectURL(url), 60_000)
      } else {
        saveBlob(blob, `${receiptNo ?? 'kvitansiya'}.pdf`)
        URL.revokeObjectURL(url)
      }
    } catch (e) {
      win?.close()
      throw e
    } finally {
      printing.value = null
    }
  }

  return { printing, print }
}
