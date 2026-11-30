// Advent calendar dates, shared by the Advent page and the home-page banner.
// Weeks 1–4 are the four Sundays before Christmas (the 4th is the Sunday on
// or before Christmas Eve); the fifth, Christ candle is lit on Christmas Eve.

const day = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());

// the Advent season a given day belongs to (January still looks back at the
// Christmas just past)
export const seasonYear = (today = new Date()) => today.getMonth() === 0 ? today.getFullYear() - 1 : today.getFullYear();

export function adventDates(year) {
  const eve = new Date(year, 11, 24);
  const s4 = new Date(year, 11, 24 - eve.getDay());
  const sunday = n => new Date(s4.getFullYear(), s4.getMonth(), s4.getDate() - 7 * (4 - n));
  return [sunday(1), sunday(2), sunday(3), sunday(4), eve];
}

// how many candles are lit today (0–5) and which week is "this week"
export function adventState(today = new Date()) {
  const year = seasonYear(today);
  const dates = adventDates(year);
  const t = day(today);
  const lit = dates.filter(d => d <= t).length;
  const christmas = new Date(year, 11, 25);
  const daysToChristmas = Math.round((christmas - t) / 864e5);
  return { year, dates, lit, current: Math.max(0, lit - 1), daysToChristmas };
}

// the home page shows an Advent banner from a week before Advent until Epiphany
export function inAdventSeason(today = new Date()) {
  const { dates } = adventState(today);
  const t = day(today);
  const start = new Date(dates[0].getFullYear(), dates[0].getMonth(), dates[0].getDate() - 7);
  const end = new Date(dates[0].getFullYear() + 1, 0, 6);
  return t >= start && t <= end;
}
