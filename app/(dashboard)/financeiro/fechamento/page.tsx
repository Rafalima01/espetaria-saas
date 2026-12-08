import Link from "next/link"
import {
  CalendarDays,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Download,
  Printer,
  Receipt,
  ShoppingCart,
  Trophy,
  TrendingUp,
} from "lucide-react"
import { SummaryCard } from "@/components/dashboard/summary-card"
import { PageHeader } from "@/components/layout/page-header"
import { SectionTitle } from "@/components/layout/section-title"
import { FinanceiroNav } from "@/components/financeiro/financeiro-nav"
import { ClosingChart } from "@/components/financeiro/closing-chart"
import { BarList } from "@/components/financeiro/closing-bar-list"
import { buttonVariants } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { StatusPill } from "@/components/ui/status-pill"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { getClosingReport } from "@/lib/reports/getClosingReport"
import { BUSINESS_DAY_START_HOUR, businessDayKey, resolvePeriod } from "@/lib/reports/period"
import { centsToBRL } from "@/lib/money"
import { cn } from "@/lib/utils"

export const dynamic = "force-dynamic"

const TYPE_TABS = [
  { type: "semana", label: "Semana" },
  { type: "mes", label: "Mês" },
  { type: "ano", label: "Ano" },
] as const

function changeHint(change: number | null, previous: string) {
  if (change === null) return "Sem período anterior para comparar"
  const arrow = change > 0 ? "▲" : change < 0 ? "▼" : "="
  return `${arrow} ${Math.abs(change).toLocaleString("pt-BR")}% (antes ${previous})`
}

function Panel({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <Card className="min-w-0 gap-4 p-4 sm:p-5">
      <SectionTitle title={title} description={description} />
      {children}
    </Card>
  )
}

function Line({ label, value, strong, muted }: { label: string; value: string; strong?: boolean; muted?: boolean }) {
  return (
    <div
      className={cn(
        "flex items-baseline justify-between gap-3 text-sm",
        strong && "border-t pt-2 text-base font-semibold",
        muted && "text-muted-foreground"
      )}
    >
      <span>{label}</span>
      <span className="shrink-0 tabular-nums">{value}</span>
    </div>
  )
}

