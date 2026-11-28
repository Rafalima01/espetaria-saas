import { ClipboardList, Crown, Receipt, Wallet } from "lucide-react"
import { prisma } from "@/lib/prisma"
import { PageHeader } from "@/components/layout/page-header"
import { SummaryCard } from "@/components/dashboard/summary-card"
import { FinanceiroNav } from "@/components/financeiro/financeiro-nav"
import { PurchaseSheet } from "@/components/financeiro/purchase-sheet"
import { centsToBRL } from "@/lib/money"
import {
  PURCHASE_CATEGORIES,
  currentMonthKey,
  isMonthKey,
  monthRangeFromKey,
} from "@/lib/purchases/constants"
import { toSaoPauloDayKey } from "@/lib/dates"

export const dynamic = "force-dynamic"

export default async function ComprasPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string }>
}) {
  const { mes } = await searchParams
  const month = isMonthKey(mes) ? mes : currentMonthKey()
  const { start, end } = monthRangeFromKey(month)

  const [purchases, products, usedCategories] = await Promise.all([
    prisma.purchase.findMany({
      where: { date: { gte: start, lt: end } },
      include: { product: { select: { name: true } } },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    }),
    prisma.product.findMany({
      where: { active: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.purchase.findMany({ select: { category: true }, distinct: ["category"] }),
  ])

  const total = purchases.reduce((sum, p) => sum + p.total, 0)
  const byCategory = new Map<string, number>()
  for (const p of purchases) byCategory.set(p.category, (byCategory.get(p.category) ?? 0) + p.total)
  const categoryTotals = [...byCategory.entries()].sort((a, b) => b[1] - a[1])
  const categories = Array.from(
    new Set([...PURCHASE_CATEGORIES, ...usedCategories.map((c) => c.category)])
  )

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Financeiro" description="Custos fixos, compras, fluxo de caixa e relatórios" />
      <FinanceiroNav />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <SummaryCard highlight title="Gasto no mês" value={centsToBRL(total)} icon={Wallet} />
        <SummaryCard title="Compras lançadas" value={String(purchases.length)} icon={ClipboardList} />
        <SummaryCard title="Maior categoria" value={categoryTotals[0]?.[0] ?? "—"} icon={Crown} />
        <SummaryCard
          title="Média por compra"
          value={centsToBRL(purchases.length ? Math.round(total / purchases.length) : 0)}
          icon={Receipt}
        />
      </div>

      <PurchaseSheet
        month={month}
        today={toSaoPauloDayKey(new Date())}
        categories={categories}
        categoryTotals={categoryTotals.map(([category, value]) => ({ category, value }))}
        products={products}
        purchases={purchases.map((p) => ({
          id: p.id,
          date: toSaoPauloDayKey(p.date),
          description: p.description,
          category: p.category,
          quantity: p.quantity,
          unit: p.unit,
          total: p.total,
          supplier: p.supplier ?? "",
          paymentMethod: p.paymentMethod ?? "",
          note: p.note ?? "",
          productName: p.product?.name ?? null,
          stockAdded: p.stockAdded,
        }))}
      />
    </div>
  )
}
