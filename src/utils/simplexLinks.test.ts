import { makeSimplexLink, SIMPLEX_LINK_KEY as KEY } from '@root/test/mock/makeSimplexLink'
import { describe, expect, it } from 'vitest'

import { acceptsSimplexValue, parseSimplexUrls, simplexLinkType } from './simplexLinks'

const ONION = 'abcdefghijklmnopqrstuvwxyz234567abcdefghijklmnopqrstuvwx.onion'
const CONTACT = makeSimplexLink('a')
const SECOND_CONTACT = makeSimplexLink('a', 'smp17.simplex.im')
const CHANNEL = makeSimplexLink('c')
const GROUP = makeSimplexLink('g')

describe('simplexLinkType', () => {
  it.each([
    ['a contact address', CONTACT, 'contact'],
    ['a channel link', CHANNEL, 'channel'],
    ['a group link', GROUP, 'group'],
    ['a relay link', `https://smp16.simplex.im/r#${KEY}`, 'relay'],
    ['a type in upper case', `https://smp16.simplex.im/A#${KEY}`, 'contact'],
    ['a slash before the key', `https://smp16.simplex.im/c/#${KEY}`, 'channel'],
    ['a simplex: link with its hosts', `simplex:/a#${KEY}?h=smp16.simplex.im`, 'contact'],
    ['a simplex: link without the slash', `simplex:c#${KEY}?h=smp16.simplex.im`, 'channel'],
    [
      'hosts, a port and a key hash',
      `https://smp16.simplex.im/a#${KEY}?h=smp17.simplex.im,${ONION}&p=5223&c=${KEY}`,
      'contact',
    ],
    [
      'hosts with an encoded comma',
      `https://smp16.simplex.im/a#${KEY}?h=smp17.simplex.im%2Csmp18.simplex.im`,
      'contact',
    ],
    ['an IPv6 host in h', `simplex:/a#${KEY}?h=fe80::1`, 'contact'],
    ['a full IPv6 host in h', `simplex:/a#${KEY}?h=2001:db8:0:0:0:0:0:1`, 'contact'],
    ['other parameters', `https://smp16.simplex.im/a#${KEY}?x=1&h=smp17.simplex.im`, 'contact'],
    ['an empty query', `https://smp16.simplex.im/a#${KEY}?`, 'contact'],
    ['an IPv4 host', `https://1.2.3.4/a#${KEY}`, 'contact'],
    ['an IPv6 host', `https://[2001:db8::1]/a#${KEY}`, 'contact'],
    ['an IPv6 host ending in an IPv4 address', `https://[::ffff:1.2.3.4]/a#${KEY}`, 'contact'],
    ['an onion host', `https://${ONION}/a#${KEY}`, 'contact'],
    ['a padded key', `https://smp16.simplex.im/a#${KEY}=`, 'contact'],
  ])('reads the type of %s', (_, link, type) => {
    expect(simplexLinkType(link)).toBe(type)
  })

  it.each([
    ['an invitation link', `https://smp16.simplex.im/i#${KEY}/${KEY}`],
    ['a full connection link', 'https://simplex.chat/contact#/?v=2-7&smp=smp%3A%2F%2Fabc%40host'],
    ['an unknown type', `https://smp16.simplex.im/x#${KEY}`],
    ['a host with a port', `https://smp16.simplex.im:443/a#${KEY}`],
    ['a host that starts as an IPv4 address', `https://1.2.3.4.example.com/a#${KEY}`],
    ['a domain ending in .onion', `https://smp.Example.onion/a#${KEY}`],
    ['an invalid IPv6 address', `https://[2001:db8::1::2]/a#${KEY}`],
    ['an IPv6 address with too few groups', `https://[2001:db8:1]/a#${KEY}`],
    ['a simplex: link without hosts', `simplex:/a#${KEY}`],
    ['a simplex: link with an empty h', `simplex:/a#${KEY}?h=`],
    ['a simplex: link with two slashes', `simplex://a#${KEY}?h=smp16.simplex.im`],
    ['a host with a port in h', `https://smp16.simplex.im/a#${KEY}?h=smp17.simplex.im:5223`],
    ['an h ending in a comma', `https://smp16.simplex.im/a#${KEY}?h=smp17.simplex.im,`],
    ['a plus sign in h', `https://smp16.simplex.im/a#${KEY}?h=smp17.simplex.im+x`],
    ['a port that is not a number', `https://smp16.simplex.im/a#${KEY}?p=x`],
    ['a key hash that is not base64url', `https://smp16.simplex.im/a#${KEY}?c=abcde`],
    ['a key hash with other characters', `https://smp16.simplex.im/a#${KEY}?c=ab!c`],
    ['a key of a length base64url cannot have', `https://smp16.simplex.im/a#${KEY}AB`],
    ['a key with bits beyond its bytes', `https://smp16.simplex.im/a#${KEY.slice(0, -1)}R`],
    ['a key with the wrong padding', `https://smp16.simplex.im/a#${KEY}==`],
    ['a space in the query', `https://smp16.simplex.im/a#${KEY}?h=smp17.simplex.im x`],
    ['text after the key', `https://smp16.simplex.im/a#${KEY}/x`],
    ['http', `http://smp16.simplex.im/a#${KEY}`],
    ['a scheme in upper case', `HTTPS://smp16.simplex.im/a#${KEY}`],
    ['plain text', 'hello'],
    ['an empty text', ''],
  ])('refuses %s', (_, link) => {
    expect(simplexLinkType(link)).toBeUndefined()
  })
})

