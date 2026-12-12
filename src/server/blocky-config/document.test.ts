import { describe, expect, it } from "vitest";
import {
  applyValues,
  documentValues,
  maskedText,
  maskSecrets,
  parseBlockyDocument,
  restoreSecrets,
  SECRET_PLACEHOLDER,
  stringifyDocument,
  unmaskText,
} from "~/server/blocky-config/document";
import { mapBlockyPath } from "~/server/blocky-config/files";

const source = `upstreams:
  groups:
    # resolvers used for everyone
    default:
      - https://dns10.quad9.net/dns-query
      # - 9.9.9.9
  timeout: 2s

customDNS:
  # local names
  mapping:
    grafana.example.com: 192.168.1.119
    vault.example.com: 192.168.1.119

ports:
  dns:
    - 0.0.0.0:53
  http: 4000

queryLog:
  type: mysql
  target: user:secret@tcp(db:3306)/blocky
`;

function edit(text: string, change: (values: Record<string, unknown>) => void) {
  const document = parseBlockyDocument(text);
  const values = structuredClone(documentValues(document));
  change(values);
  applyValues(document, values);
  return stringifyDocument(document);
}

describe("blocky configuration documents", () => {
  it("keeps the file unchanged when nothing changes", () => {
    expect(edit(source, () => undefined)).toBe(source);
  });

  it("changes values while keeping comments and order", () => {
    const result = edit(source, (values) => {
      values.customDNS = {
        mapping: {
          "vault.example.com": "192.168.1.5",
          "nas.example.com": "192.168.1.10",
        },
      };
      values.upstreams = {
        groups: {
          default: [
            "https://dns10.quad9.net/dns-query",
            "https://dns.cloudflare.com/dns-query",
          ],
        },
        timeout: "5s",
      };
    });
    expect(result).toContain("# resolvers used for everyone");
    expect(result).toContain("# local names");
    expect(result).toContain("vault.example.com: 192.168.1.5");
    expect(result).not.toContain("grafana.example.com");
    expect(result).toContain("nas.example.com: 192.168.1.10");
    expect(result).toContain("  timeout: 5s");
    expect(result).toContain("      - https://dns.cloudflare.com/dns-query");
    expect(result.indexOf("upstreams:")).toBeLessThan(
      result.indexOf("customDNS:"),
    );
    expect(documentValues(parseBlockyDocument(result))).toMatchObject({
      ports: { dns: ["0.0.0.0:53"], http: 4000 },
    });
  });

  it("adds new sections at the end", () => {
    const result = edit(source, (values) => {
      values.caching = { prefetching: true };
    });
    expect(result.endsWith("caching:\n  prefetching: true\n")).toBe(true);
  });

  it("hides database credentials and restores them unless replaced", () => {
    const values = documentValues(parseBlockyDocument(source));
    const masked = maskSecrets(values);
    expect(masked.queryLog).toEqual({
      type: "mysql",
      target: SECRET_PLACEHOLDER,
    });
    expect(JSON.stringify(masked)).not.toContain("secret");
    expect(restoreSecrets(masked, values)).toEqual(values);
    const replaced = structuredClone(masked);
    replaced.queryLog = { type: "mysql", target: "new:pw@tcp(db)/x" };
    expect(restoreSecrets(replaced, values).queryLog).toEqual({
      type: "mysql",
      target: "new:pw@tcp(db)/x",
    });
  });

  it("hides secrets in the raw text and restores them on save", () => {
    const text = maskedText(source);
    expect(text).not.toContain("secret");
    expect(text).toContain(SECRET_PLACEHOLDER);
    const document = unmaskText(text.replace("4000", "4001"), source);
    expect(documentValues(document)).toMatchObject({
      queryLog: { target: "user:secret@tcp(db:3306)/blocky" },
      ports: { http: 4001 },
    });
  });

  it("does not hide file targets", () => {
    const values = { queryLog: { type: "csv", target: "/logs" } };
    expect(maskSecrets(values)).toEqual(values);
  });
});

describe("path mapping", () => {
  const pathMap = { "/app/config": "/blocky", "/app/config/lists": "/lists" };

  it.each([
    ["/app/config/allowlist.txt", "/blocky/allowlist.txt"],
    ["/app/config/lists/ads.txt", "/lists/ads.txt"],
    ["/app/configuration/x.txt", undefined],
    ["/app/config/../etc/passwd", undefined],
    ["allowlist.txt", undefined],
  ])("maps %s to %s", (path, expected) => {
    expect(mapBlockyPath(path, pathMap)).toBe(expected);
  });
});
