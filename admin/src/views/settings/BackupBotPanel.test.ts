import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { ApiError } from '@/api/errors'
import type { BackupConfig, BackupDelivery } from '@/api/types'
import BackupBotPanel from './BackupBotPanel.vue'
import TelegramBotConnection from './TelegramBotConnection.vue'

const api = vi.hoisted(() => ({
  getBackupConfig: vi.fn(),
  updateBackupConfig: vi.fn(),
  deleteBackupConfig: vi.fn(),
  createBackupLink: vi.fn(),
  removeBackupRecipient: vi.fn(),
  getBackupDeliveries: vi.fn(),
  sendBackupNow: vi.fn(),
}))
vi.mock('@/api/telegram.api', () => ({ telegramApi: api }))
const confirmFn = vi.hoisted(() => vi.fn())
vi.mock('@/composables/useConfirm', () => ({ useConfirm: () => ({ confirm: confirmFn }) }))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }))
vi.mock('@/composables/useToast', () => ({ useToast: () => toast }))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const cfg: BackupConfig = {
  configured: true,
  source: null,
  enabled: true,
  tokenLast4: 'x9Zq',
  botUsername: 'backup_bot',
  botName: 'Backup',
  status: 'running',
  lastError: null,
  updatedAt: null,
  publicKey: null,
  sendTime: '03:30',
  recipients: [
    { userId: 'u1', fullName: 'Admin Aliyev', username: 'admin', linkedAt: '2026-12-01T10:00:00Z' },
  ],
  latestFile: {
    name: 'db-2026-12-03.gz',
    size: 5 * 1024 * 1024,
    modifiedAt: '2026-12-03T01:00:00Z',
    ageHours: 5,
    stale: false,
  },
  lastDelivery: null,
}
const delivery: BackupDelivery = {
  id: 'd1',
  fileName: 'db-2026-12-03.gz.age',
  kind: 'manual',
  status: 'sent',
  originalSize: 100,
  encryptedSize: 2048,
  sha256: 'abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789',
  parts: 1,
  recipients: [],
  error: null,
  startedAt: '2026-12-03T02:00:00Z',
  finishedAt: null,
}

async function mountPanel(c: BackupConfig = cfg) {
  api.getBackupDeliveries.mockResolvedValue([delivery])
  const w = mount(BackupBotPanel, { props: { config: c }, global: { plugins: [i18n] } })
  await flushPromises()
  return w
}

beforeEach(() => {
  vi.clearAllMocks()
  setActivePinia(createPinia())
})
afterEach(() => vi.useRealTimers())

