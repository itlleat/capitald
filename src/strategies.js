const MAX_MONTHS = 1200;

export function compareStrategies(debts, monthlyBudgetCents) {
  const active = debts.filter(debt => debt.history[0].balanceCents > 0);
  if (!active.length) return { error: 'Add a debt with a balance to compare payoff strategies.' };
  if (active.some(debt => debt.aprBasisPoints === null || debt.minimumCents === null)) {
    return { error: 'Add an APR and minimum payment to each debt with a balance first.' };
  }
  if (!Number.isSafeInteger(monthlyBudgetCents) || monthlyBudgetCents <= 0 || monthlyBudgetCents > 100000000000) {
    return { error: 'Enter a valid monthly budget greater than zero.' };
  }
  const initialMinimums = active.reduce((sum, debt) => {
    const balance = debt.history[0].balanceCents;
    return sum + Math.min(debt.minimumCents, balance + Math.round(balance * debt.aprBasisPoints / 120000));
  }, 0);
  if (monthlyBudgetCents < initialMinimums) {
    return { error: 'Your budget does not cover the minimum payments due. Consider contacting your creditors or a nonprofit credit counselor.' };
  }
  return {
    snowball: simulate(active, monthlyBudgetCents, 'snowball'),
    avalanche: simulate(active, monthlyBudgetCents, 'avalanche'),
  };
}

function simulate(debts, budget, strategy) {
  const remaining = debts.map(debt => ({ ...debt, balance: debt.history[0].balanceCents }));
  const payoffOrder = [];
  let totalInterest = 0;
  for (let month = 1; month <= MAX_MONTHS; month++) {
    let available = budget;
    for (const debt of remaining) {
      if (!debt.balance) continue;
      const interest = Math.round(debt.balance * debt.aprBasisPoints / 120000);
      debt.balance += interest;
      totalInterest += interest;
      if (!Number.isSafeInteger(debt.balance) || !Number.isSafeInteger(totalInterest)) return { incomplete: true };
      const minimum = Math.min(debt.minimumCents, debt.balance);
      if (minimum > available) return { incomplete: true };
      debt.balance -= minimum;
      available -= minimum;
      if (!debt.balance) payoffOrder.push(debt.name);
    }
    const ordered = remaining.filter(debt => debt.balance > 0).sort((a, b) => {
      const priority = strategy === 'snowball' ? a.balance - b.balance : b.aprBasisPoints - a.aprBasisPoints;
      return priority || a.id - b.id;
    });
    for (const debt of ordered) {
      const payment = Math.min(available, debt.balance);
      debt.balance -= payment;
      available -= payment;
      if (!debt.balance) payoffOrder.push(debt.name);
      if (!available) break;
    }
    if (remaining.every(debt => debt.balance === 0)) return { months: month, interestCents: totalInterest, payoffOrder };
  }
  return { incomplete: true };
}
