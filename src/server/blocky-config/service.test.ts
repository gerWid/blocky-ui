import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import type { Server } from "node:http";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SECRET_PLACEHOLDER } from "~/server/blocky-config/document";
import { createBlockyConfigService } from "~/server/blocky-config/service";
import { parseConfiguration } from "~/server/config/schema";

const config = `# Blocky configuration
upstreams:
  groups:
    default:
      - https://dns10.quad9.net/dns-query
blocking:
  denylists:
    ads:
      - https://example.com/ads.txt
  allowlists:
    ads:
      - /app/config/allowlist.txt
  clientGroupsBlock:
    default:
      - ads
queryLog:
  type: mysql
  target: user:secret@tcp(db:3306)/blocky
`;

let directory: string;
let server: Server;
let baseUrl: string;
let restarts: number;
let refreshes: number;
let blockyFails: () => Promise<boolean>;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "blocky-service-"));
  await mkdir(join(directory, "blocky"));
  await writeFile(join(directory, "blocky", "config.yml"), config);
  await writeFile(join(directory, "blocky", "allowlist.txt"), "ok.example\n");
  restarts = 0;
  refreshes = 0;
  blockyFails = async () => false;
  // Plays the Docker Engine API and the Blocky API on one port.
  server = createServer(async (request, response) => {
    const url = request.url ?? "";
    if (url.startsWith("/containers/blocky/restart")) {
      restarts += 1;
      response.writeHead(204).end();
      return;
    }
    if (url.startsWith("/containers/missing/")) {
      response.writeHead(404).end();
      return;
    }
    if (url === "/containers/blocky/json") {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(
        JSON.stringify({
          State: { Running: true, Restarting: false, ExitCode: 0 },
        }),
      );
      return;
    }
    if (url === "/api/blocking/status") {
      if (await blockyFails()) {
        response.writeHead(503).end();
        return;
      }
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ enabled: true }));
      return;
    }
    if (url === "/api/lists/refresh") {
      refreshes += 1;
      response.writeHead(200).end();
      return;
    }
    response.writeHead(404).end();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("The test server has no port");
  }
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterEach(async () => {
  await new Promise((resolve) => server.close(resolve));
  await rm(directory, { recursive: true, force: true });
});

function service(blockyConfig: Record<string, unknown> = {}) {
  return createBlockyConfigService(
    parseConfiguration({
      docker: { url: baseUrl },
      servers: {
        home: {
          url: baseUrl,
          blockyConfig: {
            file: join(directory, "blocky", "config.yml"),
            pathMap: { "/app/config": join(directory, "blocky") },
            backups: 2,
            ...blockyConfig,
          },
        },
      },
    }),
  );
}

const backupFolder = () => join(directory, "blocky", "blocky-ui-backups");

