// Client-safe helpers (no DB imports).

// Basic UPI VPA shape: handle@provider
export const UPI_ID_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;

export function buildUpiLink(opts: {
  upiId: string;
  payeeName: string;
  amount?: number | null;
  note?: string;
}) {
  const params = new URLSearchParams();
  params.set("pa", opts.upiId);
  params.set("pn", opts.payeeName);
  if (opts.amount && opts.amount > 0) params.set("am", opts.amount.toFixed(2));
  params.set("cu", "INR");
  if (opts.note) params.set("tn", opts.note.slice(0, 80));
  // URLSearchParams encodes spaces as '+', but UPI apps expect %20.
  return `upi://pay?${params.toString().replace(/\+/g, "%20")}`;
}
