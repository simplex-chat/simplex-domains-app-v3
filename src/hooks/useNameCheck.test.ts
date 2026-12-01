import { act, renderHook, waitFor } from '@app/test-utils'

import { onlineManager } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useQuery } from '@app/utils/query/useQuery'

import { isNameUnavailable, useNameCheck } from './useNameCheck'

vi.mock('@app/utils/query/useQuery', async (importOriginal) => {
  const original = await importOriginal<{ useQuery: typeof useQuery }>()
  return { ...original, useQuery: vi.fn(original.useQuery) }
})

const SERVICE = 'https://service.test'
const FIVE_MINUTES = 5 * 60_000

const mockFetch = vi.fn()
const answer = (body: unknown, status = 200) =>
  mockFetch.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }))

let nameCount = 0
const newName = () => {
  nameCount += 1
  return `name${nameCount}.simplex`
}

beforeEach(() => {
  mockFetch.mockReset()
  vi.stubGlobal('fetch', mockFetch)
  vi.stubEnv('NEXT_PUBLIC_NAMES_SERVICE_URL', SERVICE)
})

afterEach(() => {
  onlineManager.setOnline(true)
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('isNameUnavailable', () => {
  it('should ask the service for the label of the name, in a request without a preflight', async () => {
    answer({ unavailable: true })
    expect(await isNameUnavailable('alicebakery.simplex')).toBe(true)
    expect(mockFetch).toHaveBeenCalledOnce()
    const [url, request] = mockFetch.mock.calls[0]
    expect(url).toBe(`${SERVICE}/api/name/check`)
    expect(request).toMatchObject({
      method: 'POST',
      body: '{"label":"alicebakery"}',
      redirect: 'error',
    })
    expect(request.headers).toBeUndefined()
  })

  it('should end a request without an answer after 10 seconds', async () => {
    vi.useFakeTimers()
    mockFetch.mockImplementationOnce(
      (_, { signal }: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(new Error('aborted')))
        }),
    )
    const ended = vi.fn()
    isNameUnavailable(newName()).catch(ended)
    await vi.advanceTimersByTimeAsync(9_999)
    expect(ended).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(ended).toHaveBeenCalledOnce()
  })

  it('should ask about an unavailable name each time', async () => {
    const name = newName()
    answer({ unavailable: true })
    expect(await isNameUnavailable(name)).toBe(true)
    answer({ unavailable: false })
    expect(await isNameUnavailable(name)).toBe(false)
    expect(mockFetch).toHaveBeenCalledTimes(2)
  })

  it('should keep the answer that a name is available for 5 minutes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const name = newName()
    answer({ unavailable: false })
    expect(await isNameUnavailable(name)).toBe(false)
    vi.setSystemTime(Date.now() + FIVE_MINUTES - 1)
    expect(await isNameUnavailable(name)).toBe(false)
    expect(mockFetch).toHaveBeenCalledOnce()
    vi.setSystemTime(Date.now() + 1)
    answer({ unavailable: true })
    expect(await isNameUnavailable(name)).toBe(true)
    expect(mockFetch).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['a status other than 200', () => answer({ unavailable: false }, 429)],
    ['an answer without a Boolean', () => answer({ unavailable: 'no' })],
    ['an answer that is not an object', () => answer(null)],
    [
      'an answer that is not JSON',
      () => mockFetch.mockResolvedValueOnce(new Response('<html></html>')),
    ],
    ['a failed request', () => mockFetch.mockRejectedValueOnce(new TypeError('Failed to fetch'))],
  ])('should have no answer from %s, and ask again', async (_, setAnswer) => {
    const name = newName()
    setAnswer()
    await expect(isNameUnavailable(name)).rejects.toThrow()
    answer({ unavailable: false })
    expect(await isNameUnavailable(name)).toBe(false)
  })

  it('should make no request in a build without the service', async () => {
    vi.stubEnv('NEXT_PUBLIC_NAMES_SERVICE_URL', '')
    expect(await isNameUnavailable(newName())).toBe(false)
    expect(mockFetch).not.toHaveBeenCalled()
  })
})

describe('useNameCheck', () => {
  it.each([
    [true, 'unavailable'],
    [false, 'available'],
  ] as const)('should wait for the answer %s, then say %s', async (unavailable, status) => {
    answer({ unavailable })
    const name = newName()
    const { result } = renderHook(() => useNameCheck({ name, enabled: true }))
    expect(result.current.status).toBe('loading')
    await waitFor(() => expect(result.current.status).toBe(status))
  })

  it('should ask once without an answer, and again on retry', async () => {
    mockFetch.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    const name = newName()
    const { result } = renderHook(() => useNameCheck({ name, enabled: true }))
    await waitFor(() => expect(result.current.status).toBe('error'))
    expect(mockFetch).toHaveBeenCalledOnce()
    answer({ unavailable: false })
    act(() => result.current.retry())
    await waitFor(() => expect(result.current.status).toBe('available'))
  })

  it('should make no request until it is enabled', async () => {
    const name = newName()
    const { result, rerender } = renderHook(({ enabled }) => useNameCheck({ name, enabled }), {
      initialProps: { enabled: false },
    })
    expect(mockFetch).not.toHaveBeenCalled()
    expect(result.current.status).toBe('unasked')
    answer({ unavailable: false })
    rerender({ enabled: true })
    await waitFor(() => expect(result.current.status).toBe('available'))
    expect(mockFetch).toHaveBeenCalledOnce()
  })

  it('should wait without an answer while its request is paused', () => {
    onlineManager.setOnline(false)
    const { result } = renderHook(() => useNameCheck({ name: newName(), enabled: true }))
    expect(result.current.status).toBe('loading')
  })

  it('should ask neither again by itself nor on focus, and keep no answer in the cache', () => {
    answer({ unavailable: false })
    renderHook(() => useNameCheck({ name: newName(), enabled: true }))
    expect(useQuery).toHaveBeenLastCalledWith(
      expect.objectContaining({ retry: false, refetchOnWindowFocus: false, gcTime: 0 }),
    )
  })

  it('should ask again every 5 minutes while the name is unavailable', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const name = newName()
    answer({ unavailable: true })
    const { result } = renderHook(() => useNameCheck({ name, enabled: true }))
    await waitFor(() => expect(result.current.status).toBe('unavailable'))
    answer({ unavailable: false })
    const pass = (time: number) =>
      act(async () => {
        await vi.advanceTimersByTimeAsync(time)
      })
    await pass(FIVE_MINUTES)
    await waitFor(() => expect(result.current.status).toBe('available'))
    await pass(2 * FIVE_MINUTES)
    expect(mockFetch).toHaveBeenCalledTimes(2)
  })
})
