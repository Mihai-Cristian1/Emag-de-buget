import { z } from 'zod';

export const PLATFORM_VALUES = [
  'STEAM',
  'EPIC',
  'GOG',
  'PLAYSTATION',
  'XBOX',
  'NINTENDO',
  'OTHER',
] as const;

export const platformSchema = z.enum(PLATFORM_VALUES);

export const shopCreateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Shop name must be at least 2 characters long.')
    .max(80, 'Shop name must be at most 80 characters long.'),
  description: z
    .string()
    .trim()
    .max(500, 'Description must be at most 500 characters long.')
    .default(''),
});

export const shopUpdateSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Shop name must be at least 2 characters long.')
      .max(80, 'Shop name must be at most 80 characters long.')
      .optional(),
    description: z
      .string()
      .trim()
      .max(500, 'Description must be at most 500 characters long.')
      .optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'At least one field must be provided.',
  });

export const listingCreateSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Title must be at least 2 characters long.')
    .max(120, 'Title must be at most 120 characters long.'),
  platform: platformSchema,
  description: z
    .string()
    .trim()
    .max(1000, 'Description must be at most 1000 characters long.')
    .default(''),
  basePriceCents: z
    .number()
    .int('Base price must be an integer number of cents.')
    .positive('Base price must be greater than zero.')
    .max(100_000_000, 'Base price is too large.'),
  stock: z
    .number()
    .int('Stock must be an integer.')
    .min(0, 'Stock cannot be negative.')
    .max(1_000_000, 'Stock is too large.')
    .default(0),
  isActive: z.boolean().optional().default(true),
});

export const listingUpdateSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, 'Title must be at least 2 characters long.')
      .max(120, 'Title must be at most 120 characters long.')
      .optional(),
    platform: platformSchema.optional(),
    description: z
      .string()
      .trim()
      .max(1000, 'Description must be at most 1000 characters long.')
      .optional(),
    basePriceCents: z
      .number()
      .int('Base price must be an integer number of cents.')
      .positive('Base price must be greater than zero.')
      .max(100_000_000, 'Base price is too large.')
      .optional(),
    stock: z
      .number()
      .int('Stock must be an integer.')
      .min(0, 'Stock cannot be negative.')
      .max(1_000_000, 'Stock is too large.')
      .optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'At least one field must be provided.',
  });

export const catalogQuerySchema = z.object({
  search: z
    .string()
    .trim()
    .max(100, 'Search query is too long.')
    .optional(),
  platform: platformSchema.optional(),
  shopId: z.coerce
    .number()
    .int('Shop id must be an integer.')
    .positive('Shop id must be positive.')
    .optional(),
});

export type ShopCreateInput = z.infer<typeof shopCreateSchema>;
export type ShopUpdateInput = z.infer<typeof shopUpdateSchema>;
export type ListingCreateInput = z.infer<typeof listingCreateSchema>;
export type ListingUpdateInput = z.infer<typeof listingUpdateSchema>;
export type CatalogFilters = z.infer<typeof catalogQuerySchema>;
