export function getOrderPaymentAmounts(subtotal: number, discountPercent = 0) {
  const subtotalCents = Math.round((subtotal + Number.EPSILON) * 100);
  const discountBasisPoints = Math.round(Math.max(0, Math.min(100, discountPercent)) * 100);
  const totalCents = Math.round(subtotalCents * (10000 - discountBasisPoints) / 10000);

  return { subtotalCents, discountCents: subtotalCents - totalCents, totalCents };
}
