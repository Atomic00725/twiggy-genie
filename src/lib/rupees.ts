/** Writes 2280 as "₹2,280", the same way everywhere. */
export const rupees = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;
