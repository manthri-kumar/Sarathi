export const applyTripAlternative = (form, changes) => {
  const next = { ...form, ...changes };
  if (changes.days != null && /^\d{4}-\d{2}-\d{2}$/.test(next.startDate || "")) {
    const days = Number(next.days);
    const start = Date.parse(`${next.startDate}T00:00:00Z`);
    if (Number.isInteger(days) && days > 0 && Number.isFinite(start)) {
      next.endDate = new Date(start + (days - 1) * 86400000).toISOString().slice(0, 10);
    }
  }
  return next;
};
