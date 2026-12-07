
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),

  PORT: z.string().default("8080"),
  HOST: z.string().default("0.0.0.0"),

  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(1),
});

const env = schema.parse(process.env);

export default env;
