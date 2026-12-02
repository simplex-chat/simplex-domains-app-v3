import { beforeEach, describe, expect, it, vi } from 'vitest'

import { getResolver } from '@ensdomains/ensjs/public'

import { ConfigWithEns } from '@app/types'

import { hasNoOwner } from './useOwner'
import { getResolverQueryFn } from './useResolver'

vi.mock('@ensdomains/ensjs/public')
vi.mock('./useOwner')

const RESOLVER = '0x2222222222222222222222222222222222222222'

const mockGetResolver = vi.mocked(getResolver)
const mockHasNoOwner = vi.mocked(hasNoOwner)
const config = { getClient: () => ({}) } as unknown as ConfigWithEns

const resolverOf = (name: string) =>
  getResolverQueryFn(config)({
    queryKey: [{ name }, 1337, undefined, undefined, 'getResolver'],
  } as never)

describe('getResolverQueryFn', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mockGetResolver.mockResolvedValue(RESOLVER)
  })

  it('returns the resolver of a subname that is held', async () => {
    mockHasNoOwner.mockResolvedValue(false)
    expect(await resolverOf('shop.alice.testing')).toBe(RESOLVER)
  })

  it('returns no resolver of a subname that is not held', async () => {
    mockHasNoOwner.mockResolvedValue(true)
    expect(await resolverOf('shop.alice.testing')).toBeNull()
    expect(mockGetResolver).not.toHaveBeenCalled()
  })

  it.each(['alice.testing', 'shop.alice.eth', 'eth'])(
    'returns the resolver of %s without reading its owner',
    async (name) => {
      expect(await resolverOf(name)).toBe(RESOLVER)
      expect(mockHasNoOwner).not.toHaveBeenCalled()
    },
  )
})
