import { z } from 'zod';

export const addCartItemSchema = z.object({
  listingId: z.number().int('Listing id must be an integer.').positive('Listing id must be positive.'),
  quantity: z
    .number()
    .int('Quantity must be an integer.')
    .min(1, 'Quantity must be at least 1.')
    .max(1_000_000, 'Quantity is too large.'),
});

export const updateCartItemSchema = z.object({
  quantity: z
    .number()
    .int('Quantity must be an integer.')
    .min(1, 'Quantity must be at least 1.')
    .max(1_000_000, 'Quantity is too large.'),
});

export type AddCartItemInput = z.infer<typeof addCartItemSchema>;
export type UpdateCartItemInput = z.infer<typeof updateCartItemSchema>;
