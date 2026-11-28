import { z } from "zod"

export const purchaseSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida"),
  description: z.string().trim().min(1, "Descreva o que foi comprado").max(160),
  category: z.string().trim().min(1, "Escolha a categoria").max(60),
  quantity: z.number().positive("Quantidade inválida").max(1_000_000),
  unit: z.string().trim().min(1).max(10),
  total: z.number().int().min(1, "Informe quanto foi").max(100_000_000),
  supplier: z.string().max(120).optional().or(z.literal("")),
  paymentMethod: z.enum(["PIX", "CASH", "CREDIT", "DEBIT", "VOUCHER"]).optional(),
  note: z.string().max(500).optional().or(z.literal("")),
  // Opcional: dar entrada no estoque de um produto junto com a compra.
  productId: z.string().min(1).optional(),
  stockAdded: z.number().int().min(0).max(100_000).default(0),
})

// Na edição o vínculo com o estoque não muda (para mexer, exclua e lance de novo).
export const purchaseUpdateSchema = purchaseSchema.omit({ productId: true, stockAdded: true })

export type PurchaseInput = z.infer<typeof purchaseSchema>
