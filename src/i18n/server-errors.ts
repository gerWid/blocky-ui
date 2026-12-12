import type { Messages } from "~/i18n/messages/en";

/** Translates the failure kinds the server reports for each Blocky instance. */
export function serverErrorMessage(
  error: {
    kind: "timeout" | "http" | "response" | "connection";
    status?: number;
  },
  t: Messages,
) {
  if (error.kind === "http") {
    return t.serverErrors.http(error.status);
  }
  return t.serverErrors[error.kind];
}
