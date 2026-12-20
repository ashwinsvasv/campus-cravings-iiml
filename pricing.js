// Pricing rules for the Night Mess Partner concept. Shared by the web app and the capture script.
export const RULES = {
  platformFee: 5,        // ₹ per order with Swiggy dishes
  gstRate: 0.05,         // 5% GST on restaurant food (night mess prices on MealPe already include it)
  campusDelivery: 0,     // the mess run / counter / lunch pickup replaces rider delivery inside campus
  messMarginRate: 0.15,  // mess earns 15% of Swiggy food value (paid out of Swiggy's commission, not by the student)
};

// ₹47.25 stays ₹47.25; ₹140 stays ₹140
export const rupees = n => { const v = Math.round(n * 100) / 100; return '₹' + v.toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 }); };

// What a student pays on campus: Swiggy food + GST + platform fee, plus night mess items at their MealPe price. No delivery fee.
export function campusBill(lines) {
  const sw = lines.filter(l => l.kind === 'swiggy').reduce((s, l) => s + l.price * l.qty, 0);
  const mess = lines.filter(l => l.kind === 'mess').reduce((s, l) => s + l.price * l.qty, 0);
  const gst = Math.round(sw * RULES.gstRate);
  const platform = sw ? RULES.platformFee : 0;
  return { food: sw + mess, swiggyFood: sw, messFood: mess, gst, platform, delivery: RULES.campusDelivery, total: sw + gst + platform + mess + RULES.campusDelivery };
}

// All-in price for one unit of a dish ordered through the campus channel
export const campusUnitPrice = d => d.price + Math.round(d.price * RULES.gstRate) + RULES.platformFee;

// What the same dish costs when ordered straight to the hostel gate (real cart total in live mode)
export const directUnitPrice = d => d.directTotal ?? Math.round(d.price * 1.05 + 45 + 10);

export const messEarning = lines => Math.round(lines.filter(l => l.kind === 'swiggy').reduce((s, l) => s + l.price * l.qty, 0) * RULES.messMarginRate);

// What a cart of Swiggy dishes costs delivered straight to the gate: per restaurant, food + 5% GST + that
// restaurant's fixed fees (delivery + platform), which are paid once per order, not once per plate.
// The fixed fees come from the real one-dish bill in live mode, else ₹45 delivery + ₹10 platform.
export const fixedFees = d => d.directTotal != null ? Math.max(0, d.directTotal - d.price - Math.round(d.price * RULES.gstRate)) : 55;
export function directCartTotal(lines, dishOf) {
  const byRest = {};
  for (const l of lines) { const d = dishOf(l.dishId || l.id); if (!d) continue; const r = byRest[d.restaurant] || (byRest[d.restaurant] = { food: 0, fees: 0 }); r.food += d.price * l.qty; r.fees = Math.max(r.fees, fixedFees(d)); }
  return Object.values(byRest).reduce((s, r) => s + r.food + Math.round(r.food * RULES.gstRate) + r.fees, 0);
}
