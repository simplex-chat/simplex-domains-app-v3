import { mockFunction, render, screen, userEvent } from '@app/test-utils'

import { QueryClient, useQueryClient } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAccount } from 'wagmi'

import { useContractAddress } from '@app/hooks/chain/useContractAddress'
import { useOwner } from '@app/hooks/ensjs/public/useOwner'
import { useSubnameRegistrarApproval } from '@app/hooks/useSubnameRegistrarApproval'

import { makeMockIntersectionObserver } from '../../../test/mock/makeMockIntersectionObserver'
import { useValidateSubnameLabel } from '../../hooks/useValidateSubnameLabel'
import CreateSubname from './CreateSubname-flow'

const HOLDER = '0x2222222222222222222222222222222222222222'
const PREVIOUS_HOLDER = '0x3333333333333333333333333333333333333333'
const SUBNAME_REGISTRAR = '0xAbcdEF1111111111111111111111111111111111'
const ZERO = '0x0000000000000000000000000000000000000000'
const PARENT = 'alice.testing'
const NAME = `shop.${PARENT}`

vi.mock('wagmi')
vi.mock('@app/hooks/chain/useContractAddress')
vi.mock('@app/hooks/ensjs/public/useOwner')
vi.mock('@app/hooks/useSubnameRegistrarApproval')
vi.mock('../../hooks/useValidateSubnameLabel')
vi.mock('@app/hooks/useDebouncedCallback', () => ({ default: (callback: unknown) => callback }))
vi.mock(
  '@app/components/pages/profile/[name]/registration/steps/Profile/WrappedAvatarButton',
  () => ({ WrappedAvatarButton: () => null }),
)
vi.mock(
  '@app/components/pages/profile/[name]/registration/steps/Profile/WrappedHeaderButton',
  () => ({ WrappedHeaderButton: () => null }),
)

const mockUseOwner = mockFunction(useOwner)
const mockDispatch = vi.fn()
let queryClient: QueryClient

makeMockIntersectionObserver()

const CaptureQueryClient = () => {
  queryClient = useQueryClient()
  return null
}

const registryOwner = (owner: string, state: object = {}) =>
  mockUseOwner.mockReturnValue({
    data: { owner, ownershipLevel: 'registry' },
    isLoading: false,
    isError: false,
    isCachedData: false,
    ...state,
  } as never)

const enterLabel = async () => {
  render(
    <>
      <CaptureQueryClient />
      <CreateSubname
        data={{ parent: PARENT, isWrapped: false }}
        dispatch={mockDispatch}
        onDismiss={() => {}}
      />
    </>,
  )
  await userEvent.type(screen.getByTestId('add-subname-input'), 'shop')
  await userEvent.click(screen.getByTestId('create-subname-next'))
  return screen.getByTestId('create-subname-profile-next')
}

const create = { name: 'createSubname', data: { label: 'shop', parent: PARENT } }
const purge = { name: 'purgeSubname', data: { label: 'shop', parent: PARENT } }

describe('CreateSubname', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockFunction(useAccount).mockReturnValue({ address: HOLDER })
    mockFunction(useContractAddress).mockReturnValue(
      '0x1111111111111111111111111111111111111111' as never,
    )
    mockFunction(useValidateSubnameLabel).mockReturnValue({ valid: true, isLoading: false })
    mockFunction(useSubnameRegistrarApproval).mockReturnValue({
      approved: true,
      subnameRegistrar: SUBNAME_REGISTRAR.toLowerCase() as `0x${string}`,
      ready: true,
    })
    registryOwner(ZERO)
  })

  it.each([
    { owner: ZERO, payload: [create] },
    { owner: PREVIOUS_HOLDER, payload: [create] },
    { owner: SUBNAME_REGISTRAR, payload: [purge, create] },
  ])('sends $payload.length transactions for the registry owner $owner', async (test) => {
    registryOwner(test.owner)
    await userEvent.click(await enterLabel())
    expect(mockDispatch).toHaveBeenCalledWith({ name: 'setTransactions', payload: test.payload })
  })

  it('asks for the approval before the purge', async () => {
    mockFunction(useSubnameRegistrarApproval).mockReturnValue({
      approved: false,
      subnameRegistrar: SUBNAME_REGISTRAR,
      ready: true,
    })
    registryOwner(SUBNAME_REGISTRAR)
    await userEvent.click(await enterLabel())
    expect(mockDispatch).toHaveBeenCalledWith({
      name: 'setTransactions',
      payload: [{ name: 'approveSubnameRegistrar', data: { parent: PARENT } }, purge, create],
    })
  })

  it.each([ZERO, PREVIOUS_HOLDER, SUBNAME_REGISTRAR])(
    'removes the cached data of the subname with the registry owner %s',
    async (owner) => {
      registryOwner(owner)
      const next = await enterLabel()
      queryClient.setQueryData([{ name: NAME }, 1], 'records')
      queryClient.setQueryData([{ name: PARENT }, 1], 'records')
      await userEvent.click(next)
      expect(queryClient.getQueryData([{ name: NAME }, 1])).toBeUndefined()
      expect(queryClient.getQueryData([{ name: PARENT }, 1])).toBe('records')
    },
  )

  it.each([{ isLoading: true }, { isCachedData: true }, { isError: true }])(
    'waits for the registry owner: %o',
    async (state) => {
      registryOwner(ZERO, state)
      expect(await enterLabel()).toBeDisabled()
    },
  )
})
