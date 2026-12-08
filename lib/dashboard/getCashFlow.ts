import { prisma } from "@/lib/prisma"
import { getMonthRange } from "@/lib/dates"

export type CashFlowEntry = {
  id: string
  date: Date
  description: string
  amount: number
  direction: "IN" | "OUT"
}

/** Cash flow for the current month, recomputed from Sale/Payment/FinancialPayment — never stored. */
export async function getCashFlow() {
  const { start, end } = getMonthRange()

  const [sales, fiadoReceipts, fixedCostPayments, purchases] = await Promise.all([
    prisma.sale.findMany({
      where: { status: "COMPLETED", createdAt: { gte: start, lt: end } },
      select: { id: true, total: true, createdAt: true, payments: { select: { method: true, amount: true } } },
    }),
    prisma.financialPayment.findMany({
      where: { createdAt: { gte: start, lt: end }, financialEntry: { type: "RECEIVABLE" } },
      include: { financialEntry: { select: { description: true } } },
    }),
    prisma.financialPayment.findMany({
      where: { createdAt: { gte: start, lt: end }, financialEntry: { type: "PAYABLE" } },
      include: { financialEntry: { select: { description: true } } },
    }),
    prisma.purchase.findMany({ where: { date: { gte: start, lt: end } } }),
  ])

  const entriesIn: CashFlowEntry[] = [
    // A parte vendida no fiado ainda não é dinheiro: ela entra só quando o
    // cliente paga (fiadoReceipts), senão seria contada duas vezes.
    ...sales.flatMap((s) => {
      const fiado = s.payments.reduce((sum, p) => (p.method === "FIADO" ? sum + p.amount : sum), 0)
      const amount = s.total - fiado
      if (amount <= 0) return []
      return [{
        id: s.id,
        date: s.createdAt,
        description: `Venda #${s.id.slice(-6).toUpperCase()}${fiado > 0 ? " (parte paga na hora)" : ""}`,
        amount,
        direction: "IN" as const,
      }]
    }),
    ...fiadoReceipts.map((p) => ({
      id: p.id,
      date: p.createdAt,
      description: `Recebimento fiado — ${p.financialEntry.description}`,
      amount: p.amount,
      direction: "IN" as const,
    })),
  ]

  const entriesOut: CashFlowEntry[] = [
    ...fixedCostPayments.map((p) => ({
      id: p.id,
      date: p.createdAt,
      description: `Pagamento — ${p.financialEntry.description}`,
      amount: p.amount,
      direction: "OUT" as const,
    })),
    ...purchases.map((p) => ({
      id: p.id,
      date: p.date,
      description: `Compra — ${p.description}`,
      amount: p.total,
      direction: "OUT" as const,
    })),
  ]

  const totalIn = entriesIn.reduce((sum, e) => sum + e.amount, 0)
  const totalOut = entriesOut.reduce((sum, e) => sum + e.amount, 0)

  const entries = [...entriesIn, ...entriesOut].sort((a, b) => b.date.getTime() - a.date.getTime())

  return { totalIn, totalOut, balance: totalIn - totalOut, entries }
}
