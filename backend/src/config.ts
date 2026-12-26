import 'dotenv/config';
import { z } from 'zod';
const schema = z.object({
  PORT: z.coerce.number().default(4000),
  MONGODB_URI: z.string().min(1),
  JWT_SECRET: z.string().min(32),
  FRONTEND_ORIGIN: z.string().default('http://localhost:5173'),
  PUBLIC_BACKEND_URL: z.string().url().default('http://localhost:4000'),
  GROQ_API_KEY: z.string().optional(),
  LLM_PROVIDER: z.enum(['groq','gemini']).default('groq'),
  GROQ_FALLBACK_MODELS: z.string().default('openai/gpt-oss-120b,qwen/qwen3.8-27b'),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default('gemini-2.5-flash'),
  LLM_FALLBACK_PROVIDER: z.enum(['none','groq','gemini']).default('none'),
  GROQ_MODEL: z.string().default('openai/gpt-oss-20b'),
  SEED_CATALOGUE: z.enum(['true','false']).default('false').transform(v=>v==='true'),
  GOOGLE_MAPS_SERVER_API_KEY:z.string().optional(),
  IMAGE_PROVIDER:z.enum(['commons','mealdb','none']).default('commons'),
  IMAGE_CACHE_HOURS:z.coerce.number().positive().default(168),
  MEALDB_API_KEY:z.string().default('1'),
  MEALDB_BASE_URL:z.string().url().default('https://www.themealdb.com/api/json/v1'),
  MEALDB_PRODUCTION_AUTHORIZED:z.enum(['true','false']).default('false').transform(v=>v==='true'),
  DELIVERY_SPEED_KMH: z.coerce.number().positive().default(20),
  SIM_STEP_SECONDS: z.coerce.number().positive().default(60)
});
export const config = schema.parse(process.env);

