function getXsrfCookie(): string | null {
	if (typeof document === "undefined") return null;
	const match = document.cookie
		.split("; ")
		.find((row) => row.startsWith("XSRF-TOKEN="));
	if (!match) return null;
	return decodeURIComponent(match.slice("XSRF-TOKEN=".length));
}

function getCsrfMeta(): string | null {
	if (typeof document === "undefined") return null;
	return (
		document
			.querySelector('meta[name="csrf-token"]')
			?.getAttribute("content") ?? null
	);
}

function extractErrorMessage(body: unknown, fallback: string): string {
	if (body && typeof body === "object") {
		const record = body as Record<string, unknown>;
		if (record.errors && typeof record.errors === "object") {
			const firstList = Object.values(
				record.errors as Record<string, unknown>,
			)[0];
			if (Array.isArray(firstList) && typeof firstList[0] === "string") {
				return firstList[0];
			}
		}
		if (typeof record.message === "string" && record.message.trim().length > 0) {
			return record.message;
		}
		if (typeof record.error === "string" && record.error.trim().length > 0) {
			return record.error;
		}
	}
	return fallback;
}

export async function rkGet<T>(
	path: string,
	params?: Record<string, string | number | boolean | undefined | null>,
): Promise<T> {
	let url = path;
	if (params) {
		const qs = new URLSearchParams();
		for (const [key, value] of Object.entries(params)) {
			if (value !== undefined && value !== null && value !== "") {
				qs.set(key, String(value));
			}
		}
		const queryString = qs.toString();
		if (queryString) {
			url += (url.includes("?") ? "&" : "?") + queryString;
		}
	}

	const res = await fetch(url, {
		method: "GET",
		credentials: "same-origin",
		headers: {
			Accept: "application/json",
			"X-Requested-With": "XMLHttpRequest",
		},
	});

	const json: unknown = await res.json().catch(() => null);
	if (!res.ok) {
		throw new Error(
			extractErrorMessage(json, `Permintaan gagal (${res.status}).`),
		);
	}
	return json as T;
}

export async function rkPost<T>(path: string, payload?: unknown): Promise<T> {
	const headers: Record<string, string> = {
		Accept: "application/json",
		"Content-Type": "application/json",
		"X-Requested-With": "XMLHttpRequest",
	};

	const xsrf = getXsrfCookie();
	if (xsrf) {
		headers["X-XSRF-TOKEN"] = xsrf;
	} else {
		const meta = getCsrfMeta();
		if (meta) {
			headers["X-CSRF-TOKEN"] = meta;
		}
	}

	const res = await fetch(path, {
		method: "POST",
		credentials: "same-origin",
		headers,
		body: payload !== undefined ? JSON.stringify(payload) : "{}",
	});

	const json: unknown = await res.json().catch(() => null);
	if (!res.ok) {
		throw new Error(
			extractErrorMessage(json, `Permintaan gagal (${res.status}).`),
		);
	}
	return json as T;
}
