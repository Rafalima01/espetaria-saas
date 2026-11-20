import "dotenv/config";
import { defineConfig } from "prisma/config";

// Migrações precisam de conexão direta com o banco (o endereço "pooled" do Neon
// não aceita o travamento que o migrate usa). Em runtime o app usa DATABASE_URL.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: process.env["DATABASE_URL_UNPOOLED"] ?? process.env["DATABASE_URL"],
  },
});
