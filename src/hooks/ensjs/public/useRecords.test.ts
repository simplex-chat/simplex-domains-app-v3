import { renderHook, waitFor } from '@app/test-utils'

import { Query, useQueryClient } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { getRecords } from '@ensdomains/ensjs/public'

import { createQueryKey, QueryKeyConfig, useQueryOptions } from '@app/hooks/useQueryOptions'
import { ConfigWithEns } from '@app/types'

import { hasNoOwner } from './useOwner'
import {
  getRecordsQueryFn,
  matchGetRecordsQueryKeyWithInternalParams,
  useRecords,
} from './useRecords'

describe('matchGetRecordsQueryKeyWithInternalParams', () => {
  it('matches for basic params', () => {
    const internalParams = {
      functionName: 'getRecords',
      functionParams: {
        name: 'test',
      },
      address: '0x123',
      chainId: 1,
      scopeKey: undefined,
    } as const
    const matchKey = [
      {
        name: 'test',
      },
      1,
      '0x123',
      undefined,
      'getRecords',
    ]
    expect(
      matchGetRecordsQueryKeyWithInternalParams(internalParams)({
        queryKey: matchKey,
      } as unknown as Query),
    ).toBe(true)
  })
  it('matches for basic params with resolver', () => {
    const internalParams = {
      functionName: 'getRecords',
      functionParams: {
        name: 'test',
        resolver: { address: '0x123' },
      },
      address: '0x123',
      chainId: 1,
      scopeKey: undefined,
    } as const
    const matchKey = [
      {
        name: 'test',
        resolver: { address: '0x123' },
      },
      1,
      '0x123',
      undefined,
      'getRecords',
    ]
    expect(
      matchGetRecordsQueryKeyWithInternalParams(internalParams)({
        queryKey: matchKey,
      } as unknown as Query),
    ).toBe(true)
  })
  it('matches for basic params with gatewayUrls', () => {
    const internalParams = {
      functionName: 'getRecords',
      functionParams: {
        name: 'test',
        gatewayUrls: ['test'] as string[],
      },
      address: '0x123',
      chainId: 1,
      scopeKey: undefined,
    } as const
    const matchKey = [
      {
        name: 'test',
        gatewayUrls: ['test'],
      },
      1,
      '0x123',
      undefined,
      'getRecords',
    ]
    expect(
      matchGetRecordsQueryKeyWithInternalParams(internalParams)({
        queryKey: matchKey,
      } as unknown as Query),
    ).toBe(true)
  })
  it('does not match for mismatched params', () => {
    const internalParams = {
      functionName: 'getRecords',
      functionParams: {
        name: 'test',
      },
      address: '0x123',
      chainId: 1,
      scopeKey: undefined,
    } as const
    const matchKey = [
      {
        name: 'test2',
      },
      1,
      '0x123',
      undefined,
      'getRecords',
    ]
    expect(
      matchGetRecordsQueryKeyWithInternalParams(internalParams)({
        queryKey: matchKey,
      } as unknown as Query),
    ).toBe(false)
  })
  it('does not match for mismatched resolver', () => {
    const internalParams = {
      functionName: 'getRecords',
      functionParams: {
        name: 'test',
        resolver: { address: '0x123' },
      },
      address: '0x123',
      chainId: 1,
      scopeKey: undefined,
    } as const
    const matchKey = [
      {
        name: 'test',
        resolver: { address: '0x124' },
      },
      1,
      '0x123',
      undefined,
      'getRecords',
    ]
    expect(
      matchGetRecordsQueryKeyWithInternalParams(internalParams)({
        queryKey: matchKey,
      } as unknown as Query),
    ).toBe(false)
  })
  it('does not match for mismatched gatewayUrls', () => {
    const internalParams = {
      functionName: 'getRecords',
      functionParams: {
        name: 'test',
        gatewayUrls: ['test'] as string[],
      },
      address: '0x123',
      chainId: 1,
      scopeKey: undefined,
    } as const
    const matchKey = [
      {
        name: 'test',
        gatewayUrls: ['test2'],
      },
      1,
      '0x123',
      undefined,
      'getRecords',
    ]
    expect(
      matchGetRecordsQueryKeyWithInternalParams(internalParams)({
        queryKey: matchKey,
      } as unknown as Query),
    ).toBe(false)
  })
})

