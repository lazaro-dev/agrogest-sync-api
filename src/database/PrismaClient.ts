import env from "@/config/env";
import { PrismaClient } from "@prisma/client";

declare global {
  var prisma: PrismaClient;
}

const PrismaClientService = global.prisma || new PrismaClient({
  log: env.NODE_ENV === "test" ? ["error"] : ["error", "info", "query", "warn"],
})

if (env.NODE_ENV === 'development') global.prisma = PrismaClientService

export { PrismaClientService }