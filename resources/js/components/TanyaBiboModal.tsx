import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "#/lib/use-server-fn";
import { Crown, Loader2, Send, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Dialog } from "#/components/ui/dialog";
import { Input } from "#/components/ui/input";
import { playSoundEffect } from "#/lib/audio";
import { getActiveStudentToken } from "#/lib/student-session";
import { type AvatarId, PHASE_META, type Phase } from "#/lib/types";
import { askBiboChatFn } from "#/server/ai-functions";
import { BiboMascot } from "./BiboMascot";
import { ParentalGateModal } from "./ParentalGateModal";
import { SpeakButton } from "./SpeakButton";

interface ChatMessage {
	id: string;
	role: "student" | "bibo";
	text: string;
	requiresPro?: boolean;
}

const STARTER_QUESTIONS: Record<Phase, string[]> = {
	A: [
		"Apa itu algoritma?",
		"Kenapa langkah harus berurutan?",
		"Bagaimana cara membaca pola warna?",
	],
	B: [
		"Kenapa kita pakai blok Ulangi?",
		"Apa artinya bug di koding?",
		"Bagaimana cara menjadi Detektif Bug?",
	],
	C: [
		"Bagaimana cara kerja logika Jika-Maka?",
		"Kenapa program yang lebih sedikit blok lebih bagus?",
		"Apa bedanya perulangan dan kondisi?",
	],
};

interface TanyaBiboModalProps {
	open: boolean;
	onClose: () => void;
	phase: Phase;
	avatarId: AvatarId;
	nickname?: string;
}