vi.mock('@app/hooks/useQueryOptions', async (importOriginal) => {
  const original = await importOriginal<object>()
  return {
    ...original,
    useQueryOptions: vi.fn(),
  }
})
vi.mock('@ensdomains/ensjs/public')
vi.mock('./useOwner')

const mockGetRecords = vi.mocked(getRecords)
const mockHasNoOwner = vi.mocked(hasNoOwner)

describe('getRecordsQueryFn', () => {
  const records = {
    texts: [{ key: 'simplex.contact', value: 'https://smp4.simplex.im/a#link' }],
    coins: [{ id: 60, name: 'eth', value: '0x1' }],
    contentHash: { protocolType: 'ipfs', decoded: 'hash' },
    abi: { contentType: 1, decoded: true, abi: {} },
    resolverAddress: '0x2',
  }
  const config = { getClient: vi.fn() } as unknown as ConfigWithEns
  const recordsOf = (name: string) => {
    mockGetRecords.mockResolvedValueOnce(records as never)
    return getRecordsQueryFn(config)({
      queryKey: [{ name }, 1337, undefined, undefined, 'getRecords'],
    } as never)
  }

  afterEach(() => {
    mockGetRecords.mockReset()
    mockHasNoOwner.mockReset()
  })

  it('returns the records of a subname that is held', async () => {
    mockHasNoOwner.mockResolvedValue(false)
    expect(await recordsOf('shop.alice.testing')).toEqual(records)
    expect(mockHasNoOwner).toHaveBeenCalledWith(config, 'shop.alice.testing', 1337)
  })

  it('returns no records and no resolver of a subname that is not held, without a read', async () => {
    mockHasNoOwner.mockResolvedValue(true)
    expect(await recordsOf('shop.alice.testing')).toEqual({
      texts: [],
      coins: [],
      contentHash: null,
      abi: null,
      resolverAddress: '0x0000000000000000000000000000000000000000',
    })
    expect(mockGetRecords).not.toHaveBeenCalled()
  })

  it('reads the owner before the records, and rethrows its failed read', async () => {
    mockHasNoOwner.mockRejectedValue(new Error('rpc'))
    await expect(recordsOf('shop.alice.testing')).rejects.toThrow('rpc')
    expect(mockGetRecords).not.toHaveBeenCalled()
  })

  it.each(['alice.testing', 'shop.alice.eth'])(
    'returns the records of %s without reading its owner',
    async (name) => {
      expect(await recordsOf(name)).toEqual(records)
      expect(mockHasNoOwner).not.toHaveBeenCalled()
    },
  )
})

const mockUseQueryOptions = vi.mocked(useQueryOptions).mockImplementation(
  ({
    params,
    scopeKey,
    functionName,
    queryDependencyType,
    queryFn,
  }: QueryKeyConfig<{}, 'getRecords', 'standard'> & {
    queryFn: (config: ConfigWithEns) => unknown
  }) => {
    return {
      queryKey: createQueryKey({
        chainId: 1,
        address: '0x123',
        params,
        scopeKey,
        functionName,
        queryDependencyType,
      }),
      queryFn: queryFn({ getClient: vi.fn() } as unknown as ConfigWithEns),
    }
  },
)

const coinResult = {
  id: 60,
  name: 'eth',
  value: '0xFe89cc7aBB2C4183683ab71653C4cdc9B02D44b7',
} as const

const getRecordsResultWithCoin = {
  coins: [coinResult],
  resolverAddress: '0x1234',
} as const

const getRecordsResultWithCoinAndText = {
  ...getRecordsResultWithCoin,
  texts: [{ key: 'test', value: 'foo' }],
} as const

