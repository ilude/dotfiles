type OnclaveAccess = { endpoint: string; token: string };
type AvailabilityOptions = OnclaveAccess & { apiKey: string; signal: AbortSignal };
type Availability = { binding: string; snapshot?: { freshness: string } };

// Load the optional private Onclave submodule only at runtime.
const onclaveRoot = new URL("../../../../../modules/onclave/", import.meta.url);

export async function loadFirecrawlReaderAccess(signal: AbortSignal): Promise<OnclaveAccess | undefined> {
	const { loadPrivateOnclaveAccessFromBws } = await import(
		new URL("extensions/onclave-pi/src/lib/bws.ts", onclaveRoot).href
	) as {
		loadPrivateOnclaveAccessFromBws(...args: ["firecrawl-reader", undefined, undefined, AbortSignal]): Promise<OnclaveAccess | undefined>;
	};
	return loadPrivateOnclaveAccessFromBws("firecrawl-reader", undefined, undefined, signal);
}

export async function readFirecrawlAvailability(options: AvailabilityOptions): Promise<Availability> {
	const client = await import(new URL("packages/client/src/firecrawl-availability.ts", onclaveRoot).href) as {
		readFirecrawlAvailability(options: AvailabilityOptions): Promise<Availability>;
	};
	return client.readFirecrawlAvailability(options);
}
