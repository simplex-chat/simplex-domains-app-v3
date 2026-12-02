import { Address, namehash, zeroAddress } from 'viem'
import { readContract } from 'viem/actions'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { getOwner } from '@ensdomains/ensjs/public'

import { ConfigWithEns } from '@app/types'

import { getOwnerQueryFn, hasNoOwner } from './useOwner'

vi.mock('viem/actions')
vi.mock('@ensdomains/ensjs/public')
vi.mock('@app/constants/chains', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getSnrcAddresses: () => ({ SubnameRegistrar: SUBNAME_REGISTRAR.toLowerCase() }),
}))

const SUBNAME_REGISTRAR = '0xAbcdEF1111111111111111111111111111111111'
const HOLDER = '0x2222222222222222222222222222222222222222'
const PREVIOUS_HOLDER = '0x3333333333333333333333333333333333333333'

const mockGetOwner = vi.mocked(getOwner)
const mockReadContract = vi.mocked(readContract)
const config = { getClient: () => ({}) } as unknown as ConfigWithEns

const registryOwners = (owners: Record<string, Address>) =>
  mockGetOwner.mockImplementation((async (
    _: unknown,
    { name, contract }: { name: string; contract?: 'registry' },
  ) =>
    owners[name] || contract
      ? { owner: owners[name] ?? zeroAddress, ownershipLevel: 'registry' }
      : null) as never)

const ownerOf = (name: string, contract?: 'registry') =>
  getOwnerQueryFn(config)({
    queryKey: [{ name, contract }, 1337, undefined, undefined, 'getOwner'],
  } as never)

const registryOwner = (owner: Address) => ({ owner, ownershipLevel: 'registry' })

describe('getOwnerQueryFn', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it("returns the name's holder for a subname of the subname registrar", async () => {
    registryOwners({ 'shop.alice.testing': SUBNAME_REGISTRAR })
    mockReadContract.mockResolvedValue(HOLDER)
    expect(await ownerOf('shop.alice.testing')).toEqual(registryOwner(HOLDER))
    expect(mockReadContract).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        functionName: 'ownerOf',
        args: [BigInt(namehash('shop.alice.testing'))],
      }),
    )
  })

  it('returns no owner for a subname that the subname registrar holds for nobody', async () => {
    registryOwners({ 'shop.alice.testing': SUBNAME_REGISTRAR })
    mockReadContract.mockResolvedValue(zeroAddress)
    expect(await ownerOf('shop.alice.testing')).toBeNull()
  })

  it('rethrows a failed read instead of reporting no owner', async () => {
    registryOwners({ 'shop.alice.testing': SUBNAME_REGISTRAR })
    mockReadContract.mockRejectedValue(new Error('rpc'))
    await expect(ownerOf('shop.alice.testing')).rejects.toThrow('rpc')
  })

  it("returns the owner of a registry subnode that the name's holder owns", async () => {
    registryOwners({ 'shop.alice.testing': HOLDER, 'alice.testing': HOLDER })
    expect(await ownerOf('shop.alice.testing')).toEqual(registryOwner(HOLDER))
  })

  it('returns no owner for a registry subnode of a previous holder', async () => {
    registryOwners({ 'shop.alice.testing': PREVIOUS_HOLDER, 'alice.testing': HOLDER })
    expect(await ownerOf('shop.alice.testing')).toBeNull()
    registryOwners({ 'a.b.alice.testing': PREVIOUS_HOLDER, 'alice.testing': HOLDER })
    expect(await ownerOf('a.b.alice.testing')).toBeNull()
  })

  it("rethrows a failed read of the name's holder instead of reporting no owner", async () => {
    registryOwners({ 'shop.alice.testing': HOLDER })
    mockGetOwner.mockResolvedValueOnce(registryOwner(HOLDER) as never)
    mockGetOwner.mockRejectedValueOnce(new Error('rpc'))
    await expect(ownerOf('shop.alice.testing')).rejects.toThrow('rpc')

    mockGetOwner.mockResolvedValueOnce(registryOwner(HOLDER) as never)
    mockGetOwner.mockResolvedValueOnce(null)
    await expect(ownerOf('shop.alice.testing')).rejects.toThrow('registry owner is required')
  })

  it('returns the registry owner when the registry is asked', async () => {
    registryOwners({ 'shop.alice.testing': SUBNAME_REGISTRAR })
    expect(await ownerOf('shop.alice.testing', 'registry')).toEqual(
      registryOwner(SUBNAME_REGISTRAR),
    )
    expect(mockReadContract).not.toHaveBeenCalled()
  })

  it('returns the owner of a name, of a missing subname and of another TLD as read', async () => {
    registryOwners({ 'alice.testing': HOLDER, 'shop.alice.eth': PREVIOUS_HOLDER })
    expect(await ownerOf('alice.testing')).toEqual(registryOwner(HOLDER))
    expect(await ownerOf('shop.alice.testing')).toBeNull()
    expect(await ownerOf('shop.alice.eth')).toEqual(registryOwner(PREVIOUS_HOLDER))
    expect(mockReadContract).not.toHaveBeenCalled()
  })
})

describe('hasNoOwner', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it.each([
    { owner: HOLDER, unowned: false },
    { owner: PREVIOUS_HOLDER, unowned: true },
  ])('is $unowned for a subname with the registry owner $owner', async ({ owner, unowned }) => {
    registryOwners({ 'shop.alice.testing': owner, 'alice.testing': HOLDER })
    expect(await hasNoOwner(config, 'shop.alice.testing', 1337)).toBe(unowned)
  })

  it('is true when the owner was not answered', async () => {
    mockGetOwner.mockResolvedValue({ ownershipLevel: 'registry' } as never)
    expect(await hasNoOwner(config, 'shop.alice.testing', 1337)).toBe(true)
  })

  it('rethrows a failed read of the owner', async () => {
    mockGetOwner.mockRejectedValue(new Error('rpc'))
    await expect(hasNoOwner(config, 'shop.alice.testing', 1337)).rejects.toThrow('rpc')
  })
})
