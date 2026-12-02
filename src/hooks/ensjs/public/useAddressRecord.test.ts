import { beforeEach, describe, expect, it, vi } from 'vitest'

import { getAddressRecord } from '@ensdomains/ensjs/public'

import { ConfigWithEns } from '@app/types'

import { getAddressRecordQueryFn } from './useAddressRecord'
import { hasNoOwner } from './useOwner'

vi.mock('@ensdomains/ensjs/public')
vi.mock('./useOwner')

const RECORD = { id: 60, name: 'eth', value: '0x2222222222222222222222222222222222222222' }

const mockGetAddressRecord = vi.mocked(getAddressRecord)
const mockHasNoOwner = vi.mocked(hasNoOwner)
const config = { getClient: () => ({}) } as unknown as ConfigWithEns

const recordOf = (name: string) =>
  getAddressRecordQueryFn(config)({
    queryKey: [{ name }, 1337, undefined, undefined, 'getAddressRecord'],
  } as never)

describe('getAddressRecordQueryFn', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mockGetAddressRecord.mockResolvedValue(RECORD)
  })

  it('returns the address record of a subname that is held', async () => {
    mockHasNoOwner.mockResolvedValue(false)
    expect(await recordOf('shop.alice.testing')).toEqual(RECORD)
    expect(mockHasNoOwner).toHaveBeenCalledWith(config, 'shop.alice.testing', 1337)
  })

  it('returns no address record of a subname that is not held', async () => {
    mockHasNoOwner.mockResolvedValue(true)
    expect(await recordOf('shop.alice.testing')).toBeNull()
    expect(mockGetAddressRecord).not.toHaveBeenCalled()
  })

  it('rethrows a failed read of the owner', async () => {
    mockHasNoOwner.mockRejectedValue(new Error('rpc'))
    await expect(recordOf('shop.alice.testing')).rejects.toThrow('rpc')
  })

  it.each(['alice.testing', 'shop.alice.eth'])(
    'returns the address record of %s without reading its owner',
    async (name) => {
      expect(await recordOf(name)).toEqual(RECORD)
      expect(mockHasNoOwner).not.toHaveBeenCalled()
    },
  )
})
