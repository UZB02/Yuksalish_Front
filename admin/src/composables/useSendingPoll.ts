import { onBeforeUnmount, watch, type Ref } from 'vue'

/**
 * `active` true bo'lguncha har `intervalMs` da `tick` chaqiriladi (oldingi chaqiruv tugamaguncha
 * yangisi boshlanmaydi). `active` false bo'lishi yoki komponent yo'qolishi bilan to'xtaydi.
 */
export function useSendingPoll(active: Ref<boolean>, tick: () => Promise<void>, intervalMs = 5000) {
  let timer: ReturnType<typeof setInterval> | null = null
  let busy = false

  function stop() {
    if (timer) clearInterval(timer)
    timer = null
  }

  function start() {
    if (timer) return
    timer = setInterval(async () => {
      if (busy) return
      busy = true
      try {
        await tick()
      } finally {
        busy = false
      }
    }, intervalMs)
  }

  watch(
    active,
    (on) => {
      if (on) start()
      else stop()
    },
    { immediate: true },
  )
  onBeforeUnmount(stop)
  return { stop }
}
