import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { PageHeader } from "@/components/layout/page-header"
import { FloorMap } from "@/components/orders/floor-map"
import { TableManager } from "@/components/orders/table-manager"

export const dynamic = "force-dynamic"

export default async function MesasPage() {
  const [session, tables] = await Promise.all([
    auth(),
    prisma.diningTable.findMany({
      where: { active: true },
      orderBy: { number: "asc" },
      include: {
        orders: {
          where: { status: { in: ["OPEN", "BILL_REQUESTED"] } },
          include: { items: { where: { cancelledAt: null } } },
        },
      },
    }),
  ])
  const canManage = ["ADMIN", "MANAGER"].includes(session?.user?.role ?? "")

  const floor = tables.map((table) => {
    const order = table.orders[0]
    return {
      id: table.id,
      number: table.number,
      label: table.label,
      seats: table.seats,
      status: !order
        ? ("FREE" as const)
        : order.status === "BILL_REQUESTED"
          ? ("BILL" as const)
          : ("BUSY" as const),
      total: order?.items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0) ?? 0,
      pending: order?.items.filter((i) => !i.delivered).reduce((sum, i) => sum + i.quantity, 0) ?? 0,
      openedAt: order?.openedAt.toISOString() ?? null,
    }
  })

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Mesas"
        description="Toque numa mesa para lançar o pedido ou fechar a conta."
        actions={canManage ? <TableManager tables={floor} /> : undefined}
      />
      <FloorMap tables={floor} canManage={canManage} />
    </div>
  )
}
