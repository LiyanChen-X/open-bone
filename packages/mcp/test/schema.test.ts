import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { createServer } from "../src/index.ts";

/** Paths of every schema node that uses the draft-07 tuple form `items: [...]`. */
function tupleItems(schema: unknown, path = ""): string[] {
  if (!schema || typeof schema !== "object") return [];
  const out: string[] = [];
  if (Array.isArray((schema as { items?: unknown }).items)) out.push(path || "/");
  for (const [k, v] of Object.entries(schema)) out.push(...tupleItems(v, `${path}/${k}`));
  return out;
}

/** Paths of every `null` that is not a `default` or a listed value: a limit such as `minimum` must be a number. */
function nulls(schema: unknown, path = ""): string[] {
  if (!schema || typeof schema !== "object") return [];
  return Object.entries(schema).flatMap(([k, v]) => {
    if (k === "default" || k === "const" || k === "enum") return [];
    return v === null ? [`${path}/${k}`] : nulls(v, `${path}/${k}`);
  });
}

async function listTools() {
  const { server } = createServer();
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "0" });
  await Promise.all([server.connect(a), client.connect(b)]);
  return (await client.listTools()).tools;
}

describe("tool input schemas", () => {
  it("never use the draft-07 tuple form `items: [...]` (strict JSON Schema 2020-12 clients drop such tools)", async () => {
    const tools = await listTools();
    const bad = tools.flatMap((t) => tupleItems(t.inputSchema).map((p) => `${t.name}:${p}`));
    expect(bad).toEqual([]);
    expect(tools.map((t) => t.name)).toEqual(expect.arrayContaining(["set_keys", "paste_keys", "move_key", "add_particles"]));
  });

  it("never have a null limit (an infinite one is written as null in JSON)", async () => {
    // Through JSON, as clients get it: in memory the limit is still -Infinity.
    const tools = JSON.parse(JSON.stringify(await listTools())) as Awaited<ReturnType<typeof listTools>>;
    expect(tools.flatMap((t) => nulls(t.inputSchema).map((p) => `${t.name}:${p}`))).toEqual([]);
  });
});