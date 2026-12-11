import { describe, expect, it } from 'vitest'
import { imageFileName, resolveImageUrl } from './images'

describe('resolveImageUrl', () => {
  const u = '/api/v1/parent/announcements/a1/images/i1?v=thumb&exp=1&sig=p.h'
  it('nisbiy API bazasida URL o`zgarmaydi', () => {
    expect(resolveImageUrl(u, '/api/v1')).toBe(u)
  })
  it('mutlaq API bazasida origin qo`shiladi (yo`l takrorlanmaydi)', () => {
    expect(resolveImageUrl(u, 'https://api.bonly.uz/api/v1')).toBe(`https://api.bonly.uz${u}`)
  })
  it('boshqa domen / protokolga nisbatan URL rad etiladi', () => {
    expect(resolveImageUrl('https://evil.example/x.jpg', '/api/v1')).toBe('')
    expect(resolveImageUrl('//evil.example/x.jpg', '/api/v1')).toBe('')
    expect(resolveImageUrl('javascript:alert(1)', '/api/v1')).toBe('')
    expect(resolveImageUrl('', '/api/v1')).toBe('')
    expect(resolveImageUrl(null, '/api/v1')).toBe('')
  })
})

describe('imageFileName', () => {
  it('xavfsiz fayl nomi', () => {
    expect(imageFileName('Yangi yil bayrami dasturi!', 2)).toBe('yangi-yil-bayrami-dasturi-2.jpg')
    expect(imageFileName('../../etc/passwd', 1)).toBe('etc-passwd-1.jpg')
    expect(imageFileName('A/B\\C:D*E?', 3)).toBe('a-b-c-d-e-3.jpg')
  })
  it('bo`sh sarlavha va uzun sarlavha', () => {
    expect(imageFileName('!!!', 1)).toBe('elon-1.jpg')
    expect(imageFileName('x'.repeat(100), 1).length).toBeLessThanOrEqual(46)
  })
  it('kirill harflari saqlanadi', () => {
    expect(imageFileName('Янги йил', 1)).toBe('янги-йил-1.jpg')
  })
})
