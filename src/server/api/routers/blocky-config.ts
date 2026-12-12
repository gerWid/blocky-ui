import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";
import { BlockyConfigError } from "~/server/blocky-config/document";

const errorCodes = {
  "invalid-yaml": "BAD_REQUEST",
  "invalid-config": "BAD_REQUEST",
  conflict: "CONFLICT",
  "not-found": "NOT_FOUND",
  forbidden: "FORBIDDEN",
  "restart-failed": "INTERNAL_SERVER_ERROR",
  "rolled-back": "INTERNAL_SERVER_ERROR",
  docker: "SERVICE_UNAVAILABLE",
} as const satisfies Record<BlockyConfigError["code"], TRPCError["code"]>;

async function translateErrors<T>(task: () => Promise<T>) {
  try {
    return await task();
  } catch (error) {
    if (error instanceof BlockyConfigError) {
      // biome-ignore lint/style/useErrorCause: TRPCError takes the cause in its options object.
      throw new TRPCError({
        code: errorCodes[error.code],
        message: error.message,
        cause: error,
      });
    }
    throw error;
  }
}

const serverInput = z.object({ serverId: z.string().min(1) });
const fileInput = serverInput.extend({ path: z.string().min(1) });
const backupInput = serverInput.extend({
  id: z.string().min(1),
  path: z.string().min(1).optional(),
});

export const blockyConfigRouter = createTRPCRouter({
  read: publicProcedure
    .input(serverInput)
    .query(({ ctx, input }) =>
      translateErrors(() => ctx.blockyConfig.read(input.serverId)),
    ),
  saveValues: publicProcedure
    .input(
      serverInput.extend({
        hash: z.string(),
        values: z.record(z.string(), z.unknown()),
      }),
    )
    .mutation(({ ctx, input }) =>
      translateErrors(() =>
        ctx.blockyConfig.saveValues(input.serverId, input.hash, input.values),
      ),
    ),
  saveText: publicProcedure
    .input(serverInput.extend({ hash: z.string(), text: z.string() }))
    .mutation(({ ctx, input }) =>
      translateErrors(() =>
        ctx.blockyConfig.saveText(input.serverId, input.hash, input.text),
      ),
    ),
  restart: publicProcedure
    .input(serverInput)
    .mutation(({ ctx, input }) =>
      translateErrors(() => ctx.blockyConfig.restart(input.serverId)),
    ),
  readFile: publicProcedure
    .input(fileInput)
    .query(({ ctx, input }) =>
      translateErrors(() =>
        ctx.blockyConfig.readListFile(input.serverId, input.path),
      ),
    ),
  writeFile: publicProcedure
    .input(
      fileInput.extend({
        content: z.string().max(50_000_000),
        hash: z.string(),
      }),
    )
    .mutation(({ ctx, input }) =>
      translateErrors(() =>
        ctx.blockyConfig.writeListFile(
          input.serverId,
          input.path,
          input.content,
          input.hash,
        ),
      ),
    ),
  backups: publicProcedure
    .input(serverInput.extend({ path: z.string().min(1).optional() }))
    .query(({ ctx, input }) =>
      translateErrors(() =>
        ctx.blockyConfig.backups(input.serverId, input.path),
      ),
    ),
  readBackup: publicProcedure
    .input(backupInput)
    .query(({ ctx, input }) =>
      translateErrors(() =>
        ctx.blockyConfig.readBackup(input.serverId, input.id, input.path),
      ),
    ),
  restoreBackup: publicProcedure
    .input(backupInput)
    .mutation(({ ctx, input }) =>
      translateErrors(() =>
        ctx.blockyConfig.restoreBackup(input.serverId, input.id, input.path),
      ),
    ),
});
