import type { jsPDF as JsPdfInstance } from "jspdf";
import { z } from "zod";
import type { TeacherExamResultRow } from "#/server/functions";

const SAFE_LOGO_DATA_URL_REGEX =
	/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;

export const pdfReportConfigSchema = z.object({
	// Kop Surat (Letterhead)
	showKop: z.boolean().default(true),
	kopAlign: z.enum(["center", "left"]).default("center"),
	kopBorderStyle: z.enum(["double", "single", "none"]).default("double"),
	institutionLine: z
		.string()
		.trim()
		.max(120)
		.default("DINAS PENDIDIKAN / YAYASAN"),
	schoolName: z.string().trim().max(120).default("SD NUSANTARA · ROBOKODING"),
	schoolSubtitle: z
		.string()
		.trim()
		.max(200)
		.default(
			"Jl. Pendidikan No. 1 • Telp. (021) 000000 • Email: sekolah@sch.id",
		),
	logoLeftDataUrl: z
		.string()
		.max(400_000)
		.refine(
			(val) => val === "" || SAFE_LOGO_DATA_URL_REGEX.test(val),
			"Logo kiri harus berupa gambar PNG/JPG/WEBP",
		)
		.nullable()
		.default(null),
	logoRightDataUrl: z
		.string()
		.max(400_000)
		.refine(
			(val) => val === "" || SAFE_LOGO_DATA_URL_REGEX.test(val),
			"Logo kanan harus berupa gambar PNG/JPG/WEBP",
		)
		.nullable()
		.default(null),

	// Document Title & Academic Context
	documentTitle: z
		.string()
		.trim()
		.max(120)
		.default("DAFTAR NILAI UJIAN PRAKTIK KODING & ROBOTIKA"),
	academicPeriod: z
		.string()
		.trim()
		.max(120)
		.default("Semester Ganjil • Tahun Pelajaran 2026/2027"),
	subjectName: z
		.string()
		.trim()
		.max(120)
		.default("Koding & Berpikir Komputasional (SD Kelas 1–6)"),

	// Page & Table Layout
	paperSize: z.enum(["a4", "f4", "letter"]).default("a4"),
	orientation: z.enum(["portrait", "landscape"]).default("portrait"),
	marginMm: z.number().int().min(10).max(25).default(14),
	accentTheme: z.enum(["sky", "emerald", "slate", "violet"]).default("sky"),
	fontSize: z.enum(["sm", "md", "lg"]).default("md"),
	showSummaryStrip: z.boolean().default(true),
	columns: z
		.object({
			grade: z.boolean().default(true),
			classCode: z.boolean().default(true),
			levelTitle: z.boolean().default(true),
			progress: z.boolean().default(true),
			duration: z.boolean().default(true),
			teacherNote: z.boolean().default(true),
			examDate: z.boolean().default(true),
		})
		.default({
			grade: true,
			classCode: true,
			levelTitle: true,
			progress: true,
			duration: true,
			teacherNote: true,
			examDate: true,
		}),

	// Signature Block
	showSignature: z.boolean().default(true),
	signatureCity: z.string().trim().max(60).default("Jakarta"),
	showPrincipalSignature: z.boolean().default(true),
	principalRole: z
		.string()
		.trim()
		.max(80)
		.default("Mengetahui,\nKepala Sekolah"),
	principalName: z.string().trim().max(80).default(""),
	principalNip: z.string().trim().max(40).default(""),
	teacherRole: z.string().trim().max(80).default("Guru Mata Pelajaran"),
	teacherName: z.string().trim().max(80).default(""),
	teacherNip: z.string().trim().max(40).default(""),
});

export type PdfReportConfig = z.infer<typeof pdfReportConfigSchema>;

export const DEFAULT_PDF_REPORT_CONFIG: PdfReportConfig =
	pdfReportConfigSchema.parse({});

export const PDF_ACCENT_PALETTES: Record<
	PdfReportConfig["accentTheme"],
	{
		label: string;
		hex: string;
		rgb: [number, number, number];
		lightRgb: [number, number, number];
	}
