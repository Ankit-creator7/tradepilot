import { z } from 'zod';

export const registerSchema = z.object({
  email: z.string().trim().email('Invalid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long')
    .max(128, 'Password cannot exceed 128 characters'),
  name: z.string().trim().max(100).optional().default(''),
  defaultBroker: z
    .enum(['zerodha', 'groww', 'upstox', 'angelone', 'dhan'])
    .optional()
    .default('zerodha'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});
