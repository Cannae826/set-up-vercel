// Unit tests for Simba Copilot's freshness labelling (pure functions, no network).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { businessDaysBetween, dailyFreshness, monthlyFreshness, quoteFreshness } from '../lib/copilot/freshness.ts'

const at = (s) => Date.parse(s)

test('business days skip weekends', () => {
  assert.equal(businessDaysBetween('2026-11-19', new Date('2026-11-23T18:00:00Z')), 2) // Thu → Mon: Fri, Mon
  assert.equal(businessDaysBetween('2026-11-20', new Date('2026-11-23T09:00:00Z')), 1)
  assert.equal(businessDaysBetween('2026-11-23', new Date('2026-11-23T23:00:00Z')), 0)
})

test('daily FRED series: Thursday print is fresh on Monday, stale after a week', () => {
  assert.equal(dailyFreshness('2026-11-19', at('2026-11-23T18:00:00Z')), 'fresh')
  assert.equal(dailyFreshness('2026-11-17', at('2026-11-23T18:00:00Z')), 'delayed')
  assert.equal(dailyFreshness('2026-11-10', at('2026-11-23T18:00:00Z')), 'stale')
})

test('monthly series allow for the normal release lag', () => {
  assert.equal(monthlyFreshness('2026-10-01', at('2026-11-23T00:00:00Z')), 'fresh')
  assert.equal(monthlyFreshness('2026-08-10', at('2026-11-23T00:00:00Z')), 'delayed')
  assert.equal(monthlyFreshness('2026-06-01', at('2026-11-23T00:00:00Z')), 'stale')
})

test('quotes: minutes old is fresh, last close is delayed', () => {
  const now = at('2026-11-23T18:00:00Z')
  assert.equal(quoteFreshness('2026-11-23T17:50:00Z', now), 'fresh')
  assert.equal(quoteFreshness('2026-11-20T21:00:00Z', now), 'delayed')
  assert.equal(quoteFreshness('2026-11-01T21:00:00Z', now), 'stale')
})