> = {
	sky: {
		label: "Biru Resmi",
		hex: "#0369a1",
		rgb: [3, 105, 161],
		lightRgb: [240, 249, 255],
	},
	emerald: {
		label: "Hijau Sekolah",
		hex: "#047857",
		rgb: [4, 120, 87],
		lightRgb: [236, 253, 245],
	},
	slate: {
		label: "Hitam Klasik",
		hex: "#1e293b",
		rgb: [30, 41, 59],
		lightRgb: [248, 250, 252],
	},
	violet: {
		label: "Ungu Modern",
		hex: "#6d28d9",
		rgb: [109, 40, 217],
		lightRgb: [245, 243, 255],
	},
};

const STORAGE_KEY = "robokoding_pdf_report_config";

export function mergePdfReportConfig(partial: unknown): PdfReportConfig {
	if (!partial || typeof partial !== "object") {
		return DEFAULT_PDF_REPORT_CONFIG;
	}
	const parsed = pdfReportConfigSchema.safeParse(partial);
	if (parsed.success) return parsed.data;
	return DEFAULT_PDF_REPORT_CONFIG;
}

export function getStoredPdfReportConfig(): PdfReportConfig {
	if (typeof window === "undefined") return DEFAULT_PDF_REPORT_CONFIG;
	try {
		const raw = window.localStorage.getItem(STORAGE_KEY);
		if (!raw) return DEFAULT_PDF_REPORT_CONFIG;
		return mergePdfReportConfig(JSON.parse(raw));
	} catch {
		return DEFAULT_PDF_REPORT_CONFIG;
	}
}

export function saveStoredPdfReportConfig(config: PdfReportConfig): void {
	if (typeof window === "undefined") return;
	try {
		window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
	} catch {
		// ignore quota errors
	}
}

/**
 * Compresses an uploaded school crest / logo onto Canvas (<= 260px) while
 * preserving transparent PNG alpha channel for crisp Kop Surat rendering.
 */
export async function compressLogoFileToDataUrl(file: File): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onerror = () => reject(new Error("Gagal membaca file logo."));
		reader.onload = () => {
			const img = new Image();
			img.onerror = () =>
				reject(new Error("Format logo tidak didukung. Gunakan PNG atau JPG."));
			img.onload = () => {
				const maxDim = 260;
				let { width, height } = img;
				if (width > maxDim || height > maxDim) {
					const ratio = Math.min(maxDim / width, maxDim / height);
					width = Math.max(1, Math.round(width * ratio));
					height = Math.max(1, Math.round(height * ratio));
				}
				const canvas = document.createElement("canvas");
				canvas.width = width;
				canvas.height = height;
				const ctx = canvas.getContext("2d");
				if (!ctx) {
					resolve(String(reader.result));
					return;
				}
				ctx.clearRect(0, 0, width, height);
				ctx.drawImage(img, 0, 0, width, height);
				const isPng = file.type === "image/png" || file.type === "image/webp";
				resolve(
					isPng
						? canvas.toDataURL("image/png")
						: canvas.toDataURL("image/jpeg", 0.88),
				);
			};
			img.src = String(reader.result);
		};
		reader.readAsDataURL(file);
	});
}

function formatDurationCompact(sec: number): string {
	const m = Math.floor(sec / 60);
	const s = sec % 60;
	return `${m}m ${String(s).padStart(2, "0")}d`;
}

export function formatDateIdLong(date: Date): string {
	return new Intl.DateTimeFormat("id-ID", {
		day: "numeric",
		month: "long",
		year: "numeric",
	}).format(date);
}

function formatDateCompact(iso: string): string {
	try {
		return new Intl.DateTimeFormat("id-ID", {
			day: "2-digit",
			month: "short",
			year: "2-digit",
		}).format(new Date(iso));
	} catch {
		return "-";
	}
}

export function getPaperFormatMm(
	paperSize: PdfReportConfig["paperSize"],
): [number, number] {
	if (paperSize === "f4") return [215, 330]; // Folio Indonesia (F4)
	if (paperSize === "letter") return [215.9, 279.4];
	return [210, 297]; // ISO A4
}

function detectImageFormat(dataUrl: string): "PNG" | "JPEG" | "WEBP" {
	if (dataUrl.startsWith("data:image/png")) return "PNG";
	if (dataUrl.startsWith("data:image/webp")) return "WEBP";
	return "JPEG";
}

/**
 * Shared Indonesian Official School Kop Surat (Letterhead) renderer.
 * Returns the next vertical cursorY coordinate below the Kop Surat divider.
 */
