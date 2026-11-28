export const PRODUCT_CATEGORIES = [
  "Espetos",
  "Bebidas - Cerveja",
  "Refrigerantes",
  "Sucos",
  "Doses",
  "Porções",
  "Sobremesas",
  "Copos",
  "Gelo",
  "Whisky",
  "Vodka",
  "Gin",
  "Cachaça",
  "Rum",
  "Tequila",
  "Licor",
  "Energético",
  "Outros",
] as const

export const PRODUCT_TYPE_LABELS: Record<string, string> = {
  SIMPLE: "Produto Simples",
  FRACTIONAL: "Bebida Fracionada (Dose)",
}

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  PIX: "PIX",
  CASH: "Dinheiro",
  CREDIT: "Cartão Crédito",
  DEBIT: "Cartão Débito",
  VOUCHER: "Voucher",
  FIADO: "Fiado",
}

export const STOCK_MOVEMENT_TYPE_LABELS: Record<string, string> = {
  IN: "Entrada",
  OUT: "Saída",
  LOSS: "Perda",
  BREAKAGE: "Quebra",
  ADJUSTMENT: "Ajuste",
  SALE: "Venda",
  RECIPE_SALE: "Venda (receita)",
}

// How many units above minStock still count as "Baixo" (yellow) rather than
// "Normal" (green). Not yet exposed as a per-tenant setting — change here to
// tune it store-wide.
export const LOW_STOCK_BUFFER = 3

export const BOTTLE_CATEGORY_LABELS: Record<string, string> = {
  WHISKY: "Whisky",
  VODKA: "Vodka",
  GIN: "Gin",
  CACHACA: "Cachaça",
  RUM: "Rum",
  TEQUILA: "Tequila",
  LICOR: "Licor",
  ENERGETICO: "Energético",
  REFRIGERANTE: "Refrigerante",
  OUTROS: "Outros",
}

export const BOTTLE_MOVEMENT_TYPE_LABELS: Record<string, string> = {
  IN: "Entrada",
  LOSS: "Perda",
  ADJUSTMENT: "Ajuste",
  OPEN: "Abertura",
  DOSE_SALE: "Venda de dose",
  HALF_BOTTLE_SALE: "Venda meia garrafa",
  FULL_BOTTLE_SALE: "Venda garrafa inteira",
  RECIPE_SALE: "Venda de receita",
  RESTORE: "Estorno",
}

export const FINANCIAL_ENTRY_STATUS_LABELS: Record<string, string> = {
  OPEN: "Em aberto",
  PARTIALLY_PAID: "Parcialmente pago",
  PAID: "Pago",
  CANCELLED: "Cancelado",
}

export const FIXED_COST_CATEGORIES = [
  "Aluguel",
  "Água",
  "Energia Elétrica",
  "Internet",
  "Funcionários",
  "Contabilidade",
  "Sistema",
  "Gás",
  "Telefone",
  "Impostos",
  "Licenças",
  "Marketing",
  "Manutenção",
  "Limpeza",
  "Outros",
] as const

// How many days before a fixed cost's due date it starts showing up as
// "vencendo em breve" rather than just a normal pending item.
export const FIXED_COST_DUE_SOON_DAYS = 5

export const FIXED_COST_RECURRENCE_LABELS: Record<string, string> = {
  WEEKLY: "Semanal",
  BIWEEKLY: "Quinzenal",
  MONTHLY: "Mensal",
  BIMONTHLY: "Bimestral",
  QUARTERLY: "Trimestral",
  SEMIANNUAL: "Semestral",
  ANNUAL: "Anual",
}

// Recurrences anchored to a calendar day-of-month (dueDay applies); WEEKLY/BIWEEKLY
// are anchored to the fixed cost's creation date instead.
export const FIXED_COST_MONTH_FAMILY_RECURRENCES = [
  "MONTHLY",
  "BIMONTHLY",
  "QUARTERLY",
  "SEMIANNUAL",
  "ANNUAL",
] as const
