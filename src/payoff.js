export function calculatePayoff(balance, apr, payment) {
  const rate = apr / 1200;
  const monthlyInterest = balance * rate;

  if (payment <= monthlyInterest) {
    return { error: 'Your payment needs to be more than the first month’s interest to pay down this balance.' };
  }

  if (payment >= balance + monthlyInterest) {
    return { months: 1, totalInterest: monthlyInterest, totalPaid: balance + monthlyInterest };
  }

  const exactMonths = rate === 0
    ? balance / payment
    : -Math.log1p(-monthlyInterest / payment) / Math.log1p(rate);
  const nearestMonth = Math.round(exactMonths);
  const months = Math.abs(exactMonths - nearestMonth) < 1e-10 ? nearestMonth : Math.ceil(exactMonths);
  const finalPayment = rate === 0
    ? balance - (months - 1) * payment
    : payment * -Math.expm1(-(exactMonths - (months - 1)) * Math.log1p(rate)) / rate * (1 + rate);
  const totalPaid = (months - 1) * payment + finalPayment;

  return { months, totalInterest: Math.max(0, totalPaid - balance), totalPaid };
}
