import { QueryFunctionContext, queryOptions } from '@tanstack/react-query'

import { CreateQueryKey } from '@app/types'
import { useQuery } from '@app/utils/query/useQuery'

import { useQueryOptions } from './useQueryOptions'

const ANSWER_TIME_LIMIT = 10_000
const ANSWER_KEPT = 5 * 60_000

const availableUntil = new Map<string, number>()

const askNamesService = async (service: string, label: string) => {
  const controller = new AbortController()
  const limit = setTimeout(() => controller.abort(), ANSWER_TIME_LIMIT)
  try {
    const response = await fetch(`${service}/api/name/check`, {
      method: 'POST',
      body: JSON.stringify({ label }),
      redirect: 'error',
      signal: controller.signal,
    })
    if (response.status !== 200) throw new Error(`name check status ${response.status}`)
    const { unavailable } = await response.json()
    if (typeof unavailable !== 'boolean') throw new Error('name check without an answer')
    return unavailable
  } finally {
    clearTimeout(limit)
  }
}

export const isNameUnavailable = async (name: string) => {
  const service = process.env.NEXT_PUBLIC_NAMES_SERVICE_URL
  if (!service) return false
  const label = name.split('.')[0]
  if (Date.now() < (availableUntil.get(label) ?? 0)) return false
  const unavailable = await askNamesService(service, label)
  if (!unavailable) availableUntil.set(label, Date.now() + ANSWER_KEPT)
  return unavailable
}

type NameCheckQueryKey = CreateQueryKey<{ name: string }, 'isNameUnavailable', 'independent'>

const isNameUnavailableQueryFn = ({
  queryKey: [{ name }],
}: QueryFunctionContext<NameCheckQueryKey>) => isNameUnavailable(name)

type NameCheckStatus = 'unasked' | 'loading' | 'error' | 'unavailable' | 'available'

const getNameCheckStatus = ({
  enabled,
  data,
  isFetching,
  isError,
}: {
  enabled: boolean
  data?: boolean
  isFetching: boolean
  isError: boolean
}): NameCheckStatus => {
  if (!enabled) return 'unasked'
  if (isFetching) return 'loading'
  if (isError) return 'error'
  if (data === undefined) return 'loading'
  return data ? 'unavailable' : 'available'
}

export const useNameCheck = ({ name, enabled }: { name: string; enabled: boolean }) => {
  const initialOptions = useQueryOptions({
    params: { name },
    functionName: 'isNameUnavailable',
    queryDependencyType: 'independent',
    queryFn: isNameUnavailableQueryFn,
  })
  const check = useQuery(
    queryOptions({
      queryKey: initialOptions.queryKey,
      queryFn: initialOptions.queryFn,
      enabled,
      retry: false,
      refetchOnWindowFocus: false,
      refetchInterval: ({ state }) => (state.data ? ANSWER_KEPT : false),
      gcTime: 0,
    }),
  )
  return {
    status: getNameCheckStatus({ enabled, ...check }),
    retry: () => {
      check.refetch()
    },
  }
}
