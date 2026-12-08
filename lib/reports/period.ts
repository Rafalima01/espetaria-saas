// Datas do fechamento. Tudo é trabalhado como "YYYY-MM-DD" (dia no fuso de São
// Paulo), calculado em UTC para não depender do relógio do servidor.

/**
 * Hora em que o dia do bar vira. Venda feita de madrugada conta no dia
 * anterior: a cerveja da 1h de domingo é movimento do sábado.
 */
export const BUSINESS_DAY_START_HOUR = 5

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS
const SAO_PAULO_OFFSET_MS = 3 * HOUR_MS

export const PERIOD_TYPES = ["semana", "mes", "ano"] as const
export type PeriodType = (typeof PERIOD_TYPES)[number]

export const WEEKDAY_NAMES = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"]
export const MONTH_NAMES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
]

function toDate(key: string): Date {
  return new Date(`${key}T00:00:00.000Z`)
}

function toKey(date: Date): string {
  return date.toISOString().slice(0, 10)
}

export function addDays(key: string, days: number): string {
  return toKey(new Date(toDate(key).getTime() + days * DAY_MS))
}

export function diffDays(from: string, to: string): number {
  return Math.round((toDate(to).getTime() - toDate(from).getTime()) / DAY_MS)
}

export function addMonths(key: string, months: number): string {
  const date = toDate(key)
  return toKey(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1)))
}

/** 0 = segunda ... 6 = domingo. */
export function weekdayOf(key: string): number {
  return (toDate(key).getUTCDay() + 6) % 7
}

export function weekStartOf(key: string): string {
  return addDays(key, -weekdayOf(key))
}

export function monthStartOf(key: string): string {
  return `${key.slice(0, 7)}-01`
}

/** Dia do bar (com a virada de madrugada) de um instante gravado no banco. */
export function businessDayKey(date: Date): string {
  return toKey(new Date(date.getTime() - SAO_PAULO_OFFSET_MS - BUSINESS_DAY_START_HOUR * HOUR_MS))
}

/** Instante UTC em que começa o dia do bar `key`. */
export function businessDayStart(key: string): Date {
  return new Date(toDate(key).getTime() + SAO_PAULO_OFFSET_MS + BUSINESS_DAY_START_HOUR * HOUR_MS)
}

export function shortDay(key: string): string {
  return `${key.slice(8, 10)}/${key.slice(5, 7)}`
}

export function longDay(key: string): string {
  return `${WEEKDAY_NAMES[weekdayOf(key)].toLowerCase()}, ${shortDay(key)}/${key.slice(0, 4)}`
}

export function monthLabel(key: string): string {
  return `${MONTH_NAMES[Number(key.slice(5, 7)) - 1]} de ${key.slice(0, 4)}`
}

export function shortMonth(key: string): string {
  return `${MONTH_NAMES[Number(key.slice(5, 7)) - 1].slice(0, 3)}/${key.slice(2, 4)}`
}

/** "02/11 a 08/11"; `end` é inclusivo. */
export function rangeLabel(start: string, end: string): string {
  return start === end ? shortDay(start) : `${shortDay(start)} a ${shortDay(end)}`
}

export type Period = {
  type: PeriodType
  start: string
  end: string // exclusivo
  label: string
  previousStart: string
  nextStart: string
}

export function isPeriodType(value: string | undefined): value is PeriodType {
  return PERIOD_TYPES.includes(value as PeriodType)
}

function isDayKey(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = toDate(value)
  return !Number.isNaN(date.getTime()) && toKey(date) === value
}

/** Lê os parâmetros da URL; qualquer coisa inválida cai no período atual. */
export function resolvePeriod(typeParam?: string, refParam?: string, now = new Date()): Period {
  const type = isPeriodType(typeParam) ? typeParam : "mes"
  const today = businessDayKey(now)
  const ref = isDayKey(refParam) && refParam >= "2000-01-01" && refParam <= today ? refParam : today

  if (type === "semana") {
    const start = weekStartOf(ref)
    const end = addDays(start, 7)
    return {
      type,
      start,
      end,
      label: `Semana de ${rangeLabel(start, addDays(end, -1))}/${addDays(end, -1).slice(0, 4)}`,
      previousStart: addDays(start, -7),
      nextStart: end,
    }
  }

  if (type === "mes") {
    const start = monthStartOf(ref)
    const end = addMonths(start, 1)
    const label = monthLabel(start)
    return {
      type,
      start,
      end,
      label: label.charAt(0).toUpperCase() + label.slice(1),
      previousStart: addMonths(start, -1),
      nextStart: end,
    }
  }

  const year = Number(ref.slice(0, 4))
  return {
    type,
    start: `${year}-01-01`,
    end: `${year + 1}-01-01`,
    label: `Ano de ${year}`,
    previousStart: `${year - 1}-01-01`,
    nextStart: `${year + 1}-01-01`,
  }
}
