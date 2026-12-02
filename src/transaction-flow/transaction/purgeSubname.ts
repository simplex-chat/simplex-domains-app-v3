import type { TFunction } from 'react-i18next'
import { Address, encodeFunctionData, labelhash, namehash, parseAbi } from 'viem'

import { getSnrcAddresses } from '@app/constants/chains'
import type { Transaction, TransactionDisplayItem, TransactionFunctionParameters } from '@app/types'

type Data = {
  parent: string
  label: string
}

const displayItems = (
  { parent, label }: Data,
  t: TFunction<'translation', undefined>,
): TransactionDisplayItem[] => [
  {
    label: 'subname',
    value: `${label}.${parent}`,
    type: 'subname',
  },
  {
    label: 'action',
    value: t('transaction.description.purgeSubname'),
  },
]

const purgeSnippet = parseAbi(['function purge(bytes32 parentNode, bytes32[] labelhashes)'])

const transaction = async ({ client, data }: TransactionFunctionParameters<Data>) => ({
  to: getSnrcAddresses(client.chain.id).SubnameRegistrar as Address,
  data: encodeFunctionData({
    abi: purgeSnippet,
    functionName: 'purge',
    args: [namehash(data.parent), [labelhash(data.label)]],
  }),
})

export default {
  displayItems,
  transaction,
} satisfies Transaction<Data>
