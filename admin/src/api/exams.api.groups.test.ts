import { beforeEach, describe, expect, it, vi } from 'vitest'

const sendData = vi.fn()
const getData = vi.fn()
const deleteData = vi.fn()
vi.mock('./http', () => ({
  getData: (...a: unknown[]) => getData(...a),
  getPage: vi.fn(),
  sendData: (...a: unknown[]) => sendData(...a),
  deleteData: (...a: unknown[]) => deleteData(...a),
  http: {},
}))

import { examsApi } from './exams.api'

beforeEach(() => {
  sendData.mockReset()
  getData.mockReset()
  deleteData.mockReset()
})

describe('savol qo`shish yo`llari tanlangan groupId ni yuboradi (guruhsiz blokda yubormaydi)', () => {
  it('addToBlock: /questions', async () => {
    await examsApi.addToBlock('s', 'b', ['q1'], 'g1')
    expect(sendData).toHaveBeenLastCalledWith('post', '/exams/my-blocks/s/b/questions', {
      questionIds: ['q1'],
      groupId: 'g1',
    })
    await examsApi.addToBlock('s', 'b', ['q1'])
    expect(sendData).toHaveBeenLastCalledWith('post', '/exams/my-blocks/s/b/questions', {
      questionIds: ['q1'],
    })
  })
  it('createInBlock: /questions/new', async () => {
    await examsApi.createInBlock('s', 'b', { type: 'single' }, 'g1')
    expect(sendData).toHaveBeenLastCalledWith('post', '/exams/my-blocks/s/b/questions/new', {
      type: 'single',
      groupId: 'g1',
    })
    await examsApi.createInBlock('s', 'b', { type: 'single' })
    expect(sendData).toHaveBeenLastCalledWith('post', '/exams/my-blocks/s/b/questions/new', {
      type: 'single',
    })
  })
  it('addBlockRule (/rules), blockPasteCommit (/paste/commit), blockImportCommit (/import/:id/commit)', async () => {
    await examsApi.addBlockRule('s', 'b', { difficulty: 1, count: 3, groupId: 'g1' })
    expect(sendData).toHaveBeenLastCalledWith(
      'post',
      '/exams/my-blocks/s/b/rules',
      expect.objectContaining({ groupId: 'g1' }),
    )
    await examsApi.blockPasteCommit('s', 'b', {
      text: 'x',
      difficulty: 2,
      points: 1,
      picks: [],
      exclude: [],
      groupId: 'g1',
    })
    expect(sendData).toHaveBeenLastCalledWith(
      'post',
      '/exams/my-blocks/s/b/paste/commit',
      expect.objectContaining({ groupId: 'g1' }),
    )
    await examsApi.blockImportCommit('s', 'b', 'imp', { exclude: [], overrides: [], groupId: 'g1' })
    expect(sendData).toHaveBeenLastCalledWith(
      'post',
      '/exams/my-blocks/s/b/import/imp/commit',
      expect.objectContaining({ groupId: 'g1' }),
    )
  })
})

describe('guruh marshrutlari: my-blocks va sessions/:id/blocks', () => {
  it('o`qituvchi yo`li (my) va tuzuvchi yo`li (session)', async () => {
    await examsApi.blockGroups('my', 's', 'b')
    expect(getData).toHaveBeenLastCalledWith('/exams/my-blocks/s/b/groups')
    await examsApi.blockGroups('session', 's', 'b')
    expect(getData).toHaveBeenLastCalledWith('/exams/sessions/s/blocks/b/groups')
    await examsApi.blockGroupsSettings('session', 's', 'b', { groupsEqual: false })
    expect(sendData).toHaveBeenLastCalledWith(
      'patch',
      '/exams/sessions/s/blocks/b/groups-settings',
      { groupsEqual: false },
    )
    await examsApi.assignBlockGroups('session', 's', 'b', [{ key: 'k', groupId: null }])
    expect(sendData).toHaveBeenLastCalledWith('put', '/exams/sessions/s/blocks/b/groups/assign', {
      assignments: [{ key: 'k', groupId: null }],
    })
    await examsApi.deleteBlockGroup('my', 's', 'b', 'g')
    expect(deleteData).toHaveBeenLastCalledWith('/exams/my-blocks/s/b/groups/g')
    await examsApi.suggestPreviousGroups('my', 's', 'b')
    expect(getData).toHaveBeenLastCalledWith('/exams/my-blocks/s/b/groups/suggest-previous')
  })
})

describe('setGroupContent: guruh usulini almashtirish', () => {
  it('my va session yo`llari; body content+from', async () => {
    await examsApi.setGroupContent('my', 's', 'b', 'g1', { content: 'file', from: 'bank' })
    expect(sendData).toHaveBeenLastCalledWith('patch', '/exams/my-blocks/s/b/groups/g1/content', {
      content: 'file',
      from: 'bank',
    })
    await examsApi.setGroupContent('session', 's', 'b', 'g1', { content: 'bank', from: 'file' })
    expect(sendData).toHaveBeenLastCalledWith(
      'patch',
      '/exams/sessions/s/blocks/b/groups/g1/content',
      { content: 'bank', from: 'file' },
    )
  })
})
