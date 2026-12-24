import {
	Link as InertiaLink,
	type InertiaLinkProps,
	router,
	usePage,
} from "@inertiajs/react";
import type { ReactNode } from "react";
import { forwardRef, useCallback, useMemo } from "react";

export type SearchRecord = Record<
	string,
	string | number | boolean | undefined | null
>;

export function buildAppHref(
	to?: string,
	params?: Record<string, string | number>,
	search?: SearchRecord,
): string {
	let path =
		to ?? (typeof window !== "undefined" ? window.location.pathname : "/");
	if (params) {
		for (const [key, val] of Object.entries(params)) {
			path = path.replace(`$${key}`, encodeURIComponent(String(val)));
			path = path.replace(`:${key}`, encodeURIComponent(String(val)));
		}
	}
	if (search) {
		const qs = new URLSearchParams();
		for (const [key, val] of Object.entries(search)) {
			if (val !== undefined && val !== null && val !== "") {
				qs.set(key, String(val));
			}
		}
		const str = qs.toString();
		if (str) {
			path += (path.includes("?") ? "&" : "?") + str;
		}
	}
	return path;
}

export interface AppLinkProps extends Omit<InertiaLinkProps, "href"> {
	to: string;
	params?: Record<string, string | number>;
	search?: SearchRecord;
	children?: ReactNode;
}

export const Link = forwardRef<HTMLAnchorElement, AppLinkProps>(function Link(
	{ to, params, search, ...rest },
	ref,
) {
	const href = buildAppHref(to, params, search);
	return <InertiaLink ref={ref} href={href} {...rest} />;
});

export interface NavigateOptions {
	to?: string;
	params?: Record<string, string | number>;
	search?: SearchRecord;
	replace?: boolean;
}

export function useNavigate(_opts?: { from?: string }) {
	const page = usePage();

	return useCallback(
		async (opts: NavigateOptions) => {
			const currentPathname = page.url.split("?")[0] || "/";
			const targetPath = opts.to ?? currentPathname;
			const href = buildAppHref(targetPath, opts.params, opts.search);
			const samePath = targetPath === currentPathname;

			router.visit(href, {
				replace: Boolean(opts.replace),
				preserveState: samePath,
				preserveScroll: samePath,
			});
		},
		[page.url],
	);
}

export interface RouterLocationState {
	pathname: string;
	search: Record<string, string>;
}

export function useRouterState<T>(opts: {
	select: (state: { location: RouterLocationState }) => T;
}): T {
	const page = usePage();

	const state = useMemo(() => {
		const [rawPath, rawQuery] = page.url.split("?");
		const searchObj: Record<string, string> = {};
		if (rawQuery) {
			const sp = new URLSearchParams(rawQuery);
			for (const [k, v] of sp.entries()) {
				searchObj[k] = v;
			}
		}
		return {
			location: {
				pathname: rawPath || "/",
				search: searchObj,
			},
		};
	}, [page.url]);

	return opts.select(state);
}

export function useSearchObject(): Record<string, string> {
	return useRouterState({ select: (s) => s.location.search });
}
