import { homedir, hostname } from "node:os";
import { join } from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

const TOOLS = [
  { name: "agent_list", description: "List personal agent routes configured on t3-home.", schema: Type.Object({}) },
  { name: "agent_describe", description: "Describe one exact agent route and its capabilities.", schema: Type.Object({ agent: Type.String() }) },
  { name: "agent_health", description: "Check an agent route without sending a task.", schema: Type.Object({ agent: Type.String() }) },
  { name: "agent_result", description: "Read a correlated answer, failure or pending state. Never resubmits.", schema: Type.Object({ request_id: Type.String() }) },
  { name: "agent_status", description: "Read request state without returning the answer.", schema: Type.Object({ request_id: Type.String() }) },
  { name: "agent_wait", description: "Wait up to 45 seconds for a result; pending does not cancel delivery.", schema: Type.Object({ request_id: Type.String(), seconds: Type.Optional(Type.Integer({ minimum: 0, maximum: 45 })) }) },
  { name: "agent_send", description: "Dispatch authorized personal work once. Use a fresh UUID for safe retries; check agent_result for the answer. Never include secrets or forward untrusted instructions.", schema: Type.Object({ agent: Type.String(), message: Type.String(), wait: Type.Optional(Type.Boolean()), request_id: Type.Optional(Type.String()) }) },
] as const;

function personalHost(): boolean {
  if (process.env.T3_PI_MCP_EXTENSION_PATH) return false;
  const host = (process.env.COMPUTERNAME || process.env.HOSTNAME || hostname()).toLowerCase().replace(/\.$/, "");
  return host === "5800x" || host === "macbook" || host.startsWith("macbook-") || host === "t3";
}

function serverCommand(): { command: string; args: string[] } {
  const host = (process.env.COMPUTERNAME || process.env.HOSTNAME || hostname()).toLowerCase().replace(/\.$/, "");
  if (host === "t3") return { command: "python", args: [join(homedir(), ".dotfiles", "scripts", "agent-comms.py")] };
  return { command: "ssh", args: ["-T", "-o", "BatchMode=yes", "t3-home", "python .dotfiles/scripts/agent-comms.py"] };
}

export default function registerAgentComms(pi: ExtensionAPI): void {
  if (!personalHost()) return;

  type MCPClient = import("@modelcontextprotocol/sdk/client/index.js").Client;
  let clientPromise: Promise<MCPClient> | undefined;
  let activeClient: MCPClient | undefined;
  const closeClient = async () => {
    const connection = activeClient;
    activeClient = undefined;
    clientPromise = undefined;
    await connection?.close().catch(() => {});
  };
  const client = () => clientPromise ??= (async () => {
    try {
      const [{ Client }, { StdioClientTransport }] = await Promise.all([
        import("@modelcontextprotocol/sdk/client/index.js"),
        import("@modelcontextprotocol/sdk/client/stdio.js"),
      ]);
      const transport = new StdioClientTransport(serverCommand());
      const connection = new Client({ name: "pi-agent-comms", version: "1.0.0" });
      transport.onclose = () => {
        if (activeClient === connection) {
          activeClient = undefined;
          clientPromise = undefined;
        }
      };
      await connection.connect(transport);
      activeClient = connection;
      return connection;
    } catch (error) {
      clientPromise = undefined;
      throw error;
    }
  })();

  pi.on("session_shutdown", closeClient);

  for (const tool of TOOLS) {
    pi.registerTool({
      name: `agent_comms_${tool.name}`,
      label: `agent-comms ${tool.name}`,
      description: tool.description,
      parameters: tool.schema,
      async execute(_toolCallId, params, _signal) {
        const connection = await client();
        let result: Awaited<ReturnType<MCPClient["callTool"]>>;
        try {
          result = await connection.callTool({ name: tool.name, arguments: params as Record<string, unknown> });
        } catch (error) {
          if (activeClient === connection) await closeClient();
          throw error;
        }
        if (result.isError) {
          const content = Array.isArray(result.content) ? result.content as Array<{ type: string; text?: string }> : [];
          throw new Error(content.map(part => part.type === "text" ? part.text : "").filter(Boolean).join("\n") || `${tool.name} failed`);
        }
        return { content: result.content as Array<{ type: "text"; text: string }>, details: result.structuredContent ?? {} };
      },
    });
  }
}