describe('Zaxira boti paneli', () => {
  it('token javobda va DOMda yoq, faqat last4 placeholderda', async () => {
    api.getBackupConfig.mockResolvedValue(cfg)
    const w = mount(TelegramBotConnection, {
      props: { kind: 'backup' },
      global: { plugins: [i18n] },
    })
    await flushPromises()
    expect(w.emitted('config')?.[0]?.[0]).toMatchObject({ tokenLast4: 'x9Zq' })
    expect(w.get('input').attributes('placeholder')).toBe('••••••x9Zq')
    expect((w.get('input').element as HTMLInputElement).value).toBe('')
    expect(w.html()).not.toMatch(/\d{6,}:AA/)
    expect(w.find('[data-testid="backup-telegram-connection"]').exists()).toBe(true)
  })

  it('publicKey va sendTime PUT ga ketadi', async () => {
    const w = await mountPanel()
    api.updateBackupConfig.mockResolvedValue({ ...cfg, publicKey: 'age1abc', sendTime: '04:15' })
    await w.get('[data-testid="backup-public-key"]').setValue(' age1abc ')
    await w.get('[data-testid="backup-send-time"]').setValue('04:15')
    await w.get('form').trigger('submit')
    await flushPromises()
    expect(api.updateBackupConfig).toHaveBeenCalledWith({ publicKey: 'age1abc', sendTime: '04:15' })
    expect(toast.success).toHaveBeenCalledWith(uz.backupBot.saved)
  })

  it('kalit xatosi maydonda korinadi', async () => {
    const w = await mountPanel()
    api.updateBackupConfig.mockRejectedValue(
      new ApiError('VALIDATION_ERROR', 'x', 400, [
        { path: 'publicKey', message: 'Kalit yaroqsiz' },
      ]),
    )
    await w.get('[data-testid="backup-public-key"]').setValue('bad')
    await w.get('form').trigger('submit')
    await flushPromises()
    expect(w.get('[role="alert"]').text()).toBe('Kalit yaroqsiz')
  })

  it('eskirgan nusxa qizil ogohlantirish chiqaradi', async () => {
    const stale = { ...cfg, latestFile: { ...cfg.latestFile!, ageHours: 60, stale: true } }
    const w = await mountPanel(stale)
    expect(w.get('[data-testid="backup-stale"]').text()).toContain('60')
    const fresh = await mountPanel()
    expect(fresh.find('[data-testid="backup-stale"]').exists()).toBe(false)
    expect(fresh.get('[data-testid="backup-latest"]').text()).toContain('5.0 MB')
  })

  it('ulash tugmasi url ni yangi oynada ochadi', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    const w = await mountPanel()
    api.createBackupLink.mockResolvedValue({
      code: 'c',
      url: 'https://t.me/backup_bot?start=c',
      expiresAt: '2026-12-03T10:00:00Z',
      botUsername: 'backup_bot',
    })
    await w.get('[data-testid="backup-connect"]').trigger('click')
    await flushPromises()
    expect(open).toHaveBeenCalledWith(
      'https://t.me/backup_bot?start=c',
      '_blank',
      'noopener,noreferrer',
    )
    expect(w.get('[data-testid="backup-link"]').text()).toContain('https://t.me/backup_bot?start=c')
    open.mockRestore()
  })

  it('qabul qiluvchini uzish tasdiqlanadi', async () => {
    const w = await mountPanel()
    confirmFn.mockResolvedValueOnce(false)
    await w.get('[data-testid="backup-unlink"]').trigger('click')
    await flushPromises()
    expect(api.removeBackupRecipient).not.toHaveBeenCalled()
    confirmFn.mockResolvedValueOnce(true)
    api.removeBackupRecipient.mockResolvedValue({ removed: true })
    await w.get('[data-testid="backup-unlink"]').trigger('click')
    await flushPromises()
    expect(api.removeBackupRecipient).toHaveBeenCalledWith('u1')
    expect(w.find('[data-testid="backup-recipient"]').exists()).toBe(false)
  })

  it('send-now: 202 dan keyin tarix yangilanadi', async () => {
    vi.useFakeTimers()
    const w = await mountPanel()
    api.sendBackupNow.mockResolvedValue({ deliveryId: 'd2', status: 'sending' })
    await w.get('[data-testid="backup-send-now"]').trigger('click')
    await flushPromises()
    expect(api.getBackupDeliveries).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(4100)
    expect(api.getBackupDeliveries).toHaveBeenCalledTimes(2)
  })

  it('send-now 429 xabarini korsatadi', async () => {
    const w = await mountPanel()
    api.sendBackupNow.mockRejectedValue(
      new ApiError('RATE_LIMITED', '10 daqiqada bir marta yuborish mumkin', 429),
    )
    await w.get('[data-testid="backup-send-now"]').trigger('click')
    await flushPromises()
    expect(toast.error).toHaveBeenCalledWith('10 daqiqada bir marta yuborish mumkin')
  })

  it('tarix jadvali va sha256 nusxalash', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    const w = await mountPanel()
    await w.get('[data-testid="backup-history-toggle"]').trigger('click')
    const row = w.get('[data-testid="backup-delivery"]')
    expect(row.text()).toContain(uz.backupBot.kind.manual)
    expect(row.text()).toContain(uz.backupBot.status.sent)
    expect(row.get('[data-testid="backup-sha"]').text()).toContain('abcdef01…6789')
    await row.get('[data-testid="backup-sha"]').trigger('click')
    expect(writeText).toHaveBeenCalledWith(delivery.sha256)
  })
})

