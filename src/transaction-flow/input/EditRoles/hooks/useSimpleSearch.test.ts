import { act, renderHook, waitFor } from '@app/test-utils'

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { getAddressRecord } from '@ensdomains/ensjs/public'

import { hasNoOwner } from '@app/hooks/ensjs/public/useOwner'

import { useSimpleSearch } from './useSimpleSearch'

vi.mock('@ensdomains/ensjs/public')
vi.mock('@app/hooks/ensjs/public/useOwner')
vi.mock('@app/hooks/useDebouncedCallback', () => ({ default: (callback: unknown) => callback }))

const ADDRESS = '0x2222222222222222222222222222222222222222'
const NAME = 'shop.alice.testing'
const FOUND = [{ name: NAME, address: ADDRESS }]

const mockGetAddressRecord = vi.mocked(getAddressRecord)
const mockHasNoOwner = vi.mocked(hasNoOwner)

const search = () => {
  const { result } = renderHook(() => useSimpleSearch())
  return async (query: string) => {
    await act(async () => result.current.mutate(query))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    return result.current.data
  }
}

describe('useSimpleSearch', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mockHasNoOwner.mockResolvedValue(false)
    mockGetAddressRecord.mockResolvedValue({ id: 60, name: 'eth', value: ADDRESS })
  })

  it('finds the address of a subname that is held', async () => {
    expect(await search()(NAME)).toEqual(FOUND)
  })

  it('finds no address of a subname that is not held', async () => {
    mockHasNoOwner.mockResolvedValue(true)
    expect(await search()(NAME)).toEqual([])
  })

  it('finds no address of a subname whose owner could not be read', async () => {
    mockHasNoOwner.mockRejectedValue(new Error('rpc'))
    expect(await search()(NAME)).toEqual([])
  })

  it('reads the owner of a subname again when it is searched again', async () => {
    const resultsOf = search()
    expect(await resultsOf(NAME)).toEqual(FOUND)
    mockHasNoOwner.mockResolvedValue(true)
    await waitFor(async () => expect(await resultsOf(NAME)).toEqual([]))
  })
})
