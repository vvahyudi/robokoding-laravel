import { useNavigate } from "#/lib/router";
import { Check, Crown, KeyRound, Lock, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { Alert } from "#/components/ui/alert";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Dialog } from "#/components/ui/dialog";
import { Field, FieldError, FieldLabel, Input } from "#/components/ui/input";
import { playSoundEffect } from "#/lib/audio";
import type { AvatarId } from "#/lib/types";
import { BiboMascot } from "./BiboMascot";

interface ParentalGateModalProps {
	open: boolean;
	onClose: () => void;
	featureTitle?: string;
	avatarId?: AvatarId;
}

export function ParentalGateModal({
	open,
	onClose,
	featureTitle = "Modul Petualangan Berikutnya",
	avatarId = "bibo-sky",
}: ParentalGateModalProps) {
	const navigate = useNavigate();
	const [numA, setNumA] = useState(14);
	const [numB, setNumB] = useState(8);
	const [answerInput, setAnswerInput] = useState("");
	const [errorMsg, setErrorMsg] = useState<string | null>(null);

	useEffect(() => {
		if (!open) return;
		const a = 11 + Math.floor(Math.random() * 14);
		const b = 6 + Math.floor(Math.random() * 9);
		setNumA(a);
		setNumB(b);
		setAnswerInput("");
		setErrorMsg(null);
	}, [open]);

	const verifyAndNavigate = async (destination: "/berlangganan" | "/akun") => {
		const parsed = Number.parseInt(answerInput.trim(), 10);
		if (parsed !== numA + numB) {
			playSoundEffect("bump");
			setErrorMsg(
				"Jawaban hitungan belum tepat. Minta bantuan Ayah atau Bunda.",
			);
			return;
		}
		playSoundEffect("win");
		onClose();
		await navigate({ to: destination });
	};

	return (
		<Dialog
			open={open}
			onClose={onClose}
			title="Petualangan RoboKoding Pro"
			description="Ajak Ayah atau Bunda membuka akses modul penuh."
			size="md"
		>
			<div className="overflow-y-auto p-5 space-y-5">
				<Alert
					tone="warning"
					icon={
						<BiboMascot
							avatarId={avatarId}
							mood="cheering"
							size={58}
							animate={false}
							className="shrink-0"
						/>
					}
				>
					<div className="space-y-1.5">
						<Badge variant="warning">
							<Lock className="h-3 w-3" aria-hidden="true" />
							<span>{featureTitle}</span>
						</Badge>
						<p className="text-sm font-semibold leading-snug text-text-strong">
							Kamu hebat sudah mencoba misi pembuka. Untuk lanjut ke semua modul
							Kelas 1-6 dan mengobrol dengan <strong>Tanya Bibo</strong>,
							aktifkan paket Murid Pro bersama orang tua.
						</p>
					</div>
				</Alert>

				<ul className="grid gap-2 text-xs sm:text-sm font-semibold text-text-body">
					<li className="flex items-center gap-2">
						<Check
							className="h-4 w-4 shrink-0 text-[var(--rk-success-text)]"
							aria-hidden="true"
						/>
						<span>Terbuka seluruh modul dan tantangan koding SD Kelas 1-6</span>
					</li>
					<li className="flex items-center gap-2">
						<Check
							className="h-4 w-4 shrink-0 text-[var(--rk-success-text)]"
							aria-hidden="true"
						/>
						<span>
							Akses penuh <strong>Tanya Bibo</strong> dan{" "}
							<strong>Bibo Coach</strong>
						</span>
					</li>
					<li className="flex items-center gap-2">
						<Check
							className="h-4 w-4 shrink-0 text-[var(--rk-success-text)]"
							aria-hidden="true"
						/>
						<span>
							Hanya <strong>Rp 20.000/bulan</strong> per murid via QRIS
							ShopeePay atau m-Banking
						</span>
					</li>
				</ul>

				<div className="rk-tray p-4 space-y-3">
					<div className="flex items-center gap-2 text-xs font-bold text-text-strong">
						<ShieldCheck
							className="h-4 w-4 text-[var(--rk-sky)]"
							aria-hidden="true"
						/>
						<span>Verifikasi Orang Tua</span>
					</div>
					<Field>
						<FieldLabel htmlFor="parental-gate-math">
							Jawab hitungan berikut untuk membuka halaman Langganan atau Akun:
						</FieldLabel>
						<div className="flex items-center gap-3 pt-1">
							<div className="rk-sheet-flat px-4 py-2 font-display text-lg font-bold text-text-strong tabular-nums">
								{numA} + {numB} = ?
							</div>
							<Input
								id="parental-gate-math"
								type="number"
								inputMode="numeric"
								autoComplete="off"
								data-protonpass-ignore="true"
								aria-invalid={Boolean(errorMsg)}
								value={answerInput}
								onChange={(e) => {
									setAnswerInput(e.target.value);
									setErrorMsg(null);
								}}
								onKeyDown={(e) => {
									if (e.key === "Enter") {
										e.preventDefault();
										void verifyAndNavigate("/berlangganan");
									}
								}}
								placeholder="Hasil"
								className="w-28 min-h-11 text-base font-bold tabular-nums"
							/>
						</div>
						{errorMsg && <FieldError>{errorMsg}</FieldError>}
					</Field>
				</div>

				<div className="flex flex-col sm:flex-row gap-2.5">
					<Button
						variant="amber"
						size="lg"
						onClick={() => void verifyAndNavigate("/berlangganan")}
						className="flex-1"
					>
						<Crown className="h-4 w-4" aria-hidden="true" />
						<span>Lihat Paket Langganan</span>
					</Button>
					<Button
						variant="default"
						size="lg"
						onClick={() => void verifyAndNavigate("/akun")}
					>
						<KeyRound className="h-4 w-4" aria-hidden="true" />
						<span>Sudah Punya Akun</span>
					</Button>
				</div>
			</div>
		</Dialog>
	);
}