describe('acceptsSimplexValue', () => {
  it.each([
    ['simplex.contact', CONTACT],
    ['simplex.contact', `${CONTACT};${SECOND_CONTACT}`],
    ['simplex.channel', CHANNEL],
    ['simplex.channel', ''],
    ['simplex.channel', ' ; '],
    ['simplex.channel', undefined],
  ] as const)('accepts in %s the value %s', (key, value) => {
    expect(acceptsSimplexValue(key, value, undefined)).toBe(true)
  })

  it.each([
    ['simplex.contact', CHANNEL],
    ['simplex.contact', GROUP],
    ['simplex.contact', `${CONTACT};${GROUP}`],
    ['simplex.channel', CONTACT],
    ['simplex.channel', GROUP],
    ['simplex.channel', 'https://simplex.chat'],
  ] as const)('refuses in %s the value %s', (key, value) => {
    expect(acceptsSimplexValue(key, value, undefined)).toBe(false)
  })

  it('accepts the value the name holds while it is unchanged, and checks any other value', () => {
    expect(acceptsSimplexValue('simplex.channel', GROUP, GROUP)).toBe(true)
    expect(acceptsSimplexValue('simplex.channel', CONTACT, GROUP)).toBe(false)
    expect(acceptsSimplexValue('simplex.channel', CHANNEL, GROUP)).toBe(true)
    expect(acceptsSimplexValue('simplex.channel', '', GROUP)).toBe(true)
  })
})

// Round-trip rule must stay identical to scripts/resolver/snrc-resolve.py's
// split helper. Mirrors the cases in test_snrc_resolve.py — change them in
// lockstep. The separator is `;` (see SIMPLEX_LINK_SEPARATOR).
describe('parseSimplexUrls', () => {
  it('returns an empty list for empty / undefined / whitespace input', () => {
    expect(parseSimplexUrls('')).toEqual([])
    expect(parseSimplexUrls(undefined)).toEqual([])
    expect(parseSimplexUrls('   ')).toEqual([])
    expect(parseSimplexUrls(' ; ; ')).toEqual([])
  })

  it('returns a one-element list for a single URL', () => {
    expect(parseSimplexUrls('https://smp16.simplex.im/a#H1')).toEqual([
      'https://smp16.simplex.im/a#H1',
    ])
  })

  it('splits a semicolon-separated value into an ordered list', () => {
    expect(
      parseSimplexUrls('https://smp16.simplex.im/a#H1;https://smp19.simplex.im/a#H1'),
    ).toEqual(['https://smp16.simplex.im/a#H1', 'https://smp19.simplex.im/a#H1'])
  })

  it('trims whitespace around each semicolon-separated entry', () => {
    expect(
      parseSimplexUrls('  https://smp16.simplex.im/a#H1 ;\thttps://smp19.simplex.im/a#H1 '),
    ).toEqual(['https://smp16.simplex.im/a#H1', 'https://smp19.simplex.im/a#H1'])
  })

  it('drops empty entries from doubled or trailing separators', () => {
    expect(parseSimplexUrls('https://smp16.simplex.im/a#H1;')).toEqual([
      'https://smp16.simplex.im/a#H1',
    ])
    expect(
      parseSimplexUrls('https://smp16.simplex.im/a#H1;;https://smp19.simplex.im/a#H1'),
    ).toEqual(['https://smp16.simplex.im/a#H1', 'https://smp19.simplex.im/a#H1'])
  })

  it('preserves the order of the input', () => {
    expect(parseSimplexUrls('c;a;b')).toEqual(['c', 'a', 'b'])
  })
})
