import { mockFunction, renderHook } from '@app/test-utils'

import { keccak256, toBytes } from 'viem'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useChainId, useReadContract, useReadContracts } from 'wagmi'

import { useReservedNames, useReservedStatus } from './useReservedStatus'

vi.mock('wagmi')
vi.mock('@app/constants/chains', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getNamePolicyAddress: () => NAME_POLICY,
}))

const NAME_POLICY = '0x4444444444444444444444444444444444444444'

const mockUseChainId = mockFunction(useChainId)
const mockUseReadContract = mockFunction(useReadContract)
const mockUseReadContracts = mockFunction(useReadContracts)

describe('useReservedStatus', () => {
  beforeEach(() => {
    mockUseChainId.mockReturnValue(1337)
    mockUseReadContract.mockReturnValue({ data: undefined, isLoading: false } as never)
  })

  it.each([
    { name: 'brand.simplex', enabled: true },
    { name: 'brand.alice.simplex', enabled: false },
    { name: undefined, enabled: false },
  ])('asks the name policy for $name: $enabled', ({ name, enabled }) => {
    renderHook(() => useReservedStatus({ name }))
    expect(mockUseReadContract).toHaveBeenLastCalledWith(
      expect.objectContaining({ query: expect.objectContaining({ enabled }) }),
    )
  })
})

describe('useReservedNames', () => {
  beforeEach(() => {
    mockUseChainId.mockReturnValue(1337)
  })

  it('returns the names the name policy holds reserved', () => {
    mockUseReadContracts.mockReturnValue({ data: [0, 2], isLoading: false } as never)
    const { result } = renderHook(() =>
      useReservedNames({ names: ['alice.simplex', 'brand.simplex'] }),
    )
    expect(mockUseReadContracts).toHaveBeenCalledWith(
      expect.objectContaining({
        contracts: ['alice', 'brand'].map((label) =>
          expect.objectContaining({
            address: NAME_POLICY,
            functionName: 'reservedNames',
            args: [keccak256(toBytes(label))],
          }),
        ),
      }),
    )
    expect(result.current).toEqual({ reservedNames: ['brand.simplex'], isLoading: false })
  })
})