export function renderOfficialKopSurat(
	doc: JsPdfInstance,
	config: PdfReportConfig,
	startY: number,
): number {
	const pageWidth = doc.internal.pageSize.getWidth();
	const margin = config.marginMm;
	const usableWidth = pageWidth - margin * 2;
	const accent = PDF_ACCENT_PALETTES[config.accentTheme];

	if (!config.showKop) {
		return startY;
	}

	const logoSize = 18;
	const hasLeftLogo = Boolean(config.logoLeftDataUrl);
	const hasRightLogo = Boolean(config.logoRightDataUrl);

	if (hasLeftLogo && config.logoLeftDataUrl) {
		try {
			doc.addImage(
				config.logoLeftDataUrl,
				detectImageFormat(config.logoLeftDataUrl),
				margin,
				startY,
				logoSize,
				logoSize,
				undefined,
				"FAST",
			);
		} catch {
			// skip malformed image gracefully
		}
	}

	if (hasRightLogo && config.logoRightDataUrl) {
		try {
			doc.addImage(
				config.logoRightDataUrl,
				detectImageFormat(config.logoRightDataUrl),
				pageWidth - margin - logoSize,
				startY,
				logoSize,
				logoSize,
				undefined,
				"FAST",
			);
		} catch {
			// skip malformed image gracefully
		}
	}

	const isCentered = config.kopAlign === "center";
	const leftInset = hasLeftLogo ? logoSize + 4 : 0;
	const rightInset = hasRightLogo ? logoSize + 4 : 0;
	const textMaxWidth = isCentered
		? usableWidth - Math.max(leftInset, rightInset) * 2
		: usableWidth - leftInset - rightInset;
	const textX = isCentered ? pageWidth / 2 : margin + leftInset;
	const textAlign = isCentered ? "center" : "left";

	let textY = startY + 4;

	if (config.institutionLine.trim()) {
		doc.setFont("helvetica", "bold");
		doc.setFontSize(10);
		doc.setTextColor(51, 65, 85);
		const instLines = doc.splitTextToSize(
			config.institutionLine.trim().toUpperCase(),
			Math.max(60, textMaxWidth),
		);
		doc.text(instLines, textX, textY, { align: textAlign });
		textY += instLines.length * 4.2;
	}

	if (config.schoolName.trim()) {
		doc.setFont("helvetica", "bold");
		doc.setFontSize(14);
		doc.setTextColor(15, 23, 42);
		const schoolLines = doc.splitTextToSize(
			config.schoolName.trim().toUpperCase(),
			Math.max(60, textMaxWidth),
		);
		doc.text(schoolLines, textX, textY + 1, { align: textAlign });
		textY += schoolLines.length * 5.6 + 1;
	}

	if (config.schoolSubtitle.trim()) {
		doc.setFont("helvetica", "normal");
		doc.setFontSize(8.5);
		doc.setTextColor(71, 85, 105);
		const subLines = doc.splitTextToSize(
			config.schoolSubtitle.trim(),
			Math.max(60, textMaxWidth),
		);
		doc.text(subLines, textX, textY, { align: textAlign });
		textY += subLines.length * 3.8;
	}

	const kopBottomY = Math.max(
		startY + (hasLeftLogo || hasRightLogo ? logoSize + 2 : 0),
		textY + 1.5,
	);

	if (config.kopBorderStyle === "double") {
		doc.setDrawColor(15, 23, 42);
		doc.setLineWidth(0.8);
		doc.line(margin, kopBottomY, pageWidth - margin, kopBottomY);
		doc.setLineWidth(0.25);
		doc.line(margin, kopBottomY + 1.2, pageWidth - margin, kopBottomY + 1.2);
		return kopBottomY + 6;
	}
	if (config.kopBorderStyle === "single") {
		doc.setDrawColor(accent.rgb[0], accent.rgb[1], accent.rgb[2]);
		doc.setLineWidth(0.5);
		doc.line(margin, kopBottomY, pageWidth - margin, kopBottomY);
		return kopBottomY + 5.5;
	}
	return kopBottomY + 4;
}

