import { ref } from 'vue'
import { financeApi } from '@/api/finance.api'
import { saveBlob } from '@/api/download'

/**
 * Shartnoma PDF (blob, autentifikatsiya bilan) ni yangi oynada ochadi; popup bloklansa yuklab oladi.
 * Oyna bosish paytida DARHOL ochiladi (async dan keyin ochilsa brauzer bloklaydi) — useReceiptPrint kabi.
 */
export function useContractPdf() {
  const busy = ref(false)

  async function open(contractId: string, number: string | null = null): Promise<void> {
    if (busy.value) return
    busy.value = true
    const win = typeof window !== 'undefined' ? window.open('', '_blank') : null
    try {
      const blob = await financeApi.contractPdf(contractId)
      const url = URL.createObjectURL(blob)
      if (win) {
        win.location.href = url
        setTimeout(() => URL.revokeObjectURL(url), 60_000)
      } else {
        saveBlob(blob, `${number ?? 'shartnoma'}.pdf`)
        URL.revokeObjectURL(url)
      }
    } catch (e) {
      win?.close()
      throw e
    } finally {
      busy.value = false
    }
  }

  return { busy, open }
}
