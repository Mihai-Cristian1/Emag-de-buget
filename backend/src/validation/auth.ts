import { z } from 'zod';

export const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters long.')
    .max(30, 'Username must be at most 30 characters long.'),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Email address is not valid.')
    .max(254, 'Email address is too long.'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long.')
    .max(72, 'Password must be at most 72 characters long.'),
  role: z.enum(['CUSTOMER', 'VENDOR'], {
    message: 'Role must be CUSTOMER or VENDOR.',
  }),
});

export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, 'Email or username is required.')
    .max(254, 'Identifier is too long.'),
  password: z
    .string()
    .min(1, 'Password is required.')
    .max(72, 'Password is too long.'),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