export default async function FechamentoPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string; data?: string }>
}) {
  const { periodo, data } = await searchParams
  const period = resolvePeriod(periodo, data)
  const report = await getClosingReport(period)
  const { totals, comparison, records, cash } = report

  const today = businessDayKey(new Date())
  const query = `periodo=${period.type}&data=${period.start}`
  const hrefFor = (type: string, ref: string) => `/financeiro/fechamento?periodo=${type}&data=${ref}`
  // Ao trocar de tipo, mantém o ponto do tempo que está na tela.
  const anchor = period.end <= today ? period.start : today
  const nextDisabled = period.nextStart > today
  const periodName = { semana: "semana", mes: "mês", ano: "ano" }[period.type]
  const isYear = period.type === "ano"
  const chartData = isYear ? report.months : report.days
  const chartBest = isYear ? report.bestMonth : report.bestDay

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Financeiro"
        description="Fechamento da semana, do mês e do ano"
        actions={
          <>
            <a href={`/api/reports/closing/export?${query}`} className={buttonVariants({ variant: "outline" })}>
              <Download /> Excel
            </a>
            <Link
              href={`/financeiro/fechamento/imprimir?${query}`}
              target="_blank"
              className={buttonVariants({ variant: "outline" })}
            >
              <Printer /> Imprimir ou PDF
            </Link>
          </>
        }
      />

      <FinanceiroNav />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Tipo de fechamento" className="flex w-fit gap-1 rounded-full bg-secondary p-1">
          {TYPE_TABS.map((tab) => (
            <Link
              key={tab.type}
              href={hrefFor(tab.type, anchor)}
              aria-current={period.type === tab.type ? "page" : undefined}
              className={cn(
                "rounded-full px-4 py-1.5 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary",
                period.type === tab.type
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {tab.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href={hrefFor(period.type, period.previousStart)}
            aria-label={`Ver ${periodName} anterior`}
            className={buttonVariants({ variant: "outline", size: "icon" })}
          >
            <ChevronLeft />
          </Link>
          <div className="flex min-w-40 flex-col items-center gap-1">
            <span className="text-sm font-semibold">{period.label}</span>
            {report.inProgress && <StatusPill tone="warning">Em andamento</StatusPill>}
          </div>
          {nextDisabled ? (
            <span
              aria-hidden
              className={cn(buttonVariants({ variant: "outline", size: "icon" }), "pointer-events-none opacity-40")}
            >
              <ChevronRight />
            </span>
          ) : (
            <Link
              href={hrefFor(period.type, period.nextStart)}
              aria-label={`Ver próximo período`}
              className={buttonVariants({ variant: "outline", size: "icon" })}
            >
              <ChevronRight />
            </Link>
          )}
        </div>
      </div>

      <Panel
        title="Resumo"
        description={
          report.inProgress
            ? `Parcial até hoje, comparado com o mesmo número de dias (${comparison.label})`
            : `Comparado com ${comparison.label}`
        }
      >
        <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm marker:text-primary">
          {report.summary.map((sentence) => (
            <li key={sentence}>{sentence}</li>
          ))}
        </ul>
      </Panel>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <SummaryCard
          highlight
          title="Faturamento"
          value={centsToBRL(totals.revenue)}
          icon={CircleDollarSign}
          hint={changeHint(comparison.revenueChange, centsToBRL(comparison.revenue))}
        />
        <SummaryCard
          title="Vendas"
          value={String(totals.count)}
          icon={ShoppingCart}
          hint={changeHint(comparison.countChange, String(comparison.count))}
        />
        <SummaryCard
          title="Ticket médio"
          value={centsToBRL(totals.ticket)}
          icon={Receipt}
          hint={changeHint(comparison.ticketChange, centsToBRL(comparison.ticket))}
        />
        <SummaryCard
          title="Lucro bruto"
          value={centsToBRL(totals.grossProfit)}
          icon={TrendingUp}
          hint={changeHint(comparison.profitChange, centsToBRL(comparison.profit))}
        />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <SummaryCard
          title="Melhor dia"
          value={report.bestDay ? centsToBRL(report.bestDay.total) : "—"}
          icon={Trophy}
          hint={report.bestDay?.label ?? "Sem vendas"}
        />
        <SummaryCard
          title="Melhor dia da semana"
          value={report.bestWeekday?.name ?? "—"}
          icon={CalendarDays}
          hint={report.bestWeekday ? `Média de ${centsToBRL(report.bestWeekday.average)} por dia` : "Sem vendas"}
        />
        {isYear ? (
          <SummaryCard
            title="Melhor mês do ano"
            value={report.bestMonth ? centsToBRL(report.bestMonth.total) : "—"}
            icon={CalendarRange}
            hint={report.bestMonth?.label ?? "Sem vendas"}
          />
        ) : (
          <SummaryCard
            title="Média por dia aberto"
            value={centsToBRL(totals.dailyAverage)}
            icon={CalendarRange}
            hint={`${totals.openDays} ${totals.openDays === 1 ? "dia" : "dias"} com venda`}
          />
        )}
        {period.type === "semana" ? (
          <SummaryCard
            title="Dia mais fraco"
            value={report.worstDay ? centsToBRL(report.worstDay.total) : "—"}
            icon={CalendarDays}
            hint={report.worstDay?.label ?? "Precisa de pelo menos 2 dias"}
          />
        ) : (
          <SummaryCard
            title={isYear ? "Melhor semana do ano" : "Melhor semana do mês"}
            value={report.bestWeek ? centsToBRL(report.bestWeek.total) : "—"}
            icon={Trophy}
            hint={report.bestWeek?.label ?? "Sem vendas"}
          />
        )}
      </div>

      <Panel title={isYear ? "Faturamento por mês" : "Faturamento por dia"}>
        <ClosingChart data={chartData} bestKey={chartBest?.key} />
      </Panel>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel
          title="Dias da semana"
          description={
            period.type === "semana"
              ? "Média por dia nas últimas 8 semanas"
              : "Média por dia em que houve venda"
          }
        >
          <BarList
            rows={report.weekdays.map((w) => ({
              label: w.name,
              value: w.average,
              hint: w.days
                ? `${w.count} ${w.count === 1 ? "venda" : "vendas"} em ${w.days} ${w.days === 1 ? "dia" : "dias"}, total ${centsToBRL(w.total)}`
                : undefined,
            }))}
          />
        </Panel>
        {isYear ? (
          <Panel title="Meses do ano">
            <BarList
              rows={report.months.map((m) => ({
                label: m.shortLabel,
                value: m.total,
                hint: m.count ? `${m.count} ${m.count === 1 ? "venda" : "vendas"}` : undefined,
              }))}
            />
          </Panel>
        ) : (
          <Panel title={period.type === "semana" ? "Dia a dia" : "Semanas do mês"}>
            <BarList
              rows={(period.type === "semana" ? report.days : report.weeks).map((b) => ({
                label: period.type === "semana" ? b.label : b.shortLabel,
                value: b.total,
                hint: b.count ? `${b.count} ${b.count === 1 ? "venda" : "vendas"}` : undefined,
              }))}
            />
          </Panel>
        )}
      </div>

      <SectionTitle title="Recordes" description="Últimos 12 meses até o período escolhido" />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <SummaryCard
          title="Maior dia"
          value={records.day ? centsToBRL(records.day.total) : "—"}
          icon={Trophy}
          hint={records.day?.label ?? "Sem vendas"}
        />
        <SummaryCard
          title="Melhor semana"
          value={records.week ? centsToBRL(records.week.total) : "—"}
          icon={Trophy}
          hint={records.week ? `${records.week.shortLabel}/${records.week.key.slice(0, 4)}` : "Sem vendas"}
        />
        <SummaryCard
          title="Melhor mês"
          value={records.month ? centsToBRL(records.month.total) : "—"}
          icon={Trophy}
          hint={records.month?.label ?? "Sem vendas"}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel title="Mês a mês">
          {records.months.length ? (
            <ClosingChart data={records.months} bestKey={records.month?.key} />
          ) : (
            <p className="text-sm text-muted-foreground">Sem vendas registradas.</p>
          )}
        </Panel>
        <Panel title="5 melhores semanas">
          <BarList
            empty="Sem vendas registradas."
            rows={records.weeks.map((w, i) => ({
              label: `${i + 1}º · ${w.shortLabel}/${w.key.slice(0, 4)}`,
              value: w.total,
            }))}
          />
        </Panel>
      </div>

      <SectionTitle title="Dinheiro" description={period.label} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel title="Resultado" description="O que o bar ganhou no período">
          <div className="flex flex-col gap-2">
            <Line label="Faturamento (inclui fiado)" value={centsToBRL(totals.revenue)} />
            <Line label="Custo do que foi vendido" value={`- ${centsToBRL(totals.cost)}`} />
            <Line
              label={`Lucro bruto (${totals.margin.toLocaleString("pt-BR")}%)`}
              value={centsToBRL(totals.grossProfit)}
              strong
            />
            <Line label="Contas que vencem no período" value={`- ${centsToBRL(totals.billsTotal)}`} />
            {totals.billsPending > 0 && (
              <Line label="Dessas, ainda não pagas" value={centsToBRL(totals.billsPending)} muted />
            )}
            <Line label="Resultado estimado" value={centsToBRL(totals.result)} strong />
          </div>
        </Panel>
        <Panel title="Caixa" description="Dinheiro que de fato entrou e saiu">
          <div className="flex flex-col gap-2">
            <Line label="Recebido nas vendas" value={centsToBRL(cash.received)} />
            <Line label="Fiado recebido" value={centsToBRL(cash.fiadoReceived)} />
            <Line label="Compras" value={`- ${centsToBRL(cash.purchases)}`} />
            <Line label="Contas pagas" value={`- ${centsToBRL(cash.billsPaid)}`} />
            <Line label="Saldo do período" value={centsToBRL(cash.balance)} strong />
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel title="Formas de pagamento">
          <BarList rows={report.payments.map((p) => ({ label: p.method, value: p.total }))} />
        </Panel>
        <Panel title="Compras por categoria">
          <BarList
            empty="Nenhuma compra registrada no período."
            rows={report.purchaseCategories.map((c) => ({ label: c.category, value: c.total }))}
          />
        </Panel>
        <Panel title="Pontos de atenção">
          <div className="flex flex-col gap-2">
            <Line label="Vendido no fiado" value={centsToBRL(totals.fiadoSold)} />
            <Line label="Descontos na conta" value={centsToBRL(totals.discounts)} />
            <Line label="Perdas e quebras (custo)" value={centsToBRL(totals.losses)} />
            <Line
              label={`Vendas canceladas (${totals.cancelledCount})`}
              value={centsToBRL(totals.cancelledTotal)}
            />
            {report.peakHours.length > 0 && (
              <Line label="Horários mais fortes" value={report.peakHours.map((h) => h.label).join(", ")} />
            )}
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="min-w-0 gap-0 p-0 xl:col-span-2">
          <div className="p-4 sm:p-5">
            <SectionTitle title="Mais vendidos" description="10 itens que mais faturaram" />
          </div>
          {report.topItems.length === 0 ? (
            <p className="px-5 pb-5 text-sm text-muted-foreground">Sem vendas no período.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Item</TableHead>
                  <TableHead className="text-right">Qtd.</TableHead>
                  <TableHead className="text-right">Faturou</TableHead>
                  <TableHead className="text-right">Lucro</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {report.topItems.map((item) => (
                  <TableRow key={item.name}>
                    <TableCell className="whitespace-normal">{item.name}</TableCell>
                    <TableCell className="text-right tabular-nums">{item.quantity}</TableCell>
                    <TableCell className="text-right tabular-nums">{centsToBRL(item.total)}</TableCell>
                    <TableCell className="text-right tabular-nums">{centsToBRL(item.profit)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
        <Panel title="Dão mais lucro">
          <BarList rows={report.topProfit.map((i) => ({ label: i.name, value: Math.max(0, i.profit) }))} />
        </Panel>
      </div>

      <p className="text-xs text-muted-foreground">
        O dia do bar vira às {BUSINESS_DAY_START_HOUR}h: venda feita de madrugada conta no dia anterior, por isso
        os números por dia podem diferir um pouco do Dashboard. A semana vai de segunda a domingo. O lucro bruto
        usa o preço de compra cadastrado na hora de cada venda; as compras entram só no Caixa, para não contar o
        mesmo custo duas vezes.
      </p>
    </div>
  )
}
