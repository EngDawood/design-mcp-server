import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Asset, LicenseType, Provider, SearchParams } from "../src/types.js";

/** Connect a client to a server carrying only the given tools. */
export async function connectTools(register: (server: McpServer) => void): Promise<Client> {
  const server = new McpServer({ name: "tools-test", version: "0.0.0" });
  register(server);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: "tools-test", version: "0.0.0" });
  await client.connect(clientTransport);
  return client;
}

export async function call(client: Client, name: string, args: Record<string, unknown> = {}) {
  const result = await client.callTool({ name, arguments: args });
  const content = result.content as { type: string; text?: string }[];
  return { text: content.find((c) => c.type === "text")?.text ?? "", isError: result.isError === true };
}

export function asset(id: string, license: LicenseType = "mit"): Asset {
  return {
    id,
    type: "icon",
    title: id,
    url: `https://example.com/${id}`,
    format: "svg",
    license,
    source: "Stub",
  };
}

/** A provider that answers from a function and records every query it receives. */
export function stubProvider(
  name: string,
  answer: (params: SearchParams) => Asset[],
  extra: Partial<Provider> = {},
): Provider & { queries: string[] } {
  const queries: string[] = [];
  return {
    name,
    available: true,
    queries,
    async search(params) {
      queries.push(params.query);
      const assets = answer(params);
      return { assets, total: assets.length, provider: name, query: params.query };
    },
    ...extra,
  };
}

export function failingProvider(name: string, message: string): Provider {
  return stubProvider(name, () => {
    throw new Error(message);
  });
}

/**
 * A fetch that answers from a function and records the URLs it was asked for.
 * Return a value for a JSON 200, or a Response for anything else.
 */
export function fakeFetch(answer: (url: URL, init?: RequestInit) => unknown) {
  const calls: { url: URL; init?: RequestInit }[] = [];
  const fetchFn = async (input: string, init?: RequestInit): Promise<Response> => {
    const url = new URL(input);
    calls.push({ url, init });
    const body = answer(url, init);
    return body instanceof Response ? body : Response.json(body);
  };
  return { fetchFn, calls };
}
