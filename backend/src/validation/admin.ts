import { z } from 'zod';

export const adminUserUpdateSchema = z
  .object({
    username: z
      .string()
      .trim()
      .min(3, 'Username must be at least 3 characters long.')
      .max(30, 'Username must be at most 30 characters long.')
      .optional(),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email('Email address is not valid.')
      .max(254, 'Email address is too long.')
      .optional(),
    isActive: z.boolean().optional(),
    approvalStatus: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'At least one field must be provided.',
  });

export type AdminUserUpdateInput = z.infer<typeof adminUserUpdateSchema>;
