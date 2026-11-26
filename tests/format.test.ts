import { expect, test } from 'bun:test'

import { dateShort, money, quantity, statusLabel, stockTone } from '../src/app/lib/format'

test('money renders a stable two-decimal currency string', () => {
  expect(money(1234.5)).toBe('$1,234.50')
  expect(money(0)).toBe('$0.00')
  expect(money(1200)).toBe('$1,200.00')
})

test('quantities are grouped for readability', () => {
  expect(quantity(1200)).toBe('1,200')
})

test('every order status has a human label', () => {
  expect(statusLabel.pending_approval).toBe('Awaiting approval')
  expect(statusLabel.confirmed).toBe('Confirmed')
  expect(statusLabel.rejected).toBe('Rejected')
  expect(statusLabel.cancelled).toBe('Cancelled')
})

test('stock tone flags empty and low lines', () => {
  expect(stockTone(0, 10)).toBe('red')
  expect(stockTone(10, 10)).toBe('amber')
  expect(stockTone(11, 10)).toBe('green')
})

test('naive API timestamps are read as UTC rather than local time', () => {
  // A UTC timestamp without an offset must not shift a day in negative-offset zones.
  expect(dateShort('2026-01-15T12:00:00')).toBe(dateShort('2026-01-15T12:00:00Z'))
})
