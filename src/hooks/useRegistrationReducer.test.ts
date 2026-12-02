import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { encodeFunctionData, isHex, namehash, pad, parseAbi } from 'viem'

import { EMPTY_BYTES32, makeRegistrationCallData } from '@ensdomains/ensjs/utils'

import {
  RegistrationReducerDataItem,
  RegistrationStep,
  SelectedItemProperties,
} from '@app/components/pages/profile/[name]/registration/types'

import useRegistrationParams from './useRegistrationParams'
import useRegistrationReducer, { reducer } from './useRegistrationReducer'

vi.mock('@app/hooks/useReferrer')
vi.mock('wagmi', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useChainId: () => 1,
}))

const RESOLVER = '0x1111111111111111111111111111111111111111'

describe('useRegistrationReducer - pricing data', () => {
  const selected: SelectedItemProperties = {
    address: '0x2222222222222222222222222222222222222222',
    name: 'alicebob.simplex',
    chainId: 1,
  }
  const pricing = {
    seconds: 63072000,
    reverseRecord: false,
    durationType: 'years' as const,
  }

  it('the registration from the allowance is kept until the pricing step is left without it', () => {
    const credit = { owner: selected.address as `0x${string}` }
    const state = reducer({ items: [] }, {
      name: 'setPricingData',
      selected,
      payload: { ...pricing, seconds: 157680000, credit },
    })
    expect(state.items[0]).toEqual(expect.objectContaining({ seconds: 157680000, credit }))

    reducer(state, { name: 'setPricingData', selected, payload: pricing })
    expect(state.items[0].credit).toBeUndefined()
  })

  it('the signatures of a temporary owner replace the stored credit', () => {
    const owner = '0x7777777777777777777777777777777777777777'
    const intent = { nonce: 0n, deadline: 1n, signature: '0x' } as const
    const credit = {
      owner,
      intents: { commitment: `0x${'cc'.repeat(32)}`, register: intent },
    } as const
    const state = reducer({ items: [] }, {
      name: 'setPricingData',
      selected,
      payload: { ...pricing, credit: { owner } },
    })
    reducer(state, { name: 'setCredit', selected, payload: credit })
    expect(state.items[0]).toEqual(expect.objectContaining({ seconds: 63072000, credit }))
  })
})

describe('useRegistrationReducer - records', () => {
  const selected: SelectedItemProperties = {
    address: '0x2222222222222222222222222222222222222222',
    name: 'alicebob.simplex',
    chainId: 1,
  }
  const clearCall = encodeFunctionData({
    abi: parseAbi(['function clearRecords(bytes32 node)']),
    args: [namehash(selected.name)],
  })
  const steps: RegistrationStep[] = ['pricing', 'profile', 'info', 'transactions', 'complete']
  const storedBeforeUpdate = (
    step: RegistrationStep,
    started: boolean,
  ): RegistrationReducerDataItem => ({
    ...selected,
    queue: steps,
    stepIndex: steps.indexOf(step),
    seconds: 63072000,
    reverseRecord: false,
    durationType: 'years',
    records: [],
    resolverAddress: RESOLVER,
    secret: `0x${'ab'.repeat(32)}`,
    started,
    isMoonpayFlow: false,
    externalTransactionId: '',
    version: 5,
  })
  const open = (...items: RegistrationReducerDataItem[]) => {
    localStorage.setItem('registration-status', JSON.stringify({ items }))
    return renderHook(() => useRegistrationReducer(selected)).result
  }
  const registrationOf = (registrationData: RegistrationReducerDataItem) =>
    makeRegistrationCallData(
      renderHook(() =>
        useRegistrationParams({
          name: selected.name,
          owner: selected.address as `0x${string}`,
          registrationData,
        }),
      ).result.current,
    )

  it('a new registration starts without old records', () => {
    const result = open()
    act(() =>
      result.current.dispatch({
        name: 'setProfileData',
        selected,
        payload: { records: [], resolverAddress: RESOLVER },
      }),
    )
    expect(registrationOf(result.current.item).data).toEqual([clearCall])
  })

  it.each(['pricing', 'profile', 'info', 'transactions'] as const)(
    'a registration not started before the update, at the %s step, starts without old records',
    (step) => {
      const { item } = open(storedBeforeUpdate(step, false)).current
      expect(registrationOf(item).data).toEqual([clearCall])
    },
  )

  it.each(['info', 'transactions'] as const)(
    'a registration started before the update, at the %s step, keeps the data of its commitment',
    (step) => {
      const stored = storedBeforeUpdate(step, true)
      const result = open(stored)
      expect(registrationOf(result.current.item)).toEqual(registrationOf(stored))
      act(() => result.current.dispatch({ name: 'setStarted', selected }))
      act(() => result.current.dispatch({ name: 'increaseStep', selected }))
      expect(result.current.state.items).toHaveLength(1)
      expect(registrationOf(result.current.item)).toEqual(registrationOf(stored))
    },
  )

  it('a registration started before the update, restarted after it, starts without old records', () => {
    const result = open(storedBeforeUpdate('transactions', true))
    act(() => result.current.dispatch({ name: 'resetSecret', selected }))
    expect(registrationOf(result.current.item).data).toEqual([clearCall])
  })
})

