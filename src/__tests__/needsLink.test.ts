import { describe, expect, it } from 'vitest'
import { findLink, needsLink, readLinkReply, withLink } from '../intake/needs'
import { blankQuestion } from '../data/seed'

describe('the link a research method asks for', () => {
  it('is found in what the researcher wrote, and made an address a browser opens', () => {
    expect(findLink('Test our checkout at https://shop.example.com/cart, please.')).toBe('https://shop.example.com/cart')
    expect(findLink('see www.example.com.')).toBe('https://www.example.com')
    expect(findLink('no link here')).toBeUndefined()
  })
  it('is asked for only by the methods that test a site or prototype, and only when none was given', () => {
    expect(needsLink('usability-testing', 'Test our checkout flow.')).toBe(true)
    expect(needsLink('prototype-testing', 'Test the new design.')).toBe(true)
    expect(needsLink('digital-shop-along', 'Watch people shop.')).toBe(true)
    expect(needsLink('usability-testing', 'Test https://shop.example.com now.')).toBe(false)
    // Optional or not needed.
    expect(needsLink('website-digital-journeys', 'Walk through our site.')).toBe(false)
    expect(needsLink('concept-testing', 'Test a concept.')).toBe(false)
    expect(needsLink('unknown', 'Anything.')).toBe(false)
  })
  it('reads the reply: a link, a skip, or neither', () => {
    expect(readLinkReply('https://shop.example.com')).toEqual({ url: 'https://shop.example.com' })
    expect(readLinkReply('here: www.shop.example.com/cart')).toEqual({ url: 'https://www.shop.example.com/cart' })
    expect(readLinkReply('skip')).toEqual({ skip: true })
    expect(readLinkReply("I'll add it later")).toEqual({ skip: true })
    expect(readLinkReply('what link?')).toBeNull()
  })
  it('goes with the screen-recording questions that have none, and nothing else', () => {
    const recording = { ...blankQuestion('screen-recording'), id: 'a' }
    const has = { ...blankQuestion('screen-recording'), id: 'b', url: 'https://own.example.com' }
    const open = { ...blankQuestion('open-end'), id: 'c' }
    const out = withLink([recording, has, open], 'https://shop.example.com')
    expect(out.map((q) => q.url)).toEqual(['https://shop.example.com', 'https://own.example.com', undefined])
  })
})
