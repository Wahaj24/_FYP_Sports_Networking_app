import { PrismaPg } from "@prisma/adapter-pg";
import { env } from "./env";

const { PrismaClient } = require("@prisma/client");
type PrismaClientInstance = InstanceType<typeof PrismaClient>;

declare global {
  // eslint-disable-next-line no-var
  var prisma: PrismaClientInstance | undefined;
}

export const prisma =
  global.prisma ||
  new PrismaClient(
    env.DATABASE_URL
      ? {
          adapter: new PrismaPg({ connectionString: env.DATABASE_URL }),
          log: env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
        }
      : {
          log: env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
        }
  );

if (env.NODE_ENV !== "production") {
  global.prisma = prisma;
}
