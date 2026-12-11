import { describe, expect, it } from 'vitest'
import { ApiError } from '@/api/errors'
import { IMAGE_MAX_BYTES, imageUploadErrorKind, validateImageFile } from './announcementImages'

describe('validateImageFile', () => {
  it('jpg/png/webp qabul qilinadi', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp']) {
      expect(validateImageFile({ name: 'a', type, size: 100 })).toBeNull()
    }
  })
  it('boshqa tur rad etiladi', () => {
    expect(validateImageFile({ name: 'a.pdf', type: 'application/pdf', size: 100 })).toBe('type')
    expect(validateImageFile({ name: 'a.gif', type: 'image/gif', size: 100 })).toBe('type')
  })
  it('MIME bo`sh bo`lsa kengaytma bo`yicha', () => {
    expect(validateImageFile({ name: 'a.JPG', type: '', size: 100 })).toBeNull()
    expect(validateImageFile({ name: 'a.heic', type: '', size: 100 })).toBe('type')
  })
  it('10 MB dan katta rad etiladi, aynan 10 MB mumkin', () => {
    expect(validateImageFile({ name: 'a', type: 'image/png', size: IMAGE_MAX_BYTES })).toBeNull()
    expect(validateImageFile({ name: 'a', type: 'image/png', size: IMAGE_MAX_BYTES + 1 })).toBe(
      'size',
    )
  })
})

describe('imageUploadErrorKind', () => {
  it('status bo`yicha tur', () => {
    const e = (s: number) => new ApiError('INTERNAL', 'x', s)
    expect(imageUploadErrorKind(e(400))).toBe('badFile')
    expect(imageUploadErrorKind(e(429))).toBe('quota')
    expect(imageUploadErrorKind(e(409))).toBe('full')
    expect(imageUploadErrorKind(e(503))).toBe('busy')
    expect(imageUploadErrorKind(e(500))).toBe('other')
    expect(imageUploadErrorKind(new Error('x'))).toBe('other')
  })
})
