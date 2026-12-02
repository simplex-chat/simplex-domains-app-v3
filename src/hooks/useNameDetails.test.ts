import { mockFunction, renderHook } from '@app/test-utils'

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useDnsOwner } from './ensjs/dns/useDnsOwner'
import { useBasicName } from './useBasicName'
import { useNameDetails } from './useNameDetails'
import { useProfile } from './useProfile'

vi.mock('./useBasicName')
vi.mock('./useProfile')
vi.mock('./ensjs/dns/useDnsOwner')

const mockUseBasicName = mockFunction(useBasicName)
const mockUseProfile = mockFunction(useProfile)
const mockUseDnsOwner = mockFunction(useDnsOwner)

describe('useNameDetails', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockUseProfile.mockReturnValue({
      data: undefined,
      isLoading: false,
    })
    mockUseDnsOwner.mockReturnValue({
      data: undefined,
      isLoading: false,
    })
  })
  it('should return an error message for an invalid name', () => {
    mockUseBasicName.mockReturnValue({
      isValid: false,
      name: 'invalid',
    })

    const { result } = renderHook(() => useNameDetails({ name: 'invalid' }))
    expect(result.current.error).toEqual(expect.objectContaining({ content: 'errors.invalidName' }))
  })
  it('should not enable useProfile when normalisedName is [root]', () => {
    mockUseBasicName.mockReturnValue({
      isValid: true,
      name: '[root]',
      normalisedName: '[root]',
    })
    renderHook(() => useNameDetails({ name: '[root]' }))
    expect(mockUseProfile).toHaveBeenCalledWith(expect.objectContaining({ enabled: false }))
  })

  it.each([
    { name: 'shop.alice.testing', isError: true, shown: false },
    { name: 'shop.alice.testing', isError: false, shown: true },
    { name: 'alice.testing', isError: true, shown: true },
  ])('should show records of $name ($shown) after a failed read ($isError)', (test) => {
    const records = { texts: [{ key: 'simplex.contact', value: 'link' }] }
    mockUseBasicName.mockReturnValue({ isValid: true, normalisedName: test.name })
    mockUseProfile.mockReturnValue({ data: records, isLoading: false, isError: test.isError })
    const { result } = renderHook(() => useNameDetails({ name: test.name }))
    expect(result.current.profile).toBe(test.shown ? records : undefined)
    expect(result.current.error?.title).toBe(test.shown ? undefined : 'errors.networkError.title')
  })
})
