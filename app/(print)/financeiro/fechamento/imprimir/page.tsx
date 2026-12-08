import { redirect } from "next/navigation"
import { auth } from "@/auth"
import { PrintTrigger } from "@/components/fiado/print-trigger"
import { getClosingReport } from "@/lib/reports/getClosingReport"
import { resolvePeriod } from "@/lib/reports/period"
import { centsToBRL } from "@/lib/money"

export const dynamic = "force-dynamic"

function Section({ title, rows, head }: { title: string; head: string[]; rows: (string | number)[][] }) {
  if (rows.length === 0) return null
  return (
    <section className="mb-5 break-inside-avoid">
      <h2 className="mb-1 text-base font-semibold">{title}</h2>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-gray-400">
            {head.map((cell, i) => (
              <th key={cell} className={i === 0 ? "py-1 pr-2 text-left" : "py-1 pl-2 text-right"}>
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={String(row[0])} className="border-b border-gray-200">
              {row.map((cell, i) => (
                <td key={i} className={i === 0 ? "py-1 pr-2" : "py-1 pl-2 text-right tabular-nums"}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

export default async function ImprimirFechamentoPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string; data?: string }>
}) {
  const session = await auth()
  if (!session?.user || !["ADMIN", "MANAGER"].includes(session.user.role)) redirect("/login")

  const { periodo, data } = await searchParams
  const period = resolvePeriod(periodo, data)
  const report = await getClosingReport(period)
  const { totals, cash, records } = report
  const isYear = period.type === "ano"

  return (
    <div className="mx-auto max-w-3xl">
      <PrintTrigger />
      <h1 className="text-xl font-semibold">JP Espeto Bar — Fechamento</h1>
      <p className="mb-4 text-sm text-gray-600">
        {period.label}
        {report.inProgress ? " (parcial, até hoje)" : ""}
      </p>

      <ul className="mb-5 list-disc pl-5 text-sm">
        {report.summary.map((sentence) => (
          <li key={sentence}>{sentence}</li>
        ))}
      </ul>

      <Section
        title="Resultado"
        head={["Item", "Valor"]}
        rows={[
          ["Faturamento", centsToBRL(totals.revenue)],
          ["Vendas", totals.count],
          ["Ticket médio", centsToBRL(totals.ticket)],
          ["Custo do que foi vendido", centsToBRL(totals.cost)],
          ["Lucro bruto", centsToBRL(totals.grossProfit)],
          ["Contas que vencem no período", centsToBRL(totals.billsTotal)],
          ["Resultado estimado", centsToBRL(totals.result)],
        ]}
      />
      <Section
        title="Caixa"
        head={["Item", "Valor"]}
        rows={[
          ["Recebido nas vendas", centsToBRL(cash.received)],
          ["Fiado recebido", centsToBRL(cash.fiadoReceived)],
          ["Compras", centsToBRL(cash.purchases)],
          ["Contas pagas", centsToBRL(cash.billsPaid)],
          ["Saldo do período", centsToBRL(cash.balance)],
        ]}
      />
      <Section
        title={isYear ? "Mês a mês" : "Dia a dia"}
        head={[isYear ? "Mês" : "Dia", "Vendas", "Faturamento"]}
        rows={(isYear ? report.months : report.days).map((b) => [b.label, b.count, centsToBRL(b.total)])}
      />
      {period.type === "mes" && (
        <Section
          title="Semanas do mês"
          head={["Semana", "Vendas", "Faturamento"]}
          rows={report.weeks.map((w) => [w.shortLabel, w.count, centsToBRL(w.total)])}
        />
      )}
      <Section
        title={period.type === "semana" ? "Dias da semana (últimas 8 semanas)" : "Dias da semana"}
        head={["Dia", "Média", "Total"]}
        rows={report.weekdays
          .filter((w) => w.days > 0)
          .map((w) => [w.name, centsToBRL(w.average), centsToBRL(w.total)])}
      />
      <Section
        title="Recordes dos últimos 12 meses"
        head={["Recorde", "Quando", "Faturamento"]}
        rows={[
          ...(records.day ? [["Maior dia", records.day.label, centsToBRL(records.day.total)]] : []),
          ...(records.week
            ? [["Melhor semana", `${records.week.shortLabel}/${records.week.key.slice(0, 4)}`, centsToBRL(records.week.total)]]
            : []),
          ...(records.month ? [["Melhor mês", records.month.label, centsToBRL(records.month.total)]] : []),
        ]}
      />
      <Section
        title="Mais vendidos"
        head={["Item", "Qtd.", "Faturou", "Lucro"]}
        rows={report.topItems.map((i) => [i.name, i.quantity, centsToBRL(i.total), centsToBRL(i.profit)])}
      />
      <Section
        title="Formas de pagamento"
        head={["Forma", "Valor"]}
        rows={report.payments.map((p) => [p.method, centsToBRL(p.total)])}
      />
      <Section
        title="Compras por categoria"
        head={["Categoria", "Valor"]}
        rows={report.purchaseCategories.map((c) => [c.category, centsToBRL(c.total)])}
      />
    </div>
  )
}
