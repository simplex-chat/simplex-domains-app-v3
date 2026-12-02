import { fireEvent, mockFunction, render, screen, userEvent, waitFor } from '@app/test-utils'

import { makeSimplexLink, simplexLinkError } from '@root/test/mock/makeSimplexLink'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAccount } from 'wagmi'

import { useContractAddress } from '@app/hooks/chain/useContractAddress'
import { useLocalStorage } from '@app/hooks/useLocalStorage'

import { RegistrationReducerDataItem } from '../../types'
import Profile from './Profile'

vi.mock('wagmi')

vi.mock('@app/hooks/chain/useContractAddress')
vi.mock('@app/hooks/useLocalStorage')

const mockUseAccount = mockFunction(useAccount)

const mockUseContractAddress = mockFunction(useContractAddress)
const mockUseLocalStorage = mockFunction(useLocalStorage)

const name = 'test.eth'

const defaultRegistrationData = {
  records: [
    {
      key: 'eth',
      value: '0x89205A3A3b2A69De6Dbf7f01ED13B2108B2c43e7',
      group: 'address',
      type: 'addr',
    },
  ],
  resolverAddress: '0x123',
  clearRecords: true,
} as unknown as RegistrationReducerDataItem

const makeRegistrationData = (overwrites: any = {}): any => {
  return { ...defaultRegistrationData, ...overwrites }
}

const makeExpectedCallbackData = (overwrites: any = {}): any => {
  return {
    ...defaultRegistrationData,
    back: false,
    ...overwrites,
  }
}

mockUseAccount.mockReturnValue({ address: '0x89205A3A3b2A69De6Dbf7f01ED13B2108B2c43e7' })

mockUseContractAddress.mockReturnValue('0x123' as any)
mockUseLocalStorage.mockReturnValue([false, () => {}])

const mockIntersectionObserver = vi.fn().mockReturnValue({
  observe: () => null,
  unobserve: () => null,
  disconnect: () => null,
})
window.IntersectionObserver = mockIntersectionObserver

const mockCallback = vi.fn()

