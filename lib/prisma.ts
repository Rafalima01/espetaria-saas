import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "@/lib/generated/prisma/client"

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

function createClient() {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error("DATABASE_URL não está definida. Veja .env.example.")
  }
  const adapter = new PrismaPg({
    connectionString,
    // Em ambiente serverless (Vercel) cada instância abre poucas conexões; o
    // pooler do banco (Neon) junta todas elas.
    max: Number(process.env.DB_POOL_MAX) || (process.env.VERCEL ? 3 : 10),
  })
  return new PrismaClient({ adapter })
}

export const prisma = globalForPrisma.prisma ?? createClient()

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma
