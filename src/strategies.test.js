import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareStrategies } from './strategies.js';

function debt(id, name, balanceCents, aprBasisPoints, minimumCents) {
  return { id, name, aprBasisPoints, minimumCents, history: [{ balanceCents }] };
}

test('compares strategies and reallocates money after payoff', () => {
  const debts = [debt(1, 'Small', 10000, 0, 1000), debt(2, 'High rate', 100000, 2400, 3000)];
  const result = compareStrategies(debts, 15000);
  assert.equal(result.snowball.payoffOrder[0], 'Small');
  assert.equal(result.avalanche.payoffOrder[0], 'High rate');
  assert.ok(result.avalanche.interestCents < result.snowball.interestCents);
  assert.equal(result.snowball.months, 8);
});

test('requires complete terms and enough to cover minimums', () => {
  assert.match(compareStrategies([debt(1, 'Card', 10000, null, null)], 5000).error, /APR/);
  assert.match(compareStrategies([debt(1, 'Card', 10000, 1200, 5000)], 4999).error, /minimum/);
});

test('caps the final payment and excludes already paid debts', () => {
  const result = compareStrategies([debt(1, 'Paid', 0, null, null), debt(2, 'Card', 10000, 0, 20000)], 10000);
  assert.deepEqual(result.snowball, { months: 1, interestCents: 0, payoffOrder: ['Card'] });
});

test('allows a debt with a zero minimum to receive the budget', () => {
  const result = compareStrategies([debt(1, 'Deferred', 10000, 0, 0)], 5000);
  assert.equal(result.snowball.months, 2);
});

test('does not claim payoff when a plan exceeds the simulation limit', () => {
  const result = compareStrategies([debt(1, 'Card', 100000, 1200, 1000)], 1000);
  assert.equal(result.snowball.incomplete, true);
});
