import { defineCollection, z } from "astro:content";

const events = defineCollection({
  type: "data",
  schema: z.object({
    title: z.string(),
    description: z.string().optional(),
    date: z.coerce.date(),
    icon: z.string(),
    link: z
      .object({
        text: z.string(),
        url: z.string(),
      })
      .optional(),
  }),
});

const notes = defineCollection({
  type: "content",
  schema: z.object({
    title: z.string(),
    description: z.string(),
    createdAt: z.coerce.date(),
    updatedAt: z.coerce.date().optional(),
    draft: z.boolean().optional().default(true),
    heroImageUrl: z.string().optional(),
  }),
});

export const collections = {
  events,
  notes,
};
