/**
 * Utilidades de semana ISO (lunes-domingo).
 *
 * El ciclo de TokenArena es semanal: el Score se agrega por weekId y el pote se
 * adjudica al cerrar la semana. Todo se calcula en UTC para evitar ambigüedades.
 */

export interface WeekRange {
  weekId: string; // "YYYY-Www"
  startDate: string; // YYYY-MM-DD (lunes)
  endDate: string; // YYYY-MM-DD (domingo)
}

function fmt(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Devuelve el identificador de semana ISO para una fecha. */
export function isoWeekId(date: Date): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = (d.getUTCDay() + 6) % 7; // lunes = 0
  d.setUTCDate(d.getUTCDate() - dayNum + 3); // jueves de esta semana
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const firstDayNum = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDayNum + 3);
  const week = 1 + Math.round((d.getTime() - firstThursday.getTime()) / (7 * 24 * 3600 * 1000));
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/** Lunes (00:00 UTC) de una semana ISO dada. */
function isoWeekStart(year: number, week: number): Date {
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const jan4Dow = (jan4.getUTCDay() + 6) % 7;
  const week1Monday = new Date(jan4);
  week1Monday.setUTCDate(jan4.getUTCDate() - jan4Dow);
  const monday = new Date(week1Monday);
  monday.setUTCDate(week1Monday.getUTCDate() + (week - 1) * 7);
  return monday;
}

/** Rango de fechas (lunes-domingo) de un weekId "YYYY-Www". */
export function weekRange(weekId: string): WeekRange {
  const m = /^(\d{4})-W(\d{2})$/.exec(weekId);
  if (!m) {
    throw new Error(`weekId inválido: ${weekId}`);
  }
  const year = Number(m[1]);
  const week = Number(m[2]);
  const monday = isoWeekStart(year, week);
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);
  return { weekId, startDate: fmt(monday), endDate: fmt(sunday) };
}

/** Semana ISO actual. */
export function currentWeekId(now: Date = new Date()): string {
  return isoWeekId(now);
}
