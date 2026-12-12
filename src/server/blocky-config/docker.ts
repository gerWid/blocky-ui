import type { IncomingMessage } from "node:http";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { z } from "zod";
import { BlockyConfigError } from "~/server/blocky-config/document";
import type { Configuration } from "~/server/config/schema";

type DockerConnection = Configuration["docker"];

const containerStateSchema = z.object({
  State: z.object({
    Running: z.boolean(),
    Restarting: z.boolean(),
    ExitCode: z.number(),
  }),
});

function dockerRequest(
  docker: DockerConnection,
  method: "GET" | "POST",
  path: string,
  timeout: number,
) {
  return new Promise<{ status: number; body: string }>((resolve, reject) => {
    const handle = (response: IncomingMessage) => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", (chunk: string) => {
        body += chunk;
      });
      response.on("end", () =>
        resolve({ status: response.statusCode ?? 0, body }),
      );
      response.on("error", reject);
    };
    const options = { method, timeout, headers: { Host: "docker" } };
    const request =
      "socket" in docker
        ? httpRequest({ ...options, socketPath: docker.socket, path }, handle)
        : (docker.url.startsWith("https:") ? httpsRequest : httpRequest)(
            new URL(path, docker.url),
            options,
            handle,
          );
    request.on("timeout", () => {
      request.destroy(new Error("Docker did not respond in time."));
    });
    request.on("error", reject);
    request.end();
  });
}

async function call(
  docker: DockerConnection,
  method: "GET" | "POST",
  path: string,
  timeout = 10_000,
) {
  try {
    return await dockerRequest(docker, method, path, timeout);
  } catch {
    // biome-ignore lint/style/useErrorCause: Connection errors only repeat the socket path.
    throw new BlockyConfigError(
      "docker",
      "Cannot reach Docker. Mount the Docker socket into BlockyUI or configure docker.url.",
    );
  }
}

function describeStatus(status: number, container: string) {
  if (status === 404) {
    return `Docker has no container named ${container}.`;
  }
  if (status === 403 || status === 401) {
    return "Docker refused the request. Allow container restarts for BlockyUI.";
  }
  return `Docker returned HTTP ${status}.`;
}

export async function restartContainer(
  docker: DockerConnection,
  container: string,
) {
  const response = await call(
    docker,
    "POST",
    `/containers/${encodeURIComponent(container)}/restart?t=10`,
    60_000,
  );
  if (response.status !== 204) {
    throw new BlockyConfigError(
      "docker",
      describeStatus(response.status, container),
    );
  }
}

export async function readContainerState(
  docker: DockerConnection,
  container: string,
) {
  const response = await call(
    docker,
    "GET",
    `/containers/${encodeURIComponent(container)}/json`,
  );
  if (response.status !== 200) {
    throw new BlockyConfigError(
      "docker",
      describeStatus(response.status, container),
    );
  }
  return containerStateSchema.parse(JSON.parse(response.body)).State;
}
