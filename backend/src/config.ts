import 'dotenv/config';
import { z } from 'zod';
const schema = z.object({
  PORT: z.coerce.number().default(4000),
  MONGODB_URI: z.string().min(1),
  JWT_SECRET: z.string().min(32),
  FRONTEND_ORIGIN: z.string().default('http://localhost:5173'),
  PUBLIC_BACKEND_URL: z.string().url().default('http://localhost:4000'),
  GROQ_API_KEY: z.string().optional(),
  GROQ_MODEL: z.string().default('llama-3.3-70b-versatile'),
  SEED_CATALOGUE: z.enum(['true','false']).default('false').transform(v=>v==='true'),
  DELIVERY_SPEED_KMH: z.coerce.number().positive().default(20),
  SIM_STEP_SECONDS: z.coerce.number().positive().default(60)
});
export const config = schema.parse(process.env);