export function renderSignatureBlock(
	doc: JsPdfInstance,
	config: PdfReportConfig,
	afterY: number,
): void {
	if (!config.showSignature) return;

	const pageWidth = doc.internal.pageSize.getWidth();
	const pageHeight = doc.internal.pageSize.getHeight();
	const margin = config.marginMm;
	const usableWidth = pageWidth - margin * 2;

	const sigBlockHeight = 40;
	let sigY = afterY + 10;
	if (sigY + sigBlockHeight > pageHeight - 16) {
		doc.addPage();
		sigY = margin + 6;
	}

	const todayId = formatDateIdLong(new Date());
	const cityDateLine = `${config.signatureCity.trim() || "Indonesia"}, ${todayId}`;

	const leftCenterX = margin + usableWidth * 0.22;
	const rightCenterX = margin + usableWidth * 0.78;

	doc.setFont("helvetica", "normal");
	doc.setFontSize(9);
	doc.setTextColor(30, 41, 59);

	doc.text(cityDateLine, rightCenterX, sigY, { align: "center" });
	const teacherRoleLines = (
		config.teacherRole.trim() || "Guru Mata Pelajaran"
	).split("\n");
	doc.text(teacherRoleLines, rightCenterX, sigY + 4.8, { align: "center" });

	if (config.showPrincipalSignature) {
		const principalRoleLines = (
			config.principalRole.trim() || "Mengetahui,\nKepala Sekolah"
		).split("\n");
		doc.text(principalRoleLines, leftCenterX, sigY + 4.8, {
			align: "center",
		});
	}

	const nameY = sigY + 27;
	doc.setFont("helvetica", "bold");
	doc.setFontSize(9.5);
	doc.setTextColor(15, 23, 42);

	const tName = config.teacherName.trim() || "( ________________________ )";
	doc.text(tName, rightCenterX, nameY, { align: "center" });
	if (config.teacherName.trim()) {
		const w = doc.getTextWidth(tName);
		doc.setLineWidth(0.25);
		doc.line(
			rightCenterX - w / 2,
			nameY + 0.9,
			rightCenterX + w / 2,
			nameY + 0.9,
		);
	}
	if (config.teacherNip.trim()) {
		doc.setFont("helvetica", "normal");
		doc.setFontSize(8);
		doc.setTextColor(71, 85, 105);
		doc.text(
			`NIP/NIY. ${config.teacherNip.trim()}`,
			rightCenterX,
			nameY + 4.5,
			{
				align: "center",
			},
		);
	}

	if (config.showPrincipalSignature) {
		doc.setFont("helvetica", "bold");
		doc.setFontSize(9.5);
		doc.setTextColor(15, 23, 42);
		const pName = config.principalName.trim() || "( ________________________ )";
		doc.text(pName, leftCenterX, nameY, { align: "center" });
		if (config.principalName.trim()) {
			const w = doc.getTextWidth(pName);
			doc.setLineWidth(0.25);
			doc.line(
				leftCenterX - w / 2,
				nameY + 0.9,
				leftCenterX + w / 2,
				nameY + 0.9,
			);
		}
		if (config.principalNip.trim()) {
			doc.setFont("helvetica", "normal");
			doc.setFontSize(8);
			doc.setTextColor(71, 85, 105);
			doc.text(
				`NIP/NIY. ${config.principalNip.trim()}`,
				leftCenterX,
				nameY + 4.5,
				{ align: "center" },
			);
		}
	}
}

export function renderPageFooters(
	doc: JsPdfInstance,
	config: PdfReportConfig,
	footerPrefix = "Dicetak melalui RoboKoding",
): void {
	const pageWidth = doc.internal.pageSize.getWidth();
	const pageHeight = doc.internal.pageSize.getHeight();
	const margin = config.marginMm;
	const totalPages = doc.getNumberOfPages();
	const dateText = formatDateIdLong(new Date());

	for (let p = 1; p <= totalPages; p++) {
		doc.setPage(p);
		doc.setFont("helvetica", "normal");
		doc.setFontSize(7.5);
		doc.setTextColor(148, 163, 184);
		doc.text(`${footerPrefix} • ${dateText}`, margin, pageHeight - 7);
		doc.text(
			`Halaman ${p} dari ${totalPages}`,
			pageWidth - margin,
			pageHeight - 7,
			{ align: "right" },
		);
	}
}

