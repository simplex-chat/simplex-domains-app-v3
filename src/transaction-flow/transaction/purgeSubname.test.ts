import { decodeFunctionData, labelhash, namehash, parseAbi } from 'viem'
import { expect, it, vi } from 'vitest'

import { ClientWithEns, ConnectorClientWithEns } from '@app/types'

import purgeSubname from './purgeSubname'

vi.mock('@app/constants/chains', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getSnrcAddresses: () => ({ SubnameRegistrar: SUBNAME_REGISTRAR }),
}))

const SUBNAME_REGISTRAR = '0x1111111111111111111111111111111111111111'

it('purges a subname by its label hash', async () => {
  const { to, data } = await purgeSubname.transaction({
    client: { chain: { id: 1 } } as unknown as ClientWithEns,
    connectorClient: {} as ConnectorClientWithEns,
    data: { parent: 'alice.simplex', label: 'shop' },
  })
  expect(to).toBe(SUBNAME_REGISTRAR)
  expect(
    decodeFunctionData({
      abi: parseAbi(['function purge(bytes32 parentNode, bytes32[] labelhashes)']),
      data,
    }),
  ).toEqual({ functionName: 'purge', args: [namehash('alice.simplex'), [labelhash('shop')]] })
})
