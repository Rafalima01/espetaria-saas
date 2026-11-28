import { notFound } from "next/navigation"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { TableOrderScreen } from "@/components/orders/table-order-screen"

export const dynamic = "force-dynamic"

export default async function MesaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [session, table, products, recipes] = await Promise.all([
    auth(),
    prisma.diningTable.findUnique({
      where: { id },
      include: {
        orders: {
          where: { status: { in: ["OPEN", "BILL_REQUESTED"] } },
          include: {
            items: {
              where: { cancelledAt: null },
              include: { createdBy: { select: { name: true } } },
              orderBy: { createdAt: "asc" },
            },
          },
        },
      },
    }),
    prisma.product.findMany({
      where: { active: true },
      include: { dosePrices: { include: { doseSize: true } } },
      orderBy: { name: "asc" },
    }),
    prisma.recipe.findMany({
      where: { active: true },
      include: { cupProduct: true },
      orderBy: { name: "asc" },
    }),
  ])
  if (!table?.active) notFound()
  const order = table.orders[0]

  return (
    <TableOrderScreen
      table={{ id: table.id, number: table.number, label: table.label }}
      order={
        order
          ? {
              id: order.id,
              billRequested: order.status === "BILL_REQUESTED",
              openedAt: order.openedAt.toISOString(),
              items: order.items.map((i) => ({
                id: i.id,
                name: i.name,
                quantity: i.quantity,
                unitPrice: i.unitPrice,
                note: i.note,
                delivered: i.delivered,
                waiter: i.createdBy.name,
              })),
            }
          : null
      }
      canCancel={session?.user?.role !== "WAITER"}
      products={products}
      recipes={recipes}
    />
  )
}
