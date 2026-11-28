import { z } from "zod"
import { paymentInputSchema } from "@/lib/validations/sale"

export const orderItemInputSchema = z.object({
  // Gerado no aparelho do garçom: reenviar o mesmo pedido não duplica o item.
  clientKey: z.string().min(8).max(64),
  kind: z.enum(["PRODUCT", "DOSE", "RECIPE"]),
  productId: z.string().min(1).optional(),
  recipeId: z.string().min(1).optional(),
  doseSizeId: z.string().min(1).optional(),
  doseMode: z.enum(["DOSE", "HALF_BOTTLE", "FULL_BOTTLE"]).optional(),
  quantity: z.number().int().min(1).max(999),
  note: z.string().trim().max(200).optional(),
})

export const addOrderItemsSchema = z.object({
  // Comanda que o aparelho via quando o pedido foi montado (null = mesa livre).
  orderId: z.string().min(1).nullable().optional(),
  items: z.array(orderItemInputSchema).min(1).max(100),
})

export const orderActionSchema = z.object({
  action: z.enum(["request_bill", "reopen", "release"]),
})

export const orderItemActionSchema = z.object({
  delivered: z.boolean().optional(),
  cancel: z.literal(true).optional(),
})

export const closeOrderSchema = z.object({
  // Itens que estavam na tela na hora de cobrar.
  itemIds: z.array(z.string().min(1)).min(1),
  discount: z.number().int().min(0).default(0),
  surcharge: z.number().int().min(0).default(0),
  payments: z.array(paymentInputSchema).min(1),
  creditCustomerId: z.string().min(1).optional(),
})

export const addTablesSchema = z.object({
  count: z.number().int().min(1).max(60),
})

export const updateTableSchema = z.object({
  label: z.string().trim().max(30).nullable().optional(),
  seats: z.number().int().min(1).max(99).nullable().optional(),
})

export type OrderItemInput = z.infer<typeof orderItemInputSchema>