describe('Profile', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should render', () => {
    render(
      <Profile
        name={name}
        registrationData={makeRegistrationData()}
        callback={mockCallback}
        resolverExists
      />,
    )
  })

  it('should call callback when submitted', async () => {
    render(
      <Profile
        name={name}
        registrationData={makeRegistrationData()}
        callback={mockCallback}
        resolverExists
      />,
    )
    await userEvent.click(screen.getByTestId('profile-submit-button'))
    await waitFor(() => expect(mockCallback).toHaveBeenCalledWith(makeExpectedCallbackData()))
  })

  it('should call callback when back is clicked', async () => {
    render(
      <Profile
        name={name}
        registrationData={makeRegistrationData()}
        callback={mockCallback}
        resolverExists
      />,
    )
    await userEvent.click(screen.getByTestId('profile-back-button'))
    await waitFor(() =>
      expect(mockCallback).toHaveBeenCalledWith(makeExpectedCallbackData({ back: true })),
    )
  })

  it('should return callback with clearRecords as false if resolver value is different from public resolver', async () => {
    render(
      <Profile
        name={name}
        registrationData={makeRegistrationData({ resolverAddress: '0x456' })}
        callback={mockCallback}
        resolverExists
      />,
    )
    await userEvent.click(screen.getByTestId('profile-submit-button'))
    await waitFor(() =>
      expect(mockCallback).toHaveBeenCalledWith(
        makeExpectedCallbackData({ resolverAddress: '0x456', clearRecords: false }),
      ),
    )
  })

  it('should return callback with clearRecords set as false if resolverExists is false', async () => {
    render(
      <Profile
        name={name}
        registrationData={makeRegistrationData()}
        callback={mockCallback}
        resolverExists={false}
      />,
    )
    await userEvent.click(screen.getByTestId('profile-submit-button'))
    await waitFor(() =>
      expect(mockCallback).toHaveBeenCalledWith(makeExpectedCallbackData({ clearRecords: false })),
    )
  })

  it('should disable eth record if registrationData.reverseRecord is true', async () => {
    render(
      <Profile
        name={name}
        registrationData={makeRegistrationData({ reverseRecord: true })}
        callback={mockCallback}
        resolverExists
      />,
    )

    const ethRecord = screen.getByTestId('profile-record-input-eth')
    expect(ethRecord.querySelector('input')).toBeDisabled()
    expect(screen.getByTestId('profile-record-input-eth-delete-button')).toBeDisabled()
  })

  it('should prompt user before deleting eth record', async () => {
    render(
      <Profile
        name={name}
        registrationData={makeRegistrationData()}
        callback={mockCallback}
        resolverExists
      />,
    )

    await userEvent.click(screen.getByTestId('profile-record-input-eth-delete-button'))
    await waitFor(() =>
      expect(screen.getByText('steps.profile.confirmations.clearEth.title')).toBeInTheDocument(),
    )

    await userEvent.click(screen.getByTestId('confirmation-dialog-confirm-button'))
    await waitFor(() =>
      expect(screen.queryByText('steps.profile.confirmations.clearEth.title')).toBe(null),
    )

    await userEvent.click(screen.getByTestId('profile-submit-button'))
    await waitFor(() =>
      expect(mockCallback).toHaveBeenCalledWith(makeExpectedCallbackData({ records: [] })),
    )
  })

  it('should prompt user before showing add profile modal', async () => {
    render(
      <Profile
        name={name}
        registrationData={makeRegistrationData()}
        callback={mockCallback}
        resolverExists
      />,
    )
    await userEvent.click(screen.getByTestId('show-add-profile-records-modal-button'))
    await waitFor(() =>
      expect(
        screen.getByText('steps.profile.confirmations.publicNotice.title'),
      ).toBeInTheDocument(),
    )

    screen.getByTestId('show-add-profile-records-modal-button')
    await userEvent.click(screen.getByTestId('confirmation-dialog-confirm-button'))

    await waitFor(() =>
      expect(screen.queryByText('steps.profile.confirmations.publicNotice.title')).toBe(null),
    )

    await waitFor(() => expect(screen.getByText('steps.profile.addProfile')).toBeInTheDocument())
    await userEvent.click(screen.getByTestId('profile-record-option-name'))
    await userEvent.click(screen.getByTestId('add-profile-records-button'))

    await userEvent.click(screen.getByTestId('profile-submit-button'))
    await waitFor(() =>
      expect(mockCallback).toHaveBeenCalledWith(
        makeExpectedCallbackData({
          records: [
            ...defaultRegistrationData.records,
            { key: 'name', value: '', type: 'text', group: 'general' },
          ],
        }),
      ),
    )
  })

  it('should show an error for reserved key on custom avatar field', async () => {
    const overrides = {
      records: [
        {
          key: 'avatar',
          value: 'https://example.com',
          type: 'text',
          group: 'custom',
        },
      ],
    }

    render(
      <Profile
        name={name}
        registrationData={makeRegistrationData(overrides)}
        callback={mockCallback}
        resolverExists
      />,
    )
    await userEvent.click(screen.getByTestId('profile-submit-button'))
    await waitFor(() => expect(mockCallback).not.toHaveBeenCalled())
    expect(screen.getByText('steps.profile.errors.reservedKey')).toBeInTheDocument()
  })

  it('should show an error for reserved key on custom header field', async () => {
    const overrides = {
      records: [
        {
          key: 'header',
          value: 'https://example.com/banner.jpg',
          type: 'text',
          group: 'custom',
        },
      ],
    }

    render(
      <Profile
        name={name}
        registrationData={makeRegistrationData(overrides)}
        callback={mockCallback}
        resolverExists
      />,
    )
    await userEvent.click(screen.getByTestId('profile-submit-button'))
    await waitFor(() => expect(mockCallback).not.toHaveBeenCalled())
    expect(screen.getByText('steps.profile.errors.reservedKey')).toBeInTheDocument()
  })

  describe('SimpleX links', () => {
    const channel = makeSimplexLink('c')
    const group = makeSimplexLink('g')
    const channelError = simplexLinkError('simplex.channel')

    it('should show at once the error of a link of another type from a register link, and keep Next disabled', async () => {
      render(
        <Profile
          name={name}
          registrationData={makeRegistrationData({
            records: [{ key: 'simplex.channel', group: 'simplex', type: 'text', value: group }],
          })}
          callback={mockCallback}
          resolverExists
        />,
      )
      expect(screen.getByTestId('multi-url-field-simplex.channel-input-0')).toHaveValue(group)
      expect(await screen.findByText(channelError)).toBeVisible()
      expect(screen.getByTestId('profile-submit-button')).toBeDisabled()
    })

    it('should refuse a group link typed into the channel field, and pass a channel link on', async () => {
      render(
        <Profile
          name={name}
          registrationData={makeRegistrationData({ records: [] })}
          callback={mockCallback}
          resolverExists
        />,
      )
      const input = screen.getByTestId('multi-url-field-simplex.channel-input-0')
      fireEvent.change(input, { target: { value: group } })
      expect(await screen.findByText(channelError)).toBeVisible()
      expect(screen.getByTestId('profile-submit-button')).toBeDisabled()
      fireEvent.change(input, { target: { value: channel } })
      await waitFor(() => expect(screen.getByTestId('profile-submit-button')).toBeEnabled())
      await userEvent.click(screen.getByTestId('profile-submit-button'))
      await waitFor(() =>
        expect(mockCallback).toHaveBeenCalledWith(
          makeExpectedCallbackData({
            records: [{ key: 'simplex.channel', group: 'simplex', type: 'text', value: channel }],
          }),
        ),
      )
    })
  })
})
