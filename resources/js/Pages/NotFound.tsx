import { ArrowLeft, Map as MapIcon } from "lucide-react";
import { BiboMascot } from "#/components/BiboMascot";
import { Badge } from "#/components/ui/badge";
import { buttonVariants } from "#/components/ui/button";
import { Card, CardContent } from "#/components/ui/card";
import { Link } from "#/lib/router";

export default function NotFoundPage() {
	return (
		<main className="mx-auto max-w-xl px-4 py-14">
			<Card className="text-center">
				<CardContent className="space-y-5 p-8">
					<BiboMascot
						mood="thinking"
						size={104}
						animate={false}
						className="mx-auto"
					/>
					<div className="space-y-2">
						<Badge variant="warning">404 · Radar Bibo</Badge>
						<h1 className="font-display text-2xl sm:text-3xl font-bold text-text-strong">
							Halaman Tidak Ditemukan
						</h1>
						<p className="text-sm sm:text-base font-medium text-text-muted">
							Bibo tidak menemukan jalur ke alamat ini. Silakan kembali ke peta
							petualangan atau beranda.
						</p>
					</div>
					<div className="flex flex-wrap items-center justify-center gap-3 pt-2">
						<Link
							to="/petualangan"
							className={buttonVariants({ variant: "primary", size: "lg" })}
						>
							<MapIcon className="h-4 w-4" aria-hidden="true" />
							<span>Peta Petualangan</span>
						</Link>
						<Link
							to="/"
							className={buttonVariants({ variant: "default", size: "lg" })}
						>
							<ArrowLeft className="h-4 w-4" aria-hidden="true" />
							<span>Ke Beranda</span>
						</Link>
					</div>
				</CardContent>
			</Card>
		</main>
	);
}
