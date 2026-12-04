import { z } from 'zod';

export const passwordPolicyMessage = 'Password must be 8–128 characters and contain at least one uppercase letter and one number';

export const passwordSchema = z.string().min(8).max(128).regex(/[A-Z]/).regex(/[0-9]/);
