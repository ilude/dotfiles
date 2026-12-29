#!/usr/bin/env node
// Local stdio MCP server exposing the shared Brave browser tools to any agent harness.
// Runs on the same machine as Brave. stdout is reserved for MCP messages.
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { createBrowserTools, SessionParameters, PageParameters } from "./tools.ts";
import { BrowserControlError } from "./core/browser-control.js";

const profileRequire = createRequire(new URL("../pi/profiles/default/package.json", import.meta.url));
const { Server } = await import(pathToFileURL(profileRequire.resolve("@modelcontextprotocol/sdk/server/index.js")).href);
const { StdioServerTransport } = await import(pathToFileURL(profileRequire.resolve("@modelcontextprotocol/sdk/server/stdio.js")).href);
const { ListToolsRequestSchema, CallToolRequestSchema } = await import(pathToFileURL(profileRequire.resolve("@modelcontextprotocol/sdk/types.js")).href);

const tools = createBrowserTools({ cwd: () => process.cwd(), driver: "mcp" });

const setupSchema = {
	type: "object",
	properties: {
		alias: { type: "string", description: "Local alias to save for this Brave profile." },
		profileDirectory: { type: "string", description: "Exact profile directory from browser_session discover, e.g. Default." },
		userDataDir: { type: "string", description: "Optional exact user-data root from discover." },
		extensionsExpected: { type: "boolean" },
	},
	required: ["alias", "profileDirectory"],
	additionalProperties: false,
};

const definitions = [
	{ name: "browser_session", description: tools.session.description, inputSchema: SessionParameters },
	{ name: "browser_page", description: tools.page.description, inputSchema: PageParameters },
	{ name: "browser_setup", description: "Validate and save one secret-free local Brave profile alias from live Brave Local State. Same as Pi's /browser-setup.", inputSchema: setupSchema },
];

function failure(error: unknown) {
	const message = error instanceof Error ? error.message : String(error);
	const code = error instanceof BrowserControlError ? error.code : "browser_error";
	return { isError: true, content: [{ type: "text", text: `${code}: ${message}` }] };
}

const server = new Server({ name: "brave-local", version: "1.0.0" }, { capabilities: { tools: {} } });
server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: definitions }));
server.setRequestHandler(CallToolRequestSchema, async (request: { params: { name: string; arguments?: Record<string, unknown> } }, extra: { signal: AbortSignal }) => {
	const args = request.params.arguments ?? {};
	try {
		if (request.params.name === "browser_session") {
			const result = await tools.session.execute(args, extra.signal);
			return { content: result.content, structuredContent: result.structuredContent };
		}
		if (request.params.name === "browser_page") {
			const result = await tools.page.execute(args, extra.signal);
			return { content: result.content, structuredContent: result.structuredContent };
		}
		if (request.params.name === "browser_setup") {
			const result = await tools.setup(JSON.stringify(args));
			return { isError: !result.ok, content: [{ type: "text", text: result.message }] };
		}
		return { isError: true, content: [{ type: "text", text: `Unknown tool ${request.params.name}` }] };
	} catch (error) {
		return failure(error);
	}
});

let closing = false;
async function close() {
	if (closing) return;
	closing = true;
	try { await tools.shutdown(); } catch { /* best effort */ }
	process.exit(0);
}
process.stdin.on("end", close);
process.stdin.on("close", close);
process.on("SIGTERM", close);
process.on("SIGINT", close);

await server.connect(new StdioServerTransport());
