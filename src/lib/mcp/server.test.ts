import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
const m = vi.hoisted(() => ({
  create: vi.fn(),
  status: vi.fn(),
  export: vi.fn(),
  list: vi.fn(),
  funnel: vi.fn(),
  search: vi.fn(),
}));
vi.mock("./proposals", () => ({
  createProposal: m.create,
  proposalStatus: m.status,
  exportProposal: m.export,
}));
vi.mock("@/db/repositories/proposalLog", () => ({
  listProposals: m.list,
  funnel: m.funnel,
}));
vi.mock("@/db/repositories/price", () => ({ loadPrice: async () => [] }));
vi.mock("@/db/repositories/sessions", () => ({ getSession: async () => null }));
vi.mock("@/lib/matcher/hybrid", () => ({ processLine: vi.fn() }));
vi.mock("@/lib/rag/search", () => ({ searchPrice: m.search }));
import { createMcpServer, resolveOrgFromToken } from "./server";
const clients: Client[] = [],
  servers: ReturnType<typeof createMcpServer>[] = [];
async function connect() {
  const server = createMcpServer({ orgId: "ExactOrg" }),
    client = new Client({ name: "test", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(b);
  await client.connect(a);
  clients.push(client);
  servers.push(server);
  return client;
}
beforeEach(() => {
  vi.clearAllMocks();
  m.create.mockResolvedValue({ content: [{ type: "text", text: "created" }] });
  m.status.mockResolvedValue({ content: [{ type: "text", text: "queued" }] });
  m.export.mockResolvedValue({ content: [{ type: "text", text: "link" }] });
  m.list.mockResolvedValue([]);
  m.funnel.mockResolvedValue([]);
  m.search.mockResolvedValue([]);
});
afterEach(async () => {
  for (const client of clients.splice(0)) await client.close();
  for (const server of servers.splice(0)) await server.close();
  vi.unstubAllEnvs();
});
it("advertises new tools with a write hint and validates tool inputs", async () => {
  const client = await connect();
  const tools = await client.listTools();
  expect(
    tools.tools.find((t) => t.name === "create_proposal")?.annotations
      ?.readOnlyHint,
  ).toBe(false);
  expect(tools.tools.map((t) => t.name)).toEqual(
    expect.arrayContaining([
      "create_proposal",
      "get_proposal_status",
      "export_docx",
    ]),
  );
  await client.callTool({
    name: "create_proposal",
    arguments: { text: "Воздуховод 315;2;м", orgId: "foreign", price: 1 },
  });
  expect(m.create).toHaveBeenCalledWith(
    "ExactOrg",
    expect.objectContaining({ text: "Воздуховод 315;2;м" }),
  );
  expect(m.create.mock.calls[0][1]).not.toHaveProperty("orgId");
  const invalid = await client.callTool({
    name: "export_docx",
    arguments: { proposalId: "invalid" },
  });
  expect(invalid.isError).toBe(true);
  expect(m.export).not.toHaveBeenCalled();
});
it("passes exact organization into journal, funnel and semantic search", async () => {
  const client = await connect();
  await client.callTool({ name: "list_proposals", arguments: { limit: 3 } });
  await client.callTool({ name: "sales_funnel", arguments: {} });
  await client.callTool({
    name: "search_price",
    arguments: { query: "отвод" },
  });
  expect(m.list).toHaveBeenCalledWith(3, "ExactOrg");
  expect(m.funnel).toHaveBeenCalledWith("ExactOrg");
  expect(m.search).toHaveBeenCalledWith(
    "отвод",
    expect.objectContaining({ orgId: "ExactOrg" }),
  );
});
it("supports exact organization mapping without changing legacy tokens", () => {
  vi.stubEnv("MCP_TOKEN_PRIMARY", "synthetic-primary-token");
  vi.stubEnv("MCP_ORG_ID_PRIMARY", "OrgMixedCase-123");
  vi.stubEnv("MCP_TOKEN_ORG_DEMO", "synthetic-demo-token");
  const request = (token: string) =>
    new Request("https://example.test/api/mcp", {
      headers: { authorization: "Bearer " + token },
    });
  expect(resolveOrgFromToken(request("synthetic-primary-token"))).toBe(
    "OrgMixedCase-123",
  );
  expect(resolveOrgFromToken(request("synthetic-demo-token"))).toBe("org_demo");
  expect(resolveOrgFromToken(request("wrong"))).toBeNull();
});
