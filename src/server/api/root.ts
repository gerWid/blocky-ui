import { blockyConfigRouter } from "~/server/api/routers/blocky-config";
import { logsRouter } from "~/server/api/routers/logs";
import { serversRouter } from "~/server/api/routers/servers";
import { createTRPCRouter } from "~/server/api/trpc";

export const appRouter = createTRPCRouter({
  servers: serversRouter,
  logs: logsRouter,
  blockyConfig: blockyConfigRouter,
});

export type AppRouter = typeof appRouter;
