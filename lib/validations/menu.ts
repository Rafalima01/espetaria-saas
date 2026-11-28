import { z } from "zod"

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((v) => v || null)

export const menuSettingsSchema = z.object({
  title: z.string().trim().min(1, "Informe o nome").max(60),
  subtitle: optionalText(120),
  layout: z.enum(["cards", "lista", "quadro"]),
  showPhotos: z.boolean(),
  whatsapp: optionalText(25),
  footer: optionalText(200),
  published: z.boolean(),
})

export const menuEntrySchema = z.object({
  section: z.string().trim().min(1, "Informe a seção").max(40),
  name: z.string().trim().min(1, "Informe o nome").max(60),
  description: optionalText(200),
  price: z.number().int().min(1).nullable(),
  visible: z.boolean(),
  highlight: z.boolean(),
})

export const menuOrderSchema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(500),
})
