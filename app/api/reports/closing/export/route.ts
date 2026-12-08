import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { buildWorkbook } from "@/lib/export/xlsx"
import { requireRole, forbiddenResponse, ForbiddenError } from "@/lib/auth-guards"
import { getClosingReport } from "@/lib/reports/getClosingReport"
import { resolvePeriod } from "@/lib/reports/period"

export async function GET(req: NextRequest) {
  try {
    const session = await auth()
    requireRole(session, ["ADMIN", "MANAGER"])

    const params = req.nextUrl.searchParams
    const period = resolvePeriod(params.get("periodo") ?? undefined, params.get("data") ?? undefined)
    const report = await getClosingReport(period)
    const { totals, cash } = report
    const reais = (cents: number) => cents / 100
    const isYear = period.type === "ano"

    const buffer = await buildWorkbook([
      {
        name: "Resumo",
        headers: ["Resumo", "Valor"],
        rows: [
          ["Período", period.label + (report.inProgress ? " (parcial)" : "")],
          ["Faturamento", reais(totals.revenue)],
          ["Custo do que foi vendido", reais(totals.cost)],
          ["Lucro bruto", reais(totals.grossProfit)],
          ["Contas que vencem no período", reais(totals.billsTotal)],
          ["Resultado estimado", reais(totals.result)],
          ["Recebido nas vendas", reais(cash.received)],
          ["Fiado recebido", reais(cash.fiadoReceived)],
          ["Compras", reais(cash.purchases)],
          ["Contas pagas", reais(cash.billsPaid)],
          ["Saldo de caixa", reais(cash.balance)],
          ...report.summary.map((sentence) => ["Destaque", sentence]),
        ],
        // O formato de moeda só vale para células numéricas; textos ficam como estão.
        currencyColumns: [1],
      },
      {
        name: isYear ? "Por mês" : "Por dia",
        headers: [isYear ? "Mês" : "Dia", "Vendas", "Faturamento"],
        rows: (isYear ? report.months : report.days).map((b) => [b.label, b.count, reais(b.total)]),
        currencyColumns: [2],
      },
      {
        name: "Semanas",
        headers: ["Semana", "Vendas", "Faturamento"],
        rows: report.weeks.map((w) => [w.shortLabel, w.count, reais(w.total)]),
        currencyColumns: [2],
      },
      {
        name: "Dias da semana",
        headers: ["Dia", "Vendas", "Média por dia", "Total"],
        rows: report.weekdays.map((w) => [w.name, w.count, reais(w.average), reais(w.total)]),
        currencyColumns: [2, 3],
      },
      {
        name: "Mais vendidos",
        headers: ["Item", "Quantidade", "Faturou", "Lucro"],
        rows: report.topItems.map((i) => [i.name, i.quantity, reais(i.total), reais(i.profit)]),
        currencyColumns: [2, 3],
      },
      {
        name: "Pagamentos",
        headers: ["Forma", "Total"],
        rows: report.payments.map((p) => [p.method, reais(p.total)]),
        currencyColumns: [1],
      },
      {
        name: "Compras",
        headers: ["Categoria", "Total"],
        rows: report.purchaseCategories.map((c) => [c.category, reais(c.total)]),
        currencyColumns: [1],
      },
    ])

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="fechamento-${period.type}-${period.start}.xlsx"`,
      },
    })
  } catch (error) {
    if (error instanceof ForbiddenError) return forbiddenResponse(error.message)
    console.error(error)
    return NextResponse.json({ error: "Erro ao exportar" }, { status: 500 })
  }
}