describe('Yuborish tarixi bloki', () => {
  const mk = (n: number, status: BackupDelivery['status'] = 'sent'): BackupDelivery => ({
    ...delivery,
    id: `h${n}`,
    status,
    error: status === 'failed' ? 'xato' : null,
    startedAt: `2026-12-${String(30 - n).padStart(2, '0')}T02:00:00Z`,
  })
  async function mountWith(list: BackupDelivery[]) {
    api.getBackupDeliveries.mockResolvedValue(list)
    const w = mount(BackupBotPanel, { props: { config: cfg }, global: { plugins: [i18n] } })
    await flushPromises()
    return w
  }
  const rows = (w: Awaited<ReturnType<typeof mountWith>>) =>
    w.findAll('[data-testid="backup-delivery"]')
  const toggle = (w: Awaited<ReturnType<typeof mountWith>>) =>
    w.get('[data-testid="backup-history-toggle"]')

  it('yopiq: jami, oxirgi holat, aria-expanded=false', async () => {
    const w = await mountWith([mk(1, 'failed'), mk(2), mk(3)])
    expect(toggle(w).attributes('aria-expanded')).toBe('false')
    expect(toggle(w).text()).toContain('3 ta')
    expect(toggle(w).text()).toContain(uz.backupBot.status.failed)
    expect(w.get('#backup-history-panel').attributes('style')).toContain('display: none')
    await toggle(w).trigger('click')
    expect(toggle(w).attributes('aria-expanded')).toBe('true')
    expect(w.get('#backup-history-panel').attributes('style') ?? '').not.toContain('display: none')
  })

  it('bo`sh tarix: matn bor, tugma yo`q', async () => {
    const w = await mountWith([])
    expect(w.find('[data-testid="backup-history-toggle"]').exists()).toBe(false)
    expect(w.get('[data-testid="backup-history"]').text()).toContain(uz.backupBot.historyEmpty)
  })

  it('avval 5 ta, "yana" 5 tadan qo`shadi va tugagach yo`qoladi', async () => {
    const w = await mountWith(Array.from({ length: 12 }, (_, i) => mk(i + 1)))
    await toggle(w).trigger('click')
    expect(rows(w)).toHaveLength(5)
    await w.get('[data-testid="backup-history-more"]').trigger('click')
    expect(rows(w)).toHaveLength(10)
    await w.get('[data-testid="backup-history-more"]').trigger('click')
    expect(rows(w)).toHaveLength(12)
    expect(w.find('[data-testid="backup-history-more"]').exists()).toBe(false)
  })

  it('filtr: failed va partial kiradi, hisoblagich 5 ga qaytadi', async () => {
    const list = [
      ...Array.from({ length: 8 }, (_, i) => mk(i + 1, 'failed')),
      mk(9, 'partial'),
      mk(10),
    ]
    const w = await mountWith(list)
    await toggle(w).trigger('click')
    await w.get('[data-testid="backup-history-more"]').trigger('click')
    expect(rows(w)).toHaveLength(10)
    await w.get('[data-testid="backup-filter-errors"]').trigger('click')
    expect(rows(w)).toHaveLength(5)
    await w.get('[data-testid="backup-history-more"]').trigger('click')
    expect(rows(w)).toHaveLength(9)
    await w.get('[data-testid="backup-filter-all"]').trigger('click')
    expect(rows(w)).toHaveLength(5)
  })

  it('filtr natijasi bo`sh bo`lsa "Xato yo`q"', async () => {
    const w = await mountWith([mk(1), mk(2)])
    await toggle(w).trigger('click')
    await w.get('[data-testid="backup-filter-errors"]').trigger('click')
    expect(rows(w)).toHaveLength(0)
    expect(w.get('[data-testid="backup-history-filter-empty"]').text()).toBe(
      uz.backupBot.filter.empty,
    )
  })
})
