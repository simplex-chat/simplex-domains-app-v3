import { SIMPLEX_LINK_SEPARATOR } from '@app/constants/simplex'
import { SupportedSimplexRecordKey } from '@app/constants/supportedSimplexRecordKeys'

export type SimplexLinkType = 'contact' | 'channel' | 'group' | 'relay'

type Scheme = 'simplex' | 'https'

const LINK_TYPES: Partial<Record<string, SimplexLinkType>> = {
  a: 'contact',
  c: 'channel',
  g: 'group',
  r: 'relay',
}

const RECORD_LINK_TYPES: Record<SupportedSimplexRecordKey, SimplexLinkType> = {
  'simplex.contact': 'contact',
  'simplex.channel': 'channel',
}

const SIMPLEX_SCHEME = /^simplex:\/?/
const HTTPS_SCHEME = 'https://'
const SHORT_LINK = /^([aAcCgGrR])\/?#([\w-]+=*)(?:\?([^ \n]*))?$/
const IPV4_HOST = /^(\d+)\.(\d+)\.(\d+)\.\d+/
const IPV6_HOST = /^\[([^\]]+)\]|^[\dA-Fa-f:.]+/
const ONION_HOST = /^[a-z\d]*\.onion/
const DOMAIN_HOST = /^[^:#,;/ \n\r\t[\]\0]+/
const IPV4 = /^((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/
const HEX_GROUP = /^[\dA-Fa-f]{1,4}$/
const BASE64URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const SPARE_BITS = [0, 6, 4, 2]

/**
 * Decode a `simplex.contact` / `simplex.channel` text-record value into an
 * ordered list of SMP server URLs. The on-chain record stores the list as a
 * single string joined by `SIMPLEX_LINK_SEPARATOR` (`;`); clients try the URLs
 * in order, primary first. Whitespace around separators is trimmed and empty
 * entries are dropped so trailing separators, doubled separators, and
 * all-whitespace inputs all yield clean output.
 *
 * Mirrors the split helper in the SNRC REST resolver
 * (`simplexmq/scripts/resolver/snrc-resolve.py`). The two sides MUST stay
 * in lockstep for round-trips through the dApp ↔ resolver ↔ smp-server
 * chain to be lossless.
 */
export const parseSimplexUrls = (value: string | undefined): string[] => {
  if (!value) return []
  return value
    .split(SIMPLEX_LINK_SEPARATOR)
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0)
}

const isBase64url = (text: string) => {
  const match = /^([\w-]+)(=*)$/.exec(text)
  if (!match) return false
  const [, data, padding] = match
  const spare = SPARE_BITS[data.length % 4]
  return (
    spare < 6 &&
    (padding === '' || padding.length === spare / 2) &&
    (BASE64URL.indexOf(data[data.length - 1]) & ((1 << spare) - 1)) === 0
  )
}

const isIpv6 = (text: string) => {
  const parts = text.split('::')
  const groups = parts.map((part) => (part === '' ? [] : part.split(':')))
  const lastPart = groups[groups.length - 1]
  const embeddedIpv4 = lastPart.length > 0 && IPV4.test(lastPart[lastPart.length - 1])
  const allGroups = groups.flat()
  const hexGroups = embeddedIpv4 ? allGroups.slice(0, -1) : allGroups
  const width = hexGroups.length + (embeddedIpv4 ? 2 : 0)
  return (
    parts.length <= 2 &&
    hexGroups.every((group) => HEX_GROUP.test(group)) &&
    (parts.length === 2 ? width < 8 : width === 8)
  )
}

const afterHost = (input: string): string | undefined => {
  const ipv4 = IPV4_HOST.exec(input)
  if (ipv4 && ipv4.slice(1).every((octet) => Number(octet) <= 255))
    return input.slice(ipv4[0].length)
  const ipv6 = IPV6_HOST.exec(input)
  if (ipv6 && isIpv6(ipv6[1] ?? ipv6[0])) return input.slice(ipv6[0].length)
  const onion = ONION_HOST.exec(input)
  if (onion) return input.slice(onion[0].length)
  const domain = DOMAIN_HOST.exec(input)
  if (domain && !domain[0].endsWith('.onion')) return input.slice(domain[0].length)
  return undefined
}

const isHostList = (text: string) =>
  text === '' || text.split(',').every((host) => afterHost(host) === '')

const urlDecode = (text: string) =>
  text.replace(/\+|%([\dA-Fa-f]{2})/g, (_, hex?: string) =>
    hex ? String.fromCharCode(parseInt(hex, 16)) : ' ',
  )

const queryParam = (pair: string): [string, string] => {
  const [name, ...value] = pair.split('=')
  return [urlDecode(name), urlDecode(value.join('='))]
}

const hasServer = (scheme: Scheme, query: string | undefined) => {
  if (query === undefined) return scheme === 'https'
  const params = query.replace(/^\?/, '').split(/[&;]/).map(queryParam)
  const param = (name: string) => params.find(([paramName]) => paramName === name)?.[1]
  const hosts = param('h')
  const port = param('p')
  const keyHash = param('c')
  return (
    (hosts === undefined || isHostList(hosts)) &&
    (scheme === 'https' || !!hosts) &&
    (port === undefined || /^\d+$/.test(port)) &&
    (keyHash === undefined || isBase64url(keyHash))
  )
}

const baseUri = (link: string): { scheme: Scheme; rest: string } | undefined => {
  const simplex = SIMPLEX_SCHEME.exec(link)
  if (simplex) return { scheme: 'simplex', rest: link.slice(simplex[0].length) }
  if (!link.startsWith(HTTPS_SCHEME)) return undefined
  const rest = afterHost(link.slice(HTTPS_SCHEME.length))
  return rest?.startsWith('/') ? { scheme: 'https', rest: rest.slice(1) } : undefined
}

export const simplexLinkType = (link: string): SimplexLinkType | undefined => {
  const uri = baseUri(link)
  if (!uri) return undefined
  const shortLink = SHORT_LINK.exec(uri.rest)
  if (!shortLink) return undefined
  const [, type, key, query] = shortLink
  return isBase64url(key) && hasServer(uri.scheme, query)
    ? LINK_TYPES[type.toLowerCase()]
    : undefined
}

export const acceptsSimplexValue = (
  key: SupportedSimplexRecordKey,
  value: string | undefined,
  heldValue: string | undefined,
) =>
  value === heldValue ||
  parseSimplexUrls(value).every((link) => simplexLinkType(link) === RECORD_LINK_TYPES[key])
