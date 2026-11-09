// asOfDate is the server-resolved calendar date in Europe/Moscow.
export function currentMonthPeriod(asOfDate: string) {
  const dateFrom = `${asOfDate.slice(0, 7)}-01`;
  const end = new Date(`${dateFrom}T00:00:00Z`);
  end.setUTCMonth(end.getUTCMonth() + 1);
  end.setUTCDate(0);
  return { dateFrom, dateTo: end.toISOString().slice(0, 10) };
}
