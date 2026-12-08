import { prisma } from "@/lib/prisma"
import { parseSaoPauloDateInput, toSaoPauloHour } from "@/lib/dates"
import { PAYMENT_METHOD_LABELS } from "@/lib/constants"
import { centsToBRL } from "@/lib/money"
import { ensureFixedCostEntries } from "@/lib/financeiro/ensureFixedCostEntries"
import {
  addDays,
  addMonths,
  businessDayKey,
  businessDayStart,
  diffDays,
  longDay,
  monthLabel,
  monthStartOf,
  rangeLabel,
  shortDay,
  shortMonth,
  weekdayOf,
  weekStartOf,
  WEEKDAY_NAMES,
  type Period,
} from "@/lib/reports/period"

/** Um trecho de tempo (dia, semana ou mês) com o que foi vendido nele. */
export type Bucket = {
  key: string
  label: string
  shortLabel: string
  total: number // centavos
  count: number
}

export type WeekdayStat = {
  name: string
  total: number
  count: number
  days: number // dias desse tipo que tiveram venda
  average: number
}

export type ItemStat = { name: string; quantity: number; total: number; profit: number }

type SaleRow = { total: number; day: string }

function sum<T>(rows: T[], pick: (row: T) => number): number {
  return rows.reduce((acc, row) => acc + pick(row), 0)
}

function best<T extends { total: number }>(rows: T[]): T | null {
  let winner: T | null = null
  for (const row of rows) if (row.total > 0 && (!winner || row.total > winner.total)) winner = row
  return winner
}

/** Variação em %, ou null quando não há base de comparação. */
function change(current: number, previous: number): number | null {
  if (previous <= 0) return null
  return Math.round(((current - previous) / previous) * 1000) / 10
}

/** Agrupa as vendas do intervalo [start, end) por dia, semana ou mês. */
function bucketize(sales: SaleRow[], start: string, end: string, unit: "day" | "week" | "month"): Bucket[] {
  const buckets = new Map<string, Bucket>()
  const keyOf = (day: string) =>
    unit === "day" ? day : unit === "week" ? weekStartOf(day) : monthStartOf(day)

  for (let day = start; day < end; day = addDays(day, 1)) {
    const key = keyOf(day)
    if (buckets.has(key)) continue
    let label = longDay(day)
    let shortLabel = shortDay(day)
    if (unit === "week") {
      // A semana é cortada nas bordas do intervalo para não somar dias de fora.
      const last = addDays(key, 6)
      const to = last < addDays(end, -1) ? last : addDays(end, -1)
      label = `semana de ${rangeLabel(day, to)}`
      shortLabel = rangeLabel(day, to)
    } else if (unit === "month") {
      label = monthLabel(key)
      shortLabel = shortMonth(key)
    }
    buckets.set(key, { key, label, shortLabel, total: 0, count: 0 })
  }

  for (const sale of sales) {
    if (sale.day < start || sale.day >= end) continue
    const bucket = buckets.get(keyOf(sale.day))
    if (!bucket) continue
    bucket.total += sale.total
    bucket.count += 1
  }

  return [...buckets.values()]
}

function weekdayStats(sales: SaleRow[], start: string, end: string): WeekdayStat[] {
  const stats = WEEKDAY_NAMES.map((name) => ({ name, total: 0, count: 0, days: new Set<string>() }))
  for (const sale of sales) {
    if (sale.day < start || sale.day >= end) continue
    const stat = stats[weekdayOf(sale.day)]
    stat.total += sale.total
    stat.count += 1
    stat.days.add(sale.day)
  }
  // Média só sobre os dias em que houve venda: dia fechado não derruba a nota.
  return stats.map(({ name, total, count, days }) => ({
    name,
    total,
    count,
    days: days.size,
    average: days.size ? Math.round(total / days.size) : 0,
  }))
}

const saleWhere = (start: string, end: string) => ({
  status: "COMPLETED" as const,
  createdAt: { gte: businessDayStart(start), lt: businessDayStart(end) },
})

