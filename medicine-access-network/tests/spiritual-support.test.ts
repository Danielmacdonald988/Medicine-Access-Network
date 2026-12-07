import assert from 'node:assert/strict'
import test from 'node:test'
import { getResource } from '../lib/resources'

// Search Console shows this guide for "spiritual support", "spiritual support
// meaning", "spiritual facilitator", "spiritual support system" and
// "spiritual support examples". Keep a section that answers each.
test('spiritual-support guide answers the searches it appears for', () => {
  const resource = getResource('spiritual-support')
  assert.ok(resource)
  assert.match(resource.searchTitle ?? '', /^What Is Spiritual Support\? Meaning, Examples/)
  assert.ok(resource.description.length <= 160, `${resource.description.length}`)
  const headings = resource.blocks.flatMap(block => block.type === 'h3' ? [block.text] : [])
  assert.ok(headings.includes('Examples of spiritual support'))
  assert.ok(headings.includes('Building a spiritual support system'))
  assert.ok(resource.faq?.some(item => item.q === 'What is a spiritual facilitator?'))
})

test('spiritual-support additions stay nonclinical and make no promises', () => {
  const resource = getResource('spiritual-support')!
  const text = JSON.stringify([resource.blocks, resource.faq])
  assert.doesNotMatch(text, /\b(cures?|heals?|healing|treatment for|dose|dosage|ceremony will)\b/i)
  assert.match(text, /not a regulated title/)
  assert.match(text, /not a description of what any listed guide offers/)
  assert.match(text, /not a substitute for licensed medical or mental health care/)
})
