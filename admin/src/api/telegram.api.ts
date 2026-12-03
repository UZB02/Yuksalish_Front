import { deleteData, getData, sendData } from './http'
import type {
  BackupConfig,
  BackupDelivery,
  BackupLinkInfo,
  TelegramConfig,
  TelegramLinkInfo,
  TelegramMe,
} from './types'

// Zaxira boti DTO'sida `source` yo'q: umumiy ulanish komponenti uchun null qilib beramiz
const withSource = (c: BackupConfig): BackupConfig => ({ ...c, source: c.source ?? null })
const BACKUP = '/telegram/backup'

export const telegramApi = {
  getConfig: () => getData<TelegramConfig>('/telegram/config'),
  updateConfig: (payload: { token?: string; enabled?: boolean }) =>
    sendData<TelegramConfig>('put', '/telegram/config', payload),
  deleteConfig: () => deleteData<TelegramConfig>('/telegram/config'),
  /** Ota-onalar boti (faqat superadmin): xodim botidan alohida token */
  getParentsConfig: () => getData<TelegramConfig>('/telegram/parents-config'),
  updateParentsConfig: (payload: { token?: string; enabled?: boolean }) =>
    sendData<TelegramConfig>('put', '/telegram/parents-config', payload),
  deleteParentsConfig: () => deleteData<TelegramConfig>('/telegram/parents-config'),
  /** Zaxira boti (faqat superadmin) */
  getBackupConfig: () => getData<BackupConfig>(`${BACKUP}/config`).then(withSource),
  updateBackupConfig: (payload: {
    token?: string
    enabled?: boolean
    publicKey?: string
    sendTime?: string
  }) => sendData<BackupConfig>('put', `${BACKUP}/config`, payload).then(withSource),
  deleteBackupConfig: () => deleteData<BackupConfig>(`${BACKUP}/config`).then(withSource),
  createBackupLink: () => sendData<BackupLinkInfo>('post', `${BACKUP}/link`),
  removeBackupRecipient: (userId: string) =>
    deleteData<{ removed: boolean }>(`${BACKUP}/recipients/${userId}`),
  getBackupDeliveries: () => getData<BackupDelivery[]>(`${BACKUP}/deliveries`),
  sendBackupNow: () =>
    sendData<{ deliveryId: string; status: string }>('post', `${BACKUP}/send-now`),
  me: () => getData<TelegramMe>('/telegram/me'),
  createLink: () => sendData<TelegramLinkInfo>('post', '/telegram/me/link'),
  unlink: () => deleteData<TelegramMe>('/telegram/me/link'),
}
