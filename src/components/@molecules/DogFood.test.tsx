import { mockFunction, render, screen, userEvent, waitFor } from '@app/test-utils'

import { useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAccount, useChainId } from 'wagmi'

import { useAddressRecord } from '@app/hooks/ensjs/public/useAddressRecord'
import { createQueryKey } from '@app/hooks/useQueryOptions'

import { DogFood } from './DogFood'

vi.mock('@app/hooks/ensjs/public/useAddressRecord')
vi.mock('@app/hooks/useDebouncedCallback', () => ({ default: (callback: unknown) => callback }))
vi.mock('./TransactionDialogManager/DisplayItems', () => ({ DisplayItems: () => null }))

const ADDRESS = '0x2222222222222222222222222222222222222222'
const RECORD = { id: 60, name: 'eth', value: ADDRESS }
const NO_RECORD = 'ENS Name has no address record'
const SOFT_HYPHEN = String.fromCharCode(0xad)

const mockUseAddressRecord = mockFunction(useAddressRecord)

const Form = ({ readName }: { readName?: string }) => {
  const form = useForm({ mode: 'onChange', defaultValues: { dogfoodRaw: '', address: '' } })
  const queryClient = useQueryClient()
  const chainId = useChainId()
  const { address } = useAccount()
  if (readName)
    queryClient.setQueryData(
      createQueryKey({
        chainId: chainId as 1,
        address,
        queryDependencyType: 'standard',
        functionName: 'getAddressRecord',
        params: { name: readName },
      }),
      RECORD,
    )
  return (
    <>
      <DogFood {...(form as object as Parameters<typeof DogFood>[0])} />
      <span data-testid="address">{form.watch('address')}</span>
    </>
  )
}

const addressOf = async (name: string, state: object, readName?: string) => {
  mockUseAddressRecord.mockReturnValue({
    data: RECORD,
    isCachedData: false,
    isError: false,
    ...state,
  } as never)
  render(<Form readName={readName} />)
  await userEvent.type(screen.getByTestId('dogfood'), name)
  return screen.getByTestId('address').textContent
}

describe('DogFood', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('takes the address of a name', async () => {
    expect(await addressOf('resolver.alice.testing', {})).toBe(ADDRESS)
  })

  it.each([{ data: null }, { isCachedData: true }, { isError: true }])(
    'takes no address with %o',
    async (state) => {
      expect(await addressOf('resolver.alice.testing', state)).toBe('')
    },
  )

  it.each([
    { input: 'Shop.Alice.testing', name: 'shop.alice.testing', enabled: true },
    { input: `sho${SOFT_HYPHEN}p.alice.testing`, name: 'shop.alice.testing', enabled: true },
    { input: 'shop.alice.testing.', name: '', enabled: false },
  ])('asks for the address of the normalised name of $input', async ({ input, ...params }) => {
    await addressOf(input, {})
    expect(mockUseAddressRecord).toHaveBeenLastCalledWith(params)
  })

  it('accepts a name whose normalised name has an address', async () => {
    await addressOf(`sho${SOFT_HYPHEN}p.alice.testing`, {}, 'shop.alice.testing')
    await waitFor(() => expect(screen.queryByText(NO_RECORD)).toBeNull())
  })

  it('refuses a name that has no address', async () => {
    await addressOf('shop.alice.testing', {})
    expect(await screen.findByText(NO_RECORD)).toBeInTheDocument()
  })
})