export function TanyaBiboModal({
	open,
	onClose,
	phase,
	avatarId,
	nickname,
}: TanyaBiboModalProps) {
	const askChat = useServerFn(askBiboChatFn);
	const [input, setInput] = useState("");
	const [messages, setMessages] = useState<ChatMessage[]>([]);
	const [gateOpen, setGateOpen] = useState(false);
	const messagesEndRef = useRef<HTMLDivElement | null>(null);

	const welcomeMessage: ChatMessage = {
		id: "welcome",
		role: "bibo",
		text: `Halo${nickname ? ` ${nickname}` : ""}! Aku Bibo. Ada pertanyaan seru tentang koding, robot, atau logika hari ini?`,
	};
	const allMessages = [welcomeMessage, ...messages];

	const messageCount = allMessages.length;
	useEffect(() => {
		if (!open || messageCount === 0) return;
		messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
	}, [open, messageCount]);

	const chatMutation = useMutation({
		mutationFn: async (question: string) => {
			const recentHistory = messages.slice(-6).map((m) => ({
				role: m.role,
				text: m.text,
			}));
			return askChat({
				data: {
					question,
					phase,
					nickname,
					studentToken: getActiveStudentToken(),
					history: recentHistory,
				},
			});
		},
		onSuccess: (res) => {
			playSoundEffect("bonus");
			setMessages((prev) => [
				...prev,
				{
					id: `bibo-${Date.now()}`,
					role: "bibo",
					text: res.reply,
					requiresPro: Boolean(res.requiresPro),
				},
			]);
		},
		onError: () => {
			playSoundEffect("bump");
			setMessages((prev) => [
				...prev,
				{
					id: `bibo-err-${Date.now()}`,
					role: "bibo",
					text: "Koneksi internet sedang terputus atau lambat. Coba kirim pertanyaanmu lagi saat sinyal stabil.",
				},
			]);
		},
	});

	const sendQuestion = (text: string) => {
		const trimmed = text.trim();
		if (!trimmed || chatMutation.isPending) return;
		playSoundEffect("tap");
		setInput("");
		setMessages((prev) => [
			...prev,
			{ id: `stu-${Date.now()}`, role: "student", text: trimmed },
		]);
		chatMutation.mutate(trimmed);
	};

	const starters = STARTER_QUESTIONS[phase];

	return (
		<>
			<Dialog
				open={open}
				onClose={onClose}
				ariaLabel="Tanya Bibo"
				size="lg"
				showCloseButton={false}
			>
				<div className="flex shrink-0 items-center justify-between gap-3 border-b border-line-hair bg-surface-raised px-5 py-3.5">
					<div className="flex items-center gap-3 min-w-0">
						<BiboMascot
							avatarId={avatarId}
							mood={chatMutation.isPending ? "thinking" : "happy"}
							size={44}
							animate={false}
							className="shrink-0"
						/>
						<div className="min-w-0">
							<div className="flex flex-wrap items-center gap-2">
								<h2 className="font-display text-lg sm:text-xl font-bold text-text-strong">
									Tanya Bibo
								</h2>
								<Badge variant="warning">Pro</Badge>
							</div>
							<p className="text-xs font-medium text-text-muted">
								Sahabat Koding {PHASE_META[phase].label} (
								{PHASE_META[phase].grades})
							</p>
						</div>
					</div>
					<Button
						variant="ghost"
						size="iconLg"
						onClick={onClose}
						aria-label="Tutup jendela Tanya Bibo"
					>
						<X className="h-4 w-4" aria-hidden="true" />
					</Button>
				</div>

				<div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-surface-tray p-4">
					{allMessages.map((msg) => (
						<div
							key={msg.id}
							className={`flex items-start gap-2.5 ${
								msg.role === "student" ? "justify-end" : "justify-start"
							}`}
						>
							{msg.role === "bibo" && (
								<BiboMascot
									avatarId={avatarId}
									mood="happy"
									size={38}
									animate={false}
									className="shrink-0"
								/>
							)}
							<div
								className={`max-w-[78%] rounded-xl px-4 py-3 text-sm font-semibold leading-relaxed space-y-2 ${
									msg.role === "student"
										? "bg-[var(--rk-sky)] text-[var(--rk-sky-fg)] shadow-[var(--shadow-ink)]"
										: "rk-sheet text-text-strong"
								}`}
							>
								<p>{msg.text}</p>
								{msg.requiresPro && (
									<Button
										variant="amber"
										size="sm"
										onClick={() => {
											onClose();
											setGateOpen(true);
										}}
									>
										<Crown className="h-3.5 w-3.5" aria-hidden="true" />
										<span>Buka Tanya Bibo (Pro)</span>
									</Button>
								)}
							</div>
							{msg.role === "bibo" && (
								<SpeakButton text={msg.text} mood="happy" compact />
							)}
						</div>
					))}

					{chatMutation.isPending && (
						<div className="flex items-center gap-2.5">
							<BiboMascot
								avatarId={avatarId}
								mood="thinking"
								size={38}
								animate={false}
							/>
							<div className="rk-sheet inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-text-strong">
								<Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
								<span>Bibo sedang merangkai jawaban...</span>
							</div>
						</div>
					)}
					<div ref={messagesEndRef} />
				</div>

				<div className="shrink-0 border-t border-line-hair bg-surface-floating px-4 pt-3 pb-2">
					<p className="mb-2 text-xs font-semibold text-text-muted">
						Atau ketuk pertanyaan cepat:
					</p>
					<div className="flex flex-wrap gap-1.5">
						{starters.map((q) => (
							<Button
								key={q}
								variant="default"
								size="sm"
								disabled={chatMutation.isPending}
								onClick={() => sendQuestion(q)}
								className="text-xs"
							>
								{q}
							</Button>
						))}
					</div>
				</div>

				<form
					onSubmit={(e) => {
						e.preventDefault();
						sendQuestion(input);
					}}
					className="flex shrink-0 items-center gap-2 border-t border-line-hair bg-surface-floating p-4"
				>
					<label htmlFor="tanya-bibo-input" className="sr-only">
						Tulis pertanyaan untuk Bibo
					</label>
					<Input
						id="tanya-bibo-input"
						type="text"
						value={input}
						onChange={(e) => setInput(e.target.value)}
						placeholder="Ketik pertanyaanmu untuk Bibo..."
						maxLength={300}
						className="min-h-11 flex-1"
					/>
					<Button
						type="submit"
						variant="sky"
						size="lg"
						disabled={!input.trim() || chatMutation.isPending}
					>
						<Send className="h-4 w-4" aria-hidden="true" />
						<span>Kirim</span>
					</Button>
				</form>
			</Dialog>

			<ParentalGateModal
				open={gateOpen}
				onClose={() => setGateOpen(false)}
				featureTitle="Chat Tanya Bibo"
				avatarId={avatarId}
			/>
		</>
	);
}
