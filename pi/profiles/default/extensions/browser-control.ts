import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { registerProfileCommand } from "../lib/profile-command.ts";
import { createBrowserTools, parseSetupArgs, publicState, safeUrl } from "../../../../browser/tools.ts";

/** Thin Pi glue: registers the shared browser tools and /browser-setup. All behavior lives in browser/. */
export default function registerBrowserControl(pi: ExtensionAPI) {
	let cwd = process.cwd();
	const tools = createBrowserTools({ cwd: () => cwd, driver: "pi" });

	pi.on("session_start", (_event, ctx) => { cwd = ctx?.cwd ?? cwd; tools.reset(); });
	pi.on("session_before_switch", () => { tools.reset(); });

	registerProfileCommand(pi, "browser-setup", {
		description: "Validate and save one secret-free local Brave profile alias",
		handler: async (args, ctx) => {
			const result = await tools.setup(args);
			ctx.ui.notify(result.message, result.ok ? "info" : "error");
		},
	});

	for (const tool of [tools.session, tools.page]) {
		pi.registerTool({
			...tool,
			async execute(_id, params, signal, _onUpdate, ctx) {
				if (ctx?.cwd) cwd = ctx.cwd;
				return await tool.execute(params, signal);
			},
		} as Parameters<ExtensionAPI["registerTool"]>[0]);
	}

	pi.on("session_shutdown", async () => { await tools.shutdown(); });
}

export { parseSetupArgs, publicState, safeUrl };
