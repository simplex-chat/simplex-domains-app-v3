import { fireEvent, mockFunction, render, screen, userEvent, waitFor } from '@app/test-utils'

import { makeMockIntersectionObserver } from '@root/test/mock/makeMockIntersectionObserver'
import { makeSimplexLink, simplexLinkError } from '@root/test/mock/makeSimplexLink'
import { describe, expect, it, vi } from 'vitest'
import { useAccount } from 'wagmi'

import { useContractAddress } from '@app/hooks/chain/useContractAddress'
import { useSubnameRegistrarApproval } from '@app/hooks/useSubnameRegistrarApproval'
import { useValidateSubnameLabel } from '@app/hooks/useValidateSubnameLabel'

import CreateSubname from './CreateSubname-flow'

vi.mock('wagmi')
vi.mock('@app/hooks/chain/useContractAddress')
vi.mock('@app/hooks/useSubnameRegistrarApproval')
vi.mock('@app/hooks/useValidateSubnameLabel')
vi.mock('@app/hooks/useDebouncedCallback', () => ({
  default: (callback: unknown) => callback,
}))

mockFunction(useAccount).mockReturnValue({ address: '0x89205A3A3b2A69De6Dbf7f01ED13B2108B2c43e7' })
mockFunction(useContractAddress).mockReturnValue('0x123' as any)
mockFunction(useSubnameRegistrarApproval).mockReturnValue({ approved: true })
mockFunction(useValidateSubnameLabel).mockReturnValue({ valid: true, isLoading: false })

makeMockIntersectionObserver()

const contact = makeSimplexLink('a')
const group = makeSimplexLink('g')
const contactError = simplexLinkError('simplex.contact')

describe('CreateSubname', () => {
  it('should refuse a group link in the contact field, and accept a contact address', async () => {
    render(
      <CreateSubname
        data={{ parent: 'test.simplex', isWrapped: false }}
        dispatch={vi.fn()}
        onDismiss={() => {}}
      />,
    )
    fireEvent.change(screen.getByTestId('add-subname-input'), { target: { value: 'shop' } })
    await userEvent.click(screen.getByTestId('create-subname-next'))
    const input = await screen.findByTestId('multi-url-field-simplex.contact-input-0')
    fireEvent.change(input, { target: { value: group } })
    expect(await screen.findByText(contactError)).toBeVisible()
    expect(screen.getByTestId('create-subname-profile-next')).toBeDisabled()
    fireEvent.change(input, { target: { value: contact } })
    await waitFor(() => expect(screen.queryByText(contactError)).toBeNull())
    expect(screen.getByTestId('create-subname-profile-next')).toBeEnabled()
  })
})
