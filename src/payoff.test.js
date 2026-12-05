import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculatePayoff } from './payoff.js';

test('calculates payoff with interest and a smaller final payment', () => {
  const result = calculatePayoff(5000, 18, 200);
  assert.equal(result.months, 32);
  assert.ok(Math.abs(result.totalInterest - 1313.96) < 0.01);
  assert.ok(Math.abs(result.totalPaid - 6313.96) < 0.01);
});

test('handles zero interest and exact monthly payments', () => {
  assert.deepEqual(calculatePayoff(1200, 0, 100), { months: 12, totalInterest: 0, totalPaid: 1200 });
  assert.deepEqual(calculatePayoff(1050, 0, 100), { months: 11, totalInterest: 0, totalPaid: 1050 });
});

test('limits the final payment to the balance and accrued interest', () => {
  assert.deepEqual(calculatePayoff(100, 12, 500), { months: 1, totalInterest: 1, totalPaid: 101 });
});

test('warns when payment does not cover monthly interest', () => {
  assert.ok(calculatePayoff(1000, 12, 10).error);
  assert.ok(calculatePayoff(1000, 12, 9).error);
});
