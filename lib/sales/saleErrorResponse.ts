import { NextResponse } from "next/server"
import { InsufficientStockError, CustomerBlockedError } from "@/lib/sales/completeSale"
import { InsufficientBottleStockError, InvalidVolumeError } from "@/lib/bottles/consumeVolume"
import {
  BottleNotFoundError,
  ProductNotFractionalError,
  DosePriceNotConfiguredError,
  FullBottlePriceNotConfiguredError,
} from "@/lib/bottles/computeDoseSaleItem"
import { RecipeNotFoundError } from "@/lib/recipes/computeRecipeSaleItem"
import { forbiddenResponse, ForbiddenError } from "@/lib/auth-guards"

/** Traduz os erros de uma venda (PDV ou comanda) para a resposta da API. */
export function saleErrorResponse(error: unknown, fallback = "Erro ao finalizar venda") {
  if (error instanceof ForbiddenError) return forbiddenResponse(error.message)
  if (
    error instanceof InsufficientStockError ||
    error instanceof InsufficientBottleStockError
  ) {
    return NextResponse.json({ error: error.message }, { status: 409 })
  }
  if (error instanceof CustomerBlockedError) {
    return NextResponse.json({ error: error.message }, { status: 403 })
  }
  if (
    error instanceof BottleNotFoundError ||
    error instanceof ProductNotFractionalError ||
    error instanceof DosePriceNotConfiguredError ||
    error instanceof FullBottlePriceNotConfiguredError ||
    error instanceof RecipeNotFoundError ||
    error instanceof InvalidVolumeError
  ) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }
  if (error instanceof Error && error.message === "PAYMENTS_MISMATCH") {
    return NextResponse.json(
      { error: "A soma dos pagamentos não corresponde ao total da venda." },
      { status: 400 }
    )
  }
  if (error instanceof Error && error.message === "CUSTOMER_NOT_FOUND") {
    return NextResponse.json({ error: "Cliente fiado não encontrado" }, { status: 404 })
  }
  console.error(error)
  return NextResponse.json({ error: fallback }, { status: 500 })
}