export async function downloadExamResultsPdf(
	rows: TeacherExamResultRow[],
	config: PdfReportConfig,
): Promise<void> {
	const [{ jsPDF }, { default: autoTable }] = await Promise.all([
		import("jspdf"),
		import("jspdf-autotable"),
	]);

	const format = getPaperFormatMm(config.paperSize);
	const doc = new jsPDF({
		orientation: config.orientation,
		unit: "mm",
		format,
		compress: true,
	});

	const pageWidth = doc.internal.pageSize.getWidth();
	const margin = config.marginMm;
	const usableWidth = pageWidth - margin * 2;
	const accent = PDF_ACCENT_PALETTES[config.accentTheme];
	const baseFontPt =
		config.fontSize === "sm" ? 8 : config.fontSize === "lg" ? 10 : 9;

	// ── 1. Official Indonesian Kop Surat (Letterhead) ─────────────────────────
	let cursorY = renderOfficialKopSurat(doc, config, margin);

	// ── 2. Document Title, Prominent Class Badge & Academic Info ──────────────
	if (config.documentTitle.trim()) {
		doc.setFont("helvetica", "bold");
		doc.setFontSize(12.5);
		doc.setTextColor(15, 23, 42);
		doc.text(
			config.documentTitle.trim().toUpperCase(),
			pageWidth / 2,
			cursorY,
			{
				align: "center",
			},
		);
		cursorY += 4.2;
	}

	const uniqueGrades = Array.from(new Set(rows.map((r) => r.grade))).sort(
		(a, b) => a - b,
	);
	const singleGrade = uniqueGrades.length === 1 ? uniqueGrades[0] : null;

	if (singleGrade !== null) {
		const classText = `KELAS ${singleGrade}`;
		doc.setFont("helvetica", "bold");
		doc.setFontSize(10.5);
		const textWidth = doc.getTextWidth(classText);
		const pillWidth = textWidth + 11;
		const pillHeight = 6.6;
		const pillX = (pageWidth - pillWidth) / 2;
		const pillY = cursorY - 0.6;

		doc.setFillColor(
			accent.lightRgb[0],
			accent.lightRgb[1],
			accent.lightRgb[2],
		);
		doc.setDrawColor(accent.rgb[0], accent.rgb[1], accent.rgb[2]);
		doc.setLineWidth(0.35);
		doc.roundedRect(pillX, pillY, pillWidth, pillHeight, 1.8, 1.8, "FD");

		doc.setTextColor(accent.rgb[0], accent.rgb[1], accent.rgb[2]);
		doc.text(classText, pageWidth / 2, pillY + 4.55, { align: "center" });
		cursorY = pillY + pillHeight + 4.2;
	} else {
		cursorY += 0.8;
	}

	const metaParts = [
		config.subjectName.trim(),
		config.academicPeriod.trim(),
	].filter(Boolean);

	if (metaParts.length > 0) {
		doc.setFont("helvetica", "normal");
		doc.setFontSize(8.5);
		doc.setTextColor(71, 85, 105);
		const metaLine = doc.splitTextToSize(metaParts.join("  •  "), usableWidth);
		doc.text(metaLine, pageWidth / 2, cursorY, { align: "center" });
		cursorY += metaLine.length * 3.8 + 3;
	} else {
		cursorY += 2;
	}

	// ── 3. Summary KPI Strip ──────────────────────────────────────────────────
	if (config.showSummaryStrip) {
		const total = rows.length;
		const avg =
			total > 0
				? (rows.reduce((sum, r) => sum + r.score, 0) / total).toFixed(1)
				: "0.0";
		const passed = rows.filter((r) => r.completedGoal).length;
		const highest = total > 0 ? Math.max(...rows.map((r) => r.score)) : 0;

		const stats = [
			{ label: "Total Peserta", value: `${total} siswa` },
			{ label: "Rata-rata Nilai", value: avg },
			{ label: "Tuntas 100%", value: `${passed} / ${total}` },
			{ label: "Nilai Tertinggi", value: String(highest) },
		];

		const boxGap = 3;
		const boxWidth = (usableWidth - boxGap * 3) / 4;
		const boxHeight = 13;

		for (const [i, stat] of stats.entries()) {
			const x = margin + i * (boxWidth + boxGap);
			doc.setFillColor(
				accent.lightRgb[0],
				accent.lightRgb[1],
				accent.lightRgb[2],
			);
			doc.setDrawColor(203, 213, 225);
			doc.setLineWidth(0.25);
			doc.roundedRect(x, cursorY, boxWidth, boxHeight, 2, 2, "FD");

			doc.setFont("helvetica", "normal");
			doc.setFontSize(7.5);
			doc.setTextColor(71, 85, 105);
			doc.text(stat.label, x + 3, cursorY + 4.8);

			doc.setFont("helvetica", "bold");
			doc.setFontSize(10.5);
			doc.setTextColor(15, 23, 42);
			doc.text(stat.value, x + 3, cursorY + 10.2);
		}
		cursorY += boxHeight + 5;
	}

	// ── 4. Dynamic Columns & Exam Results Table ───────────────────────────────
	const head: string[] = ["No", "Nama Siswa"];
	if (config.columns.grade) head.push("Kelas");
	if (config.columns.classCode) head.push("Kode Kelas");
	if (config.columns.levelTitle) head.push("Soal Ujian");
	if (config.columns.progress) head.push("Status / Progres");
	if (config.columns.duration) head.push("Durasi");
	head.push("Nilai", "Pred.");
	if (config.columns.teacherNote) head.push("Catatan Guru");
	if (config.columns.examDate) head.push("Tanggal");

	const scoreColIdx = head.indexOf("Nilai");
	const predColIdx = head.indexOf("Pred.");

	const body = rows.map((row, idx) => {
		const cells: (string | number)[] = [idx + 1, row.studentName];
		if (config.columns.grade) cells.push(`Kls ${row.grade} (${row.phase})`);
		if (config.columns.classCode) cells.push(row.classCode || "-");
		if (config.columns.levelTitle) cells.push(row.levelTitle);
		if (config.columns.progress) {
			cells.push(
				row.completedGoal ? "Tuntas (100%)" : `Progres ${row.progressPercent}%`,
			);
		}
		if (config.columns.duration) {
			cells.push(formatDurationCompact(row.timeTakenSeconds));
		}
		cells.push(row.score, row.predicate);
		if (config.columns.teacherNote) {
			cells.push(row.teacherNote?.trim() || "-");
		}
		if (config.columns.examDate) {
			cells.push(formatDateCompact(row.createdAt));
		}
		return cells;
	});

	const columnStyles: Record<
		number,
		{
			halign?: "left" | "center" | "right";
			cellWidth?: number | "auto";
			fontStyle?: "normal" | "bold";
		}
	> = {
		0: { halign: "center", cellWidth: 10 },
		[scoreColIdx]: { halign: "center", fontStyle: "bold", cellWidth: 14 },
		[predColIdx]: { halign: "center", fontStyle: "bold", cellWidth: 15 },
	};

	autoTable(doc, {
		startY: cursorY,
		margin: { left: margin, right: margin, bottom: 16 },
		head: [head],
		body,
		theme: "grid",
		styles: {
			font: "helvetica",
			fontSize: baseFontPt,
			cellPadding: 2.3,
			textColor: [30, 41, 59],
			lineColor: [203, 213, 225],
			lineWidth: 0.2,
			valign: "middle",
		},
		headStyles: {
			fillColor: accent.rgb,
			textColor: [255, 255, 255],
			fontStyle: "bold",
			halign: "center",
		},
		alternateRowStyles: {
			fillColor: [248, 250, 252],
		},
		columnStyles,
		didParseCell: (hookData) => {
			if (hookData.section === "body" && hookData.column.index === predColIdx) {
				const pred = String(hookData.cell.raw ?? "");
				if (pred === "A") {
					hookData.cell.styles.textColor = [4, 120, 87];
				} else if (pred === "B") {
					hookData.cell.styles.textColor = [3, 105, 161];
				} else if (pred === "C") {
					hookData.cell.styles.textColor = [180, 83, 9];
				} else {
					hookData.cell.styles.textColor = [190, 18, 60];
				}
			}
		},
	});

	const finalTableY =
		(doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
			?.finalY ?? cursorY + 20;

	// ── 5. Official Signature Block & Page Footers ────────────────────────────
	renderSignatureBlock(doc, config, finalTableY);
	renderPageFooters(doc, config);

	const dateSlug = new Date().toISOString().slice(0, 10);
	const gradeSlug = singleGrade !== null ? `-kelas-${singleGrade}` : "";
	doc.save(`nilai-ujian-praktik${gradeSlug}-${dateSlug}.pdf`);
}