/** Itens vendidos (produtos, doses e fichas técnicas) com custo da época. */
async function soldItems(start: string, end: string) {
  const where = { cancelledAt: null, sale: saleWhere(start, end) }
  const [products, doses, recipes] = await Promise.all([
    prisma.saleItem.findMany({
      where,
      select: { quantity: true, total: true, costPriceSnapshot: true, product: { select: { name: true } } },
    }),
    prisma.doseSaleItem.findMany({
      where,
      select: {
        total: true,
        costPriceSnapshot: true,
        mode: true,
        volumeMl: true,
        product: { select: { name: true } },
      },
    }),
    prisma.recipeSaleItem.findMany({
      where,
      select: { quantity: true, total: true, costPriceSnapshot: true, recipe: { select: { name: true } } },
    }),
  ])

  return [
    ...products.map((i) => ({
      name: i.product.name,
      quantity: i.quantity,
      total: i.total,
      cost: i.costPriceSnapshot * i.quantity,
    })),
    ...doses.map((i) => ({
      name:
        i.mode === "FULL_BOTTLE"
          ? `${i.product.name} (garrafa)`
          : i.mode === "HALF_BOTTLE"
            ? `${i.product.name} (meia garrafa)`
            : `${i.product.name} (dose ${i.volumeMl} ml)`,
      quantity: 1,
      total: i.total,
      cost: i.costPriceSnapshot,
    })),
    ...recipes.map((i) => ({
      name: i.recipe.name,
      quantity: i.quantity,
      total: i.total,
      cost: i.costPriceSnapshot * i.quantity,
    })),
  ]
}

/** Custo de perdas e quebras registradas no período, ao preço de compra atual. */
async function lossesCost(start: string, end: string) {
  const createdAt = { gte: businessDayStart(start), lt: businessDayStart(end) }
  const [units, bottles] = await Promise.all([
    prisma.stockMovement.findMany({
      where: { createdAt, type: { in: ["LOSS", "BREAKAGE"] } },
      select: { quantity: true, product: { select: { purchasePrice: true } } },
    }),
    prisma.bottleMovement.findMany({
      where: { createdAt, type: "LOSS" },
      select: { units: true, volumeMl: true, product: { select: { purchasePrice: true, volumeMl: true } } },
    }),
  ])
  const unitCost = sum(units, (m) => m.quantity * m.product.purchasePrice)
  const bottleCost = sum(bottles, (m) => {
    if (m.volumeMl && m.product.volumeMl) {
      return Math.round((Math.abs(m.volumeMl) / m.product.volumeMl) * m.product.purchasePrice)
    }
    return Math.abs(m.units ?? 0) * m.product.purchasePrice
  })
  return unitCost + bottleCost
}