describe('useRecords', () => {
  it('returns undefined when no data is available', () => {
    const { result } = renderHook(() => useRecords({ name: 'test' }))
    expect(result.current.data).toBeUndefined()
    expect(result.current.isLoading).toBe(true)
  })
  it('returns fresh data', async () => {
    mockGetRecords.mockResolvedValue(getRecordsResultWithCoin)
    const { result } = renderHook(() =>
      useRecords({ name: 'test', coins: ['eth'], keepPreviousData: true }),
    )
    await waitFor(() => expect(result.current.data).not.toBeUndefined())
    expect(result.current.data).toMatchObject(getRecordsResultWithCoin)
  })
  it('returns previous data when previous query is matching', async () => {
    mockGetRecords.mockResolvedValue(getRecordsResultWithCoin)
    const { result, rerender } = renderHook(
      ({ coins, texts }: { coins: string[]; texts?: string[] } = { coins: ['eth'] }) =>
        useRecords({ name: 'test', coins, texts, keepPreviousData: true }),
    )
    await waitFor(() => expect(result.current.data).not.toBeUndefined())
    mockGetRecords.mockImplementationOnce(async () => {
      await new Promise((resolve) => setTimeout(resolve, 1000))
      return getRecordsResultWithCoinAndText
    })
    vi.useFakeTimers()
    rerender({ coins: ['eth'], texts: ['test'] })
    await waitFor(() => expect(result.current.isPlaceholderData).toBe(true))
    expect(result.current.data).toMatchObject(getRecordsResultWithCoin)
    vi.advanceTimersByTime(1000)
    await waitFor(() => expect(result.current.isPlaceholderData).toBe(false))
    expect(result.current.data).toMatchObject(getRecordsResultWithCoinAndText)
  })
  it('does not return previous data when keepPreviousData is not true', async () => {
    mockGetRecords.mockResolvedValue(getRecordsResultWithCoin)
    const { result, rerender } = renderHook(
      ({ coins, texts }: { coins: string[]; texts?: string[] } = { coins: ['eth'] }) =>
        useRecords({ name: 'test', coins, texts }),
    )
    await waitFor(() => expect(result.current.data).not.toBeUndefined())
    mockGetRecords.mockImplementationOnce(async () => {
      await new Promise((resolve) => setTimeout(resolve, 1000))
      return getRecordsResultWithCoinAndText
    })
    vi.useFakeTimers()
    rerender({ coins: ['eth'], texts: ['test'] })
    expect(result.current.isPlaceholderData).toBe(false)
    expect(result.current.data).toBeUndefined()
    vi.advanceTimersByTime(1000)
    await waitFor(() => expect(result.current.data).not.toBeUndefined())
    expect(result.current.data).toMatchObject(getRecordsResultWithCoinAndText)
  })
  it('returns previous data when matching getRecords cache entry exists', async () => {
    const { result: queryClientHook } = renderHook(() => useQueryClient())
    const queryClient = queryClientHook.current

    queryClient.setQueryData(
      createQueryKey({
        chainId: 1,
        address: '0x123',
        params: {
          name: 'test',
          coins: ['eth'],
        },
        scopeKey: undefined,
        functionName: 'getRecords',
        queryDependencyType: 'standard',
      }),
      getRecordsResultWithCoin,
    )

    mockGetRecords.mockImplementationOnce(async () => {
      await new Promise((resolve) => setTimeout(resolve, 1000))
      return getRecordsResultWithCoinAndText
    })
    vi.useFakeTimers()

    const { result } = renderHook(() =>
      useRecords({ name: 'test', coins: ['eth'], texts: ['test'], keepPreviousData: true }),
    )
    await waitFor(() => expect(result.current.isPlaceholderData).toBe(true))
    expect(result.current.data).toMatchObject(getRecordsResultWithCoin)
    vi.advanceTimersByTime(1000)
    await waitFor(() => expect(result.current.isPlaceholderData).toBe(false))
    expect(result.current.data).toMatchObject(getRecordsResultWithCoinAndText)
  })
  it('returns previous data when matching getAddressRecord cache entry exists', async () => {
    const { result: queryClientHook } = renderHook(() => useQueryClient())
    const queryClient = queryClientHook.current

    queryClient.setQueryData(
      createQueryKey({
        chainId: 1,
        address: '0x123',
        params: {
          name: 'test',
        },
        scopeKey: undefined,
        functionName: 'getAddressRecord',
        queryDependencyType: 'standard',
      }),
      coinResult,
    )

    mockGetRecords.mockImplementationOnce(async () => {
      await new Promise((resolve) => setTimeout(resolve, 1000))
      return getRecordsResultWithCoinAndText
    })
    vi.useFakeTimers()

    const { result } = renderHook(() =>
      useRecords({ name: 'test', coins: ['eth'], texts: ['test'], keepPreviousData: true }),
    )
    await waitFor(() => expect(result.current.isPlaceholderData).toBe(true))
    expect(result.current.data).toMatchObject({
      coins: [coinResult],
    })
    vi.advanceTimersByTime(1000)
    await waitFor(() => expect(result.current.isPlaceholderData).toBe(false))
    expect(result.current.data).toMatchObject(getRecordsResultWithCoinAndText)
  })
  it('does not return previous data when previous query is not matching', async () => {
    mockGetRecords.mockResolvedValue(getRecordsResultWithCoin)
    const { result, rerender } = renderHook(
      ({ name, texts }: { name: string; texts?: string[] } = { name: 'test' }) =>
        useRecords({ name, coins: ['eth'], texts, keepPreviousData: true }),
    )
    await waitFor(() => expect(result.current.data).not.toBeUndefined())
    mockGetRecords.mockImplementationOnce(async () => {
      await new Promise((resolve) => setTimeout(resolve, 1000))
      return getRecordsResultWithCoinAndText
    })
    vi.useFakeTimers()
    rerender({ name: 'test1', texts: ['test'] })
    expect(result.current.isPlaceholderData).toBe(false)
    expect(result.current.data).toBeUndefined()
    vi.advanceTimersByTime(1000)
    await waitFor(() => expect(result.current.data).not.toBeUndefined())
    expect(result.current.data).toMatchObject(getRecordsResultWithCoinAndText)
  })
  it('does not return previous data when mismatching getRecords cache entry exists', async () => {
    const { result: queryClientHook } = renderHook(() => useQueryClient())
    const queryClient = queryClientHook.current

    queryClient.setQueryData(
      createQueryKey({
        chainId: 1,
        address: '0x123',
        params: {
          name: 'test',
          coins: ['eth'],
        },
        scopeKey: undefined,
        functionName: 'getRecords',
        queryDependencyType: 'standard',
      }),
      getRecordsResultWithCoin,
    )

    mockGetRecords.mockImplementationOnce(async () => {
      await new Promise((resolve) => setTimeout(resolve, 1000))
      return getRecordsResultWithCoinAndText
    })
    vi.useFakeTimers()

    const { result } = renderHook(() =>
      useRecords({ name: 'test1', coins: ['eth'], texts: ['test'], keepPreviousData: true }),
    )
    expect(result.current.isPlaceholderData).toBe(false)
    expect(result.current.data).toBeUndefined()
    vi.advanceTimersByTime(1000)
    await waitFor(() => expect(result.current.data).not.toBeUndefined())
    expect(result.current.data).toMatchObject(getRecordsResultWithCoinAndText)
  })
  it('does not return previous data when mismatching getAddressRecord cache entry exists', async () => {
    const { result: queryClientHook } = renderHook(() => useQueryClient())
    const queryClient = queryClientHook.current

    queryClient.setQueryData(
      createQueryKey({
        chainId: 1,
        address: '0x123',
        params: {
          name: 'test',
        },
        scopeKey: undefined,
        functionName: 'getAddressRecord',
        queryDependencyType: 'standard',
      }),
      coinResult,
    )

    mockGetRecords.mockImplementationOnce(async () => {
      await new Promise((resolve) => setTimeout(resolve, 1000))
      return getRecordsResultWithCoinAndText
    })
    vi.useFakeTimers()

    const { result } = renderHook(() =>
      useRecords({ name: 'test1', coins: ['eth'], texts: ['test'], keepPreviousData: true }),
    )
    expect(result.current.isPlaceholderData).toBe(false)
    expect(result.current.data).toBeUndefined()
    vi.advanceTimersByTime(1000)
    await waitFor(() => expect(result.current.data).not.toBeUndefined())
    expect(result.current.data).toMatchObject(getRecordsResultWithCoinAndText)
  })
})
