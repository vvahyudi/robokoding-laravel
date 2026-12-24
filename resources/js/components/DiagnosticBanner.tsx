import { Database, Terminal } from "lucide-react";
import { Card, CardContent } from "#/components/ui/card";

export function DiagnosticBanner({
	kind,
}: {
	kind: "missing-db" | "needs-seed";
}) {
	if (kind === "missing-db") {
		return (
			<Card className="mx-auto my-6 max-w-3xl">
				<CardContent className="p-6">
					<div className="flex items-start gap-4">
						<span className="rk-badge rk-badge-warning h-10 w-10 p-0">
							<Database className="h-5 w-5" aria-hidden="true" />
						</span>
						<div className="min-w-0 flex-1 space-y-2.5">
							<h2 className="font-display text-lg sm:text-xl font-bold text-text-strong">
								Konfigurasi Database Belum Terhubung
							</h2>
							<p className="text-sm font-medium text-text-body">
								Aplikasi membutuhkan variabel lingkungan{" "}
								<code className="rk-badge font-mono text-xs">DATABASE_URL</code>{" "}
								agar profil siswa, modul ajar, dan bintang tersimpan.
							</p>
							<div className="rk-well p-4 font-mono text-xs text-text-strong space-y-1.5 overflow-x-auto">
								<div className="flex items-center gap-2 text-text-muted">
									<Terminal className="h-3.5 w-3.5" aria-hidden="true" />
									<span>Langkah konfigurasi lokal:</span>
								</div>
								<p>1. Salin .env.example menjadi .env lalu isi DATABASE_URL</p>
								<p>2. bun run db:push</p>
								<p>3. bun run db:seed:demo</p>
								<p>4. Jalankan ulang: bun run dev</p>
							</div>
						</div>
					</div>
				</CardContent>
			</Card>
		);
	}

	return (
		<Card className="mx-auto my-6 max-w-3xl">
			<CardContent className="p-6">
				<div className="flex items-start gap-4">
					<span className="rk-badge rk-badge-info h-10 w-10 p-0">
						<Terminal className="h-5 w-5" aria-hidden="true" />
					</span>
					<div className="min-w-0 flex-1 space-y-2.5">
						<h2 className="font-display text-lg sm:text-xl font-bold text-text-strong">
							Kurikulum Awal Belum Diisi
						</h2>
						<p className="text-sm font-medium text-text-body">
							Database sudah terhubung, tetapi belum ada modul dan level di
							tabel. Jalankan perintah berikut untuk mengisi kurikulum siap main
							(Fase A, B, dan C):
						</p>
						<pre className="rk-well p-3.5 font-mono text-xs text-text-strong overflow-x-auto">
							bun run db:seed:demo
						</pre>
					</div>
				</div>
			</CardContent>
		</Card>
	);
}