export async function getClosingReport(period: Period) {
  await ensureFixedCostEntries()

  const today = businessDayKey(new Date())
  // Último dia (exclusivo) com movimento possível: período em andamento para hoje.
  const elapsedEnd = period.end <= today ? period.end : addDays(today, 1)
  const inProgress = period.start <= today && today < period.end
  const elapsedDays = diffDays(period.start, elapsedEnd)

  // Período em andamento é comparado com o mesmo número de dias do anterior.
  const sameStretch = addDays(period.previousStart, elapsedDays)
  const previousEnd = inProgress && sameStretch < period.start ? sameStretch : period.start

  // Histórico: 12 meses terminando no período escolhido, para os recordes.
  const lastDay = addDays(elapsedEnd, -1)
  const historyStart = addMonths(monthStartOf(lastDay), -11)
  const loadStart = historyStart < period.previousStart ? historyStart : period.previousStart

  // Datas digitadas (compras, vencimentos) usam o dia do calendário.
  const calendarRange = {
    gte: parseSaoPauloDateInput(period.start),
    lt: parseSaoPauloDateInput(period.end),
  }
  const periodInstants = { gte: businessDayStart(period.start), lt: businessDayStart(period.end) }

  const [
    saleRecords,
    items,
    previousItems,
    periodSales,
    cancelled,
    fiadoReceipts,
    billPayments,
    purchases,
    bills,
    losses,
  ] = await Promise.all([
    prisma.sale.findMany({ where: saleWhere(loadStart, elapsedEnd), select: { total: true, createdAt: true } }),
    soldItems(period.start, period.end),
    soldItems(period.previousStart, previousEnd),
    prisma.sale.findMany({
      where: saleWhere(period.start, period.end),
      select: { discount: true, createdAt: true, total: true, payments: { select: { method: true, amount: true } } },
    }),
    prisma.sale.aggregate({
      where: { status: "CANCELLED", createdAt: periodInstants },
      _count: true,
      _sum: { total: true },
    }),
    prisma.financialPayment.aggregate({
      where: { createdAt: periodInstants, financialEntry: { type: "RECEIVABLE" } },
      _sum: { amount: true },
    }),
    prisma.financialPayment.aggregate({
      where: { createdAt: periodInstants, financialEntry: { type: "PAYABLE" } },
      _sum: { amount: true },
    }),
    prisma.purchase.findMany({ where: { date: calendarRange }, select: { category: true, total: true } }),
    prisma.financialEntry.findMany({
      where: { type: "PAYABLE", status: { not: "CANCELLED" }, dueDate: calendarRange },
      select: { amount: true, status: true },
    }),
    lossesCost(period.start, period.end),
  ])

  const sales: SaleRow[] = saleRecords.map((s) => ({ total: s.total, day: businessDayKey(s.createdAt) }))
  const current = sales.filter((s) => s.day >= period.start && s.day < period.end)
  const previous = sales.filter((s) => s.day >= period.previousStart && s.day < previousEnd)

  // ---- números principais ----
  const revenue = sum(current, (s) => s.total)
  const count = current.length
  const ticket = count ? Math.round(revenue / count) : 0
  const cost = sum(items, (i) => i.cost)
  const grossProfit = revenue - cost
  const billsTotal = sum(bills, (b) => b.amount)
  const billsPending = sum(bills, (b) => (b.status === "PAID" ? 0 : b.amount))
  const result = grossProfit - billsTotal

  const previousRevenue = sum(previous, (s) => s.total)
  const previousProfit = previousRevenue - sum(previousItems, (i) => i.cost)
  const previousTicket = previous.length ? Math.round(previousRevenue / previous.length) : 0

  // ---- dias, semanas e meses do período ----
  const days = bucketize(current, period.start, elapsedEnd, "day")
  const weeks = bucketize(current, period.start, elapsedEnd, "week")
  const months = period.type === "ano" ? bucketize(current, period.start, elapsedEnd, "month") : []
  const openDays = days.filter((d) => d.count > 0)

  // Na semana, um dia só não diz muito: o ranking usa as últimas 8 semanas.
  const weekdayStart = period.type === "semana" ? addDays(elapsedEnd, -56) : period.start
  const weekdays = weekdayStats(sales, weekdayStart, elapsedEnd)
  const bestWeekday = best(weekdays.map((w) => ({ ...w, total: w.average })))

  // ---- recordes dos últimos 12 meses ----
  // Começa na primeira venda para não listar meses de antes do sistema.
  const firstSaleDay = sales.reduce<string | null>(
    (min, s) => (s.day >= historyStart && (!min || s.day < min) ? s.day : min),
    null
  )
  const historyDays = firstSaleDay ? bucketize(sales, firstSaleDay, elapsedEnd, "day") : []
  const historyWeeks = firstSaleDay ? bucketize(sales, weekStartOf(firstSaleDay), elapsedEnd, "week") : []
  const historyMonths = firstSaleDay ? bucketize(sales, monthStartOf(firstSaleDay), elapsedEnd, "month") : []
  const records = {
    day: best(historyDays),
    week: best(historyWeeks),
    month: best(historyMonths),
    weeks: historyWeeks.filter((w) => w.total > 0).sort((a, b) => b.total - a.total).slice(0, 5),
    months: historyMonths,
  }

  // ---- horários, pagamentos e itens ----
  const hours = new Map<number, { total: number; count: number }>()
  const payments = new Map<string, number>()
  for (const sale of periodSales) {
    const hour = toSaoPauloHour(sale.createdAt)
    const slot = hours.get(hour) ?? { total: 0, count: 0 }
    slot.total += sale.total
    slot.count += 1
    hours.set(hour, slot)
    for (const p of sale.payments) payments.set(p.method, (payments.get(p.method) ?? 0) + p.amount)
  }
  const peakHours = [...hours.entries()]
    .map(([hour, v]) => ({ label: `${String(hour).padStart(2, "0")}h`, ...v }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 3)

  const byItem = new Map<string, ItemStat>()
  for (const item of items) {
    const stat = byItem.get(item.name) ?? { name: item.name, quantity: 0, total: 0, profit: 0 }
    stat.quantity += item.quantity
    stat.total += item.total
    stat.profit += item.total - item.cost
    byItem.set(item.name, stat)
  }
  const ranked = [...byItem.values()]
  const topItems = [...ranked].sort((a, b) => b.total - a.total).slice(0, 10)
  const topProfit = [...ranked].sort((a, b) => b.profit - a.profit).slice(0, 5)

  const byCategory = new Map<string, number>()
  for (const p of purchases) byCategory.set(p.category, (byCategory.get(p.category) ?? 0) + p.total)
  const purchaseCategories = [...byCategory.entries()]
    .map(([category, total]) => ({ category, total }))
    .sort((a, b) => b.total - a.total)

  // ---- dinheiro que de fato entrou e saiu ----
  const fiadoSold = payments.get("FIADO") ?? 0
  const received = sum([...payments.values()], (v) => v) - fiadoSold
  const fiadoReceived = fiadoReceipts._sum.amount ?? 0
  const purchasesTotal = sum(purchases, (p) => p.total)
  const billsPaid = billPayments._sum.amount ?? 0
  const cash = {
    received,
    fiadoReceived,
    purchases: purchasesTotal,
    billsPaid,
    balance: received + fiadoReceived - purchasesTotal - billsPaid,
  }

  const bestDay = best(days)
  const bestWeek = period.type === "semana" ? null : best(weeks)
  const bestMonth = period.type === "ano" ? best(months) : null
  // Hoje ainda não acabou: não concorre a dia mais fraco.
  const closedDays = openDays.filter((d) => d.key < today)
  const worstDay =
    closedDays.length > 1 ? closedDays.reduce((min, d) => (d.total < min.total ? d : min)) : null

  const totals = {
    revenue,
    count,
    ticket,
    cost,
    grossProfit,
    margin: revenue > 0 ? Math.round((grossProfit / revenue) * 1000) / 10 : 0,
    billsTotal,
    billsPending,
    result,
    discounts: sum(periodSales, (s) => s.discount),
    losses,
    cancelledCount: cancelled._count,
    cancelledTotal: cancelled._sum.total ?? 0,
    fiadoSold,
    openDays: openDays.length,
    dailyAverage: openDays.length ? Math.round(revenue / openDays.length) : 0,
  }

  const comparison = {
    label: `${rangeLabel(period.previousStart, addDays(previousEnd, -1))}/${addDays(previousEnd, -1).slice(0, 4)}`,
    revenue: previousRevenue,
    count: previous.length,
    ticket: previousTicket,
    profit: previousProfit,
    revenueChange: change(revenue, previousRevenue),
    countChange: change(count, previous.length),
    ticketChange: change(ticket, previousTicket),
    profitChange: change(grossProfit, previousProfit),
  }

  // ---- resumo em frases ----
  const summary: string[] = []
  if (count === 0) {
    summary.push("Nenhuma venda registrada neste período.")
  } else {
    summary.push(
      `Foram ${count} ${count === 1 ? "venda" : "vendas"} somando ${centsToBRL(revenue)}, ` +
        `com ticket médio de ${centsToBRL(ticket)}.`
    )
    if (comparison.revenueChange !== null) {
      const diff = comparison.revenueChange
      summary.push(
        diff === 0
          ? `O faturamento ficou igual ao de ${comparison.label} (${centsToBRL(previousRevenue)}).`
          : `O faturamento ${diff > 0 ? "subiu" : "caiu"} ${Math.abs(diff).toLocaleString("pt-BR")}% ` +
              `em relação a ${comparison.label} (${centsToBRL(previousRevenue)}).`
      )
    }
    if (bestDay) summary.push(`O melhor dia foi ${bestDay.label}, com ${centsToBRL(bestDay.total)}.`)
    if (bestMonth) summary.push(`O melhor mês foi ${bestMonth.label}, com ${centsToBRL(bestMonth.total)}.`)
    if (bestWeek) summary.push(`A melhor semana foi a ${bestWeek.label.replace("semana ", "")}, com ${centsToBRL(bestWeek.total)}.`)
    if (bestWeekday) {
      const prefix = period.type === "semana" ? "Nas últimas 8 semanas, o" : "O"
      summary.push(
        `${prefix} dia da semana mais forte é ${bestWeekday.name.toLowerCase()}, ` +
          `com média de ${centsToBRL(bestWeekday.average)}.`
      )
    }
    if (topItems[0]) {
      summary.push(`O item que mais faturou foi ${topItems[0].name} (${centsToBRL(topItems[0].total)}).`)
    }
    if (peakHours[0]) summary.push(`O horário mais forte foi o das ${peakHours[0].label}.`)
    summary.push(
      `Tirando o custo do que foi vendido, sobraram ${centsToBRL(grossProfit)}` +
        (billsTotal > 0
          ? `; descontando ${centsToBRL(billsTotal)} em contas do período, o resultado é ${centsToBRL(result)}.`
          : ".")
    )
  }

  return {
    period,
    inProgress,
    elapsedEnd,
    summary,
    totals,
    comparison,
    days,
    weeks,
    months,
    weekdays,
    bestDay,
    worstDay,
    bestWeek,
    bestMonth,
    bestWeekday,
    records,
    peakHours,
    payments: [...payments.entries()]
      .map(([method, total]) => ({ method: PAYMENT_METHOD_LABELS[method] ?? method, total }))
      .sort((a, b) => b.total - a.total),
    topItems,
    topProfit,
    purchaseCategories,
    cash,
  }
}

export type ClosingReport = Awaited<ReturnType<typeof getClosingReport>>