describe("blocky configuration service", () => {
  it("reads the configuration without secrets", async () => {
    const result = await service().read("home");
    expect(result.config?.queryLog).toEqual({
      type: "mysql",
      target: SECRET_PLACEHOLDER,
    });
    expect(result.text).not.toContain("secret");
    expect(result.problems).toEqual([]);
    expect(result.canRestart).toBe(false);
    expect(result.files).toEqual([
      {
        path: "/app/config/allowlist.txt",
        kinds: ["allowlist"],
        groups: ["ads"],
        editable: true,
      },
    ]);
  });

  it("saves changes, keeps secrets and rotates backups", async () => {
    const blocky = service();
    for (const timeout of ["3s", "4s", "5s"]) {
      // biome-ignore lint/performance/noAwaitInLoops: Each save creates the backup the next one rotates.
      const current = await blocky.read("home");
      const result = await blocky.saveValues("home", current.hash, {
        ...current.config,
        upstreams: {
          groups: { default: ["https://dns10.quad9.net/dns-query"] },
          timeout,
        },
      });
      expect(result).toMatchObject({ changed: true, restarted: false });
    }
    const saved = await readFile(
      join(directory, "blocky", "config.yml"),
      "utf8",
    );
    expect(saved).toContain("# Blocky configuration");
    expect(saved).toContain("timeout: 5s");
    expect(saved).toContain("user:secret@tcp(db:3306)/blocky");
    const backups = await blocky.backups("home");
    expect(backups).toHaveLength(2);
    expect(await readdir(backupFolder())).toHaveLength(2);
    expect(await blocky.readBackup("home", backups[0]?.id ?? "")).toContain(
      "timeout: 4s",
    );
  });

  it("rejects stale and invalid changes", async () => {
    const blocky = service();
    const current = await blocky.read("home");
    await expect(
      blocky.saveValues("home", "outdated", { ...current.config }),
    ).rejects.toMatchObject({ code: "conflict" });
    await expect(
      blocky.saveValues("home", current.hash, {
        ...current.config,
        upstreams: { strategy: "fastest" },
      }),
    ).rejects.toMatchObject({ code: "invalid-config" });
    await expect(
      blocky.saveText("home", current.hash, "upstreams: [broken"),
    ).rejects.toMatchObject({ code: "invalid-yaml" });
    expect(
      await readFile(join(directory, "blocky", "config.yml"), "utf8"),
    ).toBe(config);
  });

  it("edits referenced list files and reloads the lists", async () => {
    const blocky = service();
    const file = await blocky.readListFile("home", "/app/config/allowlist.txt");
    expect(file).toMatchObject({ content: "ok.example\n", exists: true });
    const result = await blocky.writeListFile(
      "home",
      "/app/config/allowlist.txt",
      "ok.example\n*.new.example",
      file.hash,
    );
    expect(result.refreshed).toBe(true);
    expect(refreshes).toBe(1);
    expect(
      await readFile(join(directory, "blocky", "allowlist.txt"), "utf8"),
    ).toBe("ok.example\n*.new.example\n");
    const backups = await blocky.backups("home", "/app/config/allowlist.txt");
    expect(backups).toHaveLength(1);
    await blocky.restoreBackup(
      "home",
      backups[0]?.id ?? "",
      "/app/config/allowlist.txt",
    );
    expect(
      await readFile(join(directory, "blocky", "allowlist.txt"), "utf8"),
    ).toBe("ok.example\n");
  });

  it("refuses files the configuration does not reference", async () => {
    const blocky = service();
    await expect(
      blocky.readListFile("home", "/app/config/config.yml"),
    ).rejects.toMatchObject({ code: "forbidden" });
    await expect(
      blocky.writeListFile("home", "/etc/passwd", "x", ""),
    ).rejects.toMatchObject({ code: "forbidden" });
    await expect(
      blocky.readBackup("home", "../config.yml"),
    ).rejects.toMatchObject({ code: "not-found" });
  });

  it("restarts Blocky after saving", async () => {
    const blocky = service({ container: "blocky" });
    const current = await blocky.read("home");
    const result = await blocky.saveValues("home", current.hash, {
      ...current.config,
      connectIPVersion: "v4",
    });
    expect(result).toMatchObject({ changed: true, restarted: true });
    expect(restarts).toBe(1);
  });

  it("keeps the saved file when Docker cannot restart Blocky", async () => {
    const blocky = service({ container: "missing" });
    const current = await blocky.read("home");
    const result = await blocky.saveValues("home", current.hash, {
      ...current.config,
      connectIPVersion: "v4",
    });
    expect(result.restarted).toBe(false);
    expect(result.restartError).toContain("no container named missing");
    expect(
      await readFile(join(directory, "blocky", "config.yml"), "utf8"),
    ).toContain("connectIPVersion: v4");
  });

  it("restores the previous configuration when Blocky does not come back", {
    timeout: 30_000,
  }, async () => {
    const path = join(directory, "blocky", "config.yml");
    blockyFails = async () =>
      (await readFile(path, "utf8")).includes("connectIPVersion: v6");
    const blocky = service({ container: "blocky", restartTimeout: 5 });
    const current = await blocky.read("home");
    await expect(
      blocky.saveValues("home", current.hash, {
        ...current.config,
        connectIPVersion: "v6",
      }),
    ).rejects.toMatchObject({ code: "rolled-back" });
    expect(await readFile(path, "utf8")).toBe(config);
    expect(restarts).toBe(2);
  });
});
