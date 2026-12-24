import { createInertiaApp } from "@inertiajs/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ComponentType, ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { AppShell } from "#/components/AppShell";

const queryClient = new QueryClient({
	defaultOptions: {
		queries: {
			retry: 1,
			refetchOnWindowFocus: false,
		},
	},
});

type PageComponent = ComponentType<Record<string, unknown>> & {
	layout?: (page: ReactNode) => ReactNode;
};

type PageModule = {
	default: PageComponent;
};

const pages = import.meta.glob<PageModule>("./Pages/**/*.tsx", { eager: true });

createInertiaApp({
	title: (title) =>
		title || "RoboKoding: Petualangan Robot Belajar Koding SD Kelas 1-6",
	resolve: (name) => {
		const mod = pages[`./Pages/${name}.tsx`];
		if (!mod) {
			throw new Error(`Inertia page not found: ./Pages/${name}.tsx`);
		}
		const Page = mod.default;
		if (!Page.layout) {
			Page.layout = (page: ReactNode) => <AppShell>{page}</AppShell>;
		}
		return mod;
	},
	setup({ el, App, props }) {
		createRoot(el).render(
			<QueryClientProvider client={queryClient}>
				<App {...props} />
			</QueryClientProvider>,
		);
	},
	progress: {
		color: "#0ea5e9",
	},
});