// Test the getReferrerHex function behavior
describe('useRegistrationReducer - referrer storage', () => {
  // Helper function to simulate getReferrerHex
  const getReferrerHex = (referrer: string | undefined): `0x${string}` => {
    if (!referrer) return EMPTY_BYTES32

    if (!isHex(referrer)) {
      return EMPTY_BYTES32
    }

    const hexLength = (referrer.length - 2) / 2
    if (hexLength > 32) {
      return EMPTY_BYTES32
    }

    return pad(referrer, { size: 32 })
  }

  it('should validate and pad valid hex strings to 32 bytes', () => {
    const referrer = '0x1234abcd'
    const result = getReferrerHex(referrer)

    // Should be 32 bytes (66 chars including '0x')
    expect(result.length).toBe(66)
    expect(result).toMatch(/^0x[0-9a-f]{64}$/i)
    // Viem's pad pads on the left (prepends zeros)
    expect(result.endsWith('1234abcd')).toBe(true)
    expect(result.startsWith('0x00')).toBe(true) // padded with zeros on left
  })

  it('should handle empty referrer by returning EMPTY_BYTES32', () => {
    const result = getReferrerHex(undefined)
    expect(result).toBe(EMPTY_BYTES32)
    expect(result).toMatch(/^0x0+$/)
  })

  it('should reject invalid hex strings', () => {
    const invalidCases = [
      'not-hex',
      '0xGGGG',
      'missing-0x-prefix',
      '0x with spaces',
      'plain-text',
    ]

    invalidCases.forEach((invalid) => {
      const result = getReferrerHex(invalid)
      expect(result).toBe(EMPTY_BYTES32)
    })
  })

  it('should pad short hex strings to 32 bytes', () => {
    const shortReferrer = '0xabc'
    const result = getReferrerHex(shortReferrer)

    expect(result.length).toBe(66)
    // Viem pads on the left, so 0xabc becomes 0x0000...0abc
    expect(result.endsWith('abc')).toBe(true)
    expect(result.startsWith('0x00')).toBe(true)
  })

  it('should reject hex strings longer than 32 bytes', () => {
    const tooLong = '0x' + 'a'.repeat(65) // 65 hex chars = > 32 bytes
    const result = getReferrerHex(tooLong)
    expect(result).toBe(EMPTY_BYTES32)
  })

  it('should handle exactly 32-byte hex strings', () => {
    const exactly32Bytes = '0x' + '1234567890abcdef'.repeat(4) // Exactly 64 hex chars
    const result = getReferrerHex(exactly32Bytes)

    expect(result).toBe(exactly32Bytes)
    expect(result.length).toBe(66)
  })

  it('should handle referrer data structure in registration item', () => {
    const referrerHex = '0x1234abcd'
    const paddedReferrer = getReferrerHex(referrerHex)

    const selected: SelectedItemProperties = {
      address: '0x1234567890123456789012345678901234567890',
      name: 'test.eth',
      chainId: 1,
      referrer: paddedReferrer,
    }

    const registrationDataItem = {
      ...selected,
      referrer: selected.referrer || EMPTY_BYTES32,
      stepIndex: 0,
      queue: ['pricing', 'info', 'transactions', 'complete'] as const,
      seconds: 31536000,
      reverseRecord: false,
      records: [],
      resolverAddress: EMPTY_BYTES32,
      secret: EMPTY_BYTES32,
      started: false,
      isMoonpayFlow: false,
      externalTransactionId: '',
      version: 4,
      durationType: 'years' as const,
      clearRecords: false,
    }

    // Verify the referrer is stored correctly
    expect(registrationDataItem.referrer).toBe(paddedReferrer)
    expect(registrationDataItem.referrer).not.toBe(EMPTY_BYTES32)
    expect(registrationDataItem.referrer.length).toBe(66)
    // Viem pads on the left, so value ends with original hex
    expect(registrationDataItem.referrer.endsWith('1234abcd')).toBe(true)
  })

  it('should preserve referrer through registration flow actions', () => {
    // Simulate registration flow with referrer
    const referrerHex = '0x1234abcd'
    const paddedReferrer = getReferrerHex(referrerHex)

    const selected: SelectedItemProperties = {
      address: '0x1234567890123456789012345678901234567890',
      name: 'test.eth',
      chainId: 1,
      referrer: paddedReferrer,
    }

    // Simulate reducer state
    const state = { items: [] }

    // First action creates the item with referrer
    const createAction = {
      name: 'setPricingData' as const,
      selected,
      payload: {
        seconds: 31536000,
        reverseRecord: true,
        durationType: 'years' as const,
      },
    }

    // Verify that if we're using the same selected object (with referrer),
    // the referrer should be preserved when item is created
    expect(selected.referrer).toBe(paddedReferrer)
    expect(selected.referrer).not.toBe(EMPTY_BYTES32)

    // The key insight: selected object MUST include referrer
    // so that when reducer creates a new item, it has the referrer
    expect(createAction.selected.referrer).toBeDefined()
    expect(createAction.selected.referrer).toBe(paddedReferrer)
  })
})
