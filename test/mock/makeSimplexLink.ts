import { SupportedSimplexRecordKey } from '@app/constants/supportedSimplexRecordKeys'

export const SIMPLEX_LINK_KEY = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ'

export const makeSimplexLink = (type: 'a' | 'c' | 'g' | 'r', host = 'smp16.simplex.im') =>
  `https://${host}/${type}#${SIMPLEX_LINK_KEY}`

export const simplexLinkError = (key: SupportedSimplexRecordKey) =>
  `steps.profile.options.groups.simplex.errors.${key}`
