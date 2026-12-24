import type { ModuleRow } from "#/db";
import {
	ASSESSMENT_ROLE_META,
	analyzeCurriculumAlignment,
	LESSON_STAGE_LABEL,
	MEDIA_REF_KIND_LABEL,
	normalizeCurriculumPlan,
} from "#/lib/curriculum-plan";
import {
	getPaperFormatMm,
	PDF_ACCENT_PALETTES,
	type PdfReportConfig,
	renderOfficialKopSurat,
	renderPageFooters,
	renderSignatureBlock,
} from "#/lib/pdf-report";
import { type LevelType, PHASE_META } from "#/lib/types";
import type { TeacherLevelRow } from "#/server/functions";

const LEVEL_TYPE_PRINT: Record<LevelType, string> = {
	lesson: "Kartu Materi",
	quiz: "Kuis Interaktif",
	grid_puzzle: "Misi Robot",
};

/**
 * Generates and downloads an official Indonesian Kurikulum Merdeka
 * 5-Pillar Modul Ajar PDF complete with school Kop Surat & signature block.
 * Dynamically lazy-loads jsPDF + jspdf-autotable on click (0 KB initial bundle cost).
 */
export async function downloadCurriculumModulePdf(
	mod: ModuleRow,
	modLevels: TeacherLevelRow[],
	config: PdfReportConfig,
): Promise<void> {
	const [{ jsPDF }, { default: autoTable }] = await Promise.all([
		import("jspdf"),
		import("jspdf-autotable"),
	]);

	const plan = normalizeCurriculumPlan(mod.curriculumPlanJson, mod.phase);
	const alignment = analyzeCurriculumAlignment(plan, modLevels);

	const format = getPaperFormatMm(config.paperSize);
	const doc = new jsPDF({
		orientation: "portrait",
		unit: "mm",
		format,
		compress: true,
	});

	const pageWidth = doc.internal.pageSize.getWidth();
	const pageHeight = doc.internal.pageSize.getHeight();
	const margin = config.marginMm;
	const usableWidth = pageWidth - margin * 2;
	const accent = PDF_ACCENT_PALETTES[config.accentTheme];

	const getLastTableY = (fallback: number) =>
		(doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
			?.finalY ?? fallback;

	const ensureSpace = (neededMm: number, currentY: number): number => {
		if (currentY + neededMm > pageHeight - 16) {
			doc.addPage();
			return margin;
		}
		return currentY;
	};

	const drawSectionHeading = (title: string, y: number): number => {
		const safeY = ensureSpace(14, y);
		doc.setFillColor(
			accent.lightRgb[0],
			accent.lightRgb[1],
			accent.lightRgb[2],
		);
		doc.setDrawColor(accent.rgb[0], accent.rgb[1], accent.rgb[2]);
		doc.setLineWidth(0.3);
		doc.roundedRect(margin, safeY, usableWidth, 7.2, 1.4, 1.4, "FD");

		doc.setFont("helvetica", "bold");
		doc.setFontSize(9.5);
		doc.setTextColor(accent.rgb[0], accent.rgb[1], accent.rgb[2]);
		doc.text(title.toUpperCase(), margin + 3.2, safeY + 4.9);
		return safeY + 10;
	};

	// ── 1. Official Kop Surat ─────────────────────────────────────────────────
	let cursorY = renderOfficialKopSurat(doc, config, margin);

	// ── 2. Document Title & Phase/Grade Badge ─────────────────────────────────
	doc.setFont("helvetica", "bold");
	doc.setFontSize(12.5);
	doc.setTextColor(15, 23, 42);
	doc.text("MODUL AJAR KURIKULUM MERDEKA", pageWidth / 2, cursorY, {
		align: "center",
	});
	cursorY += 4.6;

	const targetGradeText =
		plan.goals.targetGrades.length > 0
			? `KELAS ${plan.goals.targetGrades.join(" & ")}`
			: PHASE_META[mod.phase].grades.toUpperCase();
	const badgeText = `FASE ${mod.phase}  •  ${targetGradeText}`;
	doc.setFont("helvetica", "bold");
	doc.setFontSize(9.5);
	const badgeW = doc.getTextWidth(badgeText) + 10;
	const badgeH = 6.2;
	const badgeX = (pageWidth - badgeW) / 2;
	const badgeY = cursorY - 0.6;

	doc.setFillColor(accent.lightRgb[0], accent.lightRgb[1], accent.lightRgb[2]);
	doc.setDrawColor(accent.rgb[0], accent.rgb[1], accent.rgb[2]);
	doc.setLineWidth(0.35);
	doc.roundedRect(badgeX, badgeY, badgeW, badgeH, 1.8, 1.8, "FD");
	doc.setTextColor(accent.rgb[0], accent.rgb[1], accent.rgb[2]);
	doc.text(badgeText, pageWidth / 2, badgeY + 4.3, { align: "center" });
	cursorY = badgeY + badgeH + 4;

	const subMeta = [config.subjectName.trim(), config.academicPeriod.trim()]
		.filter(Boolean)
		.join("  •  ");
	if (subMeta) {
		doc.setFont("helvetica", "normal");
		doc.setFontSize(8.5);
		doc.setTextColor(71, 85, 105);
		doc.text(subMeta, pageWidth / 2, cursorY, { align: "center" });
		cursorY += 5.5;
	}

	// ── 3. Identitas Modul ────────────────────────────────────────────────────
	autoTable(doc, {
		startY: cursorY,
		margin: { left: margin, right: margin, bottom: 16 },
		theme: "grid",
		styles: {
			font: "helvetica",
			fontSize: 8.5,
			cellPadding: 2.2,
			textColor: [30, 41, 59],
			lineColor: [203, 213, 225],
			lineWidth: 0.2,
		},
		columnStyles: {
			0: {
				fontStyle: "bold",
				cellWidth: 42,
				fillColor: [248, 250, 252],
			},
		},
		body: [
			["Judul Modul Ajar", `${mod.title} (Modul #${mod.orderIndex})`],
			["Deskripsi Singkat", mod.description],
			[
				"Fase / Kelas / Alokasi",
				`Fase ${mod.phase} (${targetGradeText})  •  ${plan.goals.durationJp}`,
			],
			[
				"Nilai Karakter",
				plan.goals.characterValues.length > 0
					? plan.goals.characterValues.join(", ")
					: "-",
			],
			[
				"Prasyarat Belajar",
				plan.goals.prerequisites.length > 0
					? plan.goals.prerequisites.join("; ")
					: "Tidak ada prasyarat khusus.",
			],
			[
				"Kelengkapan & Evaluasi",
				`${alignment.completedPillarCount}/5 Pilar Lengkap (${alignment.completionPercent}%)  •  ${modLevels.length} Aktivitas Interaktif  •  KKTP Minimal: ${plan.evaluation.passingScore}`,
			],
		],
	});
	cursorY = getLastTableY(cursorY + 25) + 5;

	// ── PILAR 1: TUJUAN PEMBELAJARAN (CP & TP) ────────────────────────────────
	cursorY = drawSectionHeading(
		"1. Tujuan Pembelajaran (CP & Alur Tujuan)",
		cursorY,
	);

	if (plan.goals.capaianPembelajaran.trim()) {
		doc.setFont("helvetica", "bold");
		doc.setFontSize(8.5);
		doc.setTextColor(15, 23, 42);
		doc.text("Capaian Pembelajaran (CP):", margin, cursorY);
		cursorY += 4;

		doc.setFont("helvetica", "normal");
		doc.setFontSize(8.5);
		doc.setTextColor(51, 65, 85);
		const cpLines = doc.splitTextToSize(
			plan.goals.capaianPembelajaran.trim(),
			usableWidth,
		);
		doc.text(cpLines, margin, cursorY);
		cursorY += cpLines.length * 4 + 3;
	}

	autoTable(doc, {
		startY: cursorY,
		margin: { left: margin, right: margin, bottom: 16 },
		head: [
			["Kode", "Tujuan Pembelajaran (TP)", "Aktivitas / Evaluasi Tertaut"],
		],
		body:
			alignment.objectiveCoverage.length > 0
				? alignment.objectiveCoverage.map((row) => [
						row.objective.code,
						row.objective.statement,
						row.linkedLevels.length > 0
							? row.linkedLevels
									.map(
										(l) =>
											`• ${l.title} (${ASSESSMENT_ROLE_META[l.assessmentRole].shortLabel})`,
									)
									.join("\n")
							: "(Belum ditautkan ke soal)",
					])
				: [["-", "Belum ada tujuan pembelajaran tertulis.", "-"]],
		theme: "grid",
		styles: {
			font: "helvetica",
			fontSize: 8.2,
			cellPadding: 2.2,
			textColor: [30, 41, 59],
			lineColor: [203, 213, 225],
			lineWidth: 0.2,
			valign: "top",
		},
		headStyles: {
			fillColor: accent.rgb,
			textColor: [255, 255, 255],
			fontStyle: "bold",
		},
		columnStyles: {
			0: { cellWidth: 16, fontStyle: "bold", halign: "center" },
			2: { cellWidth: 56 },
		},
	});
	cursorY = getLastTableY(cursorY + 20) + 5;

	// ── PILAR 2: MATERI & BAHAN AJAR ──────────────────────────────────────────
	cursorY = drawSectionHeading("2. Materi & Bahan Ajar", cursorY);

	if (plan.materials.coreConcepts.length > 0) {
		doc.setFont("helvetica", "bold");
		doc.setFontSize(8.5);
		doc.setTextColor(15, 23, 42);
		doc.text("Konsep Inti:", margin, cursorY);
		cursorY += 4;

		doc.setFont("helvetica", "normal");
		doc.setFontSize(8.5);
		doc.setTextColor(51, 65, 85);
		for (const concept of plan.materials.coreConcepts) {
			const lines = doc.splitTextToSize(`• ${concept}`, usableWidth - 2);
			cursorY = ensureSpace(lines.length * 4 + 1, cursorY);
			doc.text(lines, margin + 2, cursorY);
			cursorY += lines.length * 4 + 0.8;
		}
		cursorY += 2;
	}

	if (plan.materials.teacherBriefing.trim()) {
		cursorY = ensureSpace(14, cursorY);
		doc.setFont("helvetica", "bold");
		doc.setFontSize(8.5);
		doc.setTextColor(15, 23, 42);
		doc.text("Panduan & Analogi untuk Guru:", margin, cursorY);
		cursorY += 4;

		doc.setFont("helvetica", "normal");
		doc.setFontSize(8.5);
		doc.setTextColor(51, 65, 85);
		const briefLines = doc.splitTextToSize(
			plan.materials.teacherBriefing.trim(),
			usableWidth,
		);
		doc.text(briefLines, margin, cursorY);
		cursorY += briefLines.length * 4 + 3;
	}

	if (plan.materials.glossary.length > 0) {
		autoTable(doc, {
			startY: cursorY,
			margin: { left: margin, right: margin, bottom: 16 },
			head: [["Istilah Kunci (Glosarium)", "Penjelasan Ramah Anak"]],
			body: plan.materials.glossary.map((g) => [g.term, g.meaning]),
			theme: "grid",
			styles: {
				font: "helvetica",
				fontSize: 8.2,
				cellPadding: 2.1,
				textColor: [30, 41, 59],
				lineColor: [203, 213, 225],
				lineWidth: 0.2,
			},
			headStyles: {
				fillColor: accent.rgb,
				textColor: [255, 255, 255],
				fontStyle: "bold",
			},
			columnStyles: {
				0: { cellWidth: 46, fontStyle: "bold" },
			},
		});
		cursorY = getLastTableY(cursorY + 18) + 5;
	}

	// ── PILAR 3: METODE & SKENARIO PEMBELAJARAN ───────────────────────────────
	cursorY = drawSectionHeading("3. Metode & Skenario Pembelajaran", cursorY);

	if (plan.methods.approaches.length > 0) {
		doc.setFont("helvetica", "bold");
		doc.setFontSize(8.5);
		doc.setTextColor(15, 23, 42);
		doc.text(
			`Model / Pendekatan: ${plan.methods.approaches.join(" • ")}`,
			margin,
			cursorY,
		);
		cursorY += 5;
	}

	autoTable(doc, {
		startY: cursorY,
		margin: { left: margin, right: margin, bottom: 16 },
		head: [["Tahap & Waktu", "Kegiatan", "Aktivitas Guru", "Aktivitas Siswa"]],
		body:
			plan.methods.lessonFlow.length > 0
				? plan.methods.lessonFlow.map((step) => [
						`${LESSON_STAGE_LABEL[step.stage]}\n(${step.durationMinutes} menit)`,
						step.title,
						step.teacherAction,
						step.studentAction,
					])
				: [["-", "Skenario pembelajaran belum diisi.", "-", "-"]],
		theme: "grid",
		styles: {
			font: "helvetica",
			fontSize: 8,
			cellPadding: 2.1,
			textColor: [30, 41, 59],
			lineColor: [203, 213, 225],
			lineWidth: 0.2,
			valign: "top",
		},
		headStyles: {
			fillColor: accent.rgb,
			textColor: [255, 255, 255],
			fontStyle: "bold",
		},
		columnStyles: {
			0: { cellWidth: 32, fontStyle: "bold" },
			1: { cellWidth: 34, fontStyle: "bold" },
		},
	});
	cursorY = getLastTableY(cursorY + 24) + 3.5;

	if (
		plan.methods.differentiation.support.trim() ||
		plan.methods.differentiation.enrichment.trim()
	) {
		autoTable(doc, {
			startY: cursorY,
			margin: { left: margin, right: margin, bottom: 16 },
			theme: "grid",
			styles: {
				font: "helvetica",
				fontSize: 8,
				cellPadding: 2.1,
				textColor: [30, 41, 59],
				lineColor: [203, 213, 225],
				lineWidth: 0.2,
			},
			columnStyles: {
				0: { cellWidth: 42, fontStyle: "bold", fillColor: [248, 250, 252] },
			},
			body: [
				[
					"Diferensiasi: Pendampingan",
					plan.methods.differentiation.support.trim() || "-",
				],
				[
					"Diferensiasi: Pengayaan",
					plan.methods.differentiation.enrichment.trim() || "-",
				],
			],
		});
		cursorY = getLastTableY(cursorY + 14) + 5;
	}

	// ── PILAR 4: MEDIA & ALAT PERAGA ──────────────────────────────────────────
	cursorY = drawSectionHeading("4. Media & Sumber Belajar", cursorY);

	autoTable(doc, {
		startY: cursorY,
		margin: { left: margin, right: margin, bottom: 16 },
		head: [["Kategori Media", "Rincian Media & Alat Peraga"]],
		body: [
			[
				"Media Digital RoboKoding\n(Otomatis Terintegrasi)",
				alignment.digitalMediaDetected.map((m) => `• ${m}`).join("\n"),
			],
			[
				"Alat Peraga Fisik / Kelas\n(Unplugged & Sarana)",
				plan.media.physicalTools.length > 0
					? plan.media.physicalTools.map((t) => `• ${t}`).join("\n")
					: "-",
			],
			...(plan.media.references.length > 0
				? [
						[
							"Referensi / LKPD / Bahan",
							plan.media.references
								.map(
									(ref) =>
										`• [${MEDIA_REF_KIND_LABEL[ref.kind]}] ${ref.label}${ref.note ? `: ${ref.note}` : ""}${ref.url ? ` (${ref.url})` : ""}`,
								)
								.join("\n"),
						],
					]
				: []),
		],
		theme: "grid",
		styles: {
			font: "helvetica",
			fontSize: 8.2,
			cellPadding: 2.2,
			textColor: [30, 41, 59],
			lineColor: [203, 213, 225],
			lineWidth: 0.2,
			valign: "top",
		},
		headStyles: {
			fillColor: accent.rgb,
			textColor: [255, 255, 255],
			fontStyle: "bold",
		},
		columnStyles: {
			0: { cellWidth: 48, fontStyle: "bold", fillColor: [248, 250, 252] },
		},
	});
	cursorY = getLastTableY(cursorY + 20) + 5;

	// ── PILAR 5: EVALUASI, PEMETAAN SOAL & RUBRIK KKTP ───────────────────────
	cursorY = drawSectionHeading(
		"5. Evaluasi, Pemetaan Soal & Rubrik KKTP",
		cursorY,
	);

	if (plan.evaluation.assessmentSummary.trim()) {
		doc.setFont("helvetica", "normal");
		doc.setFontSize(8.5);
		doc.setTextColor(51, 65, 85);
		const evalLines = doc.splitTextToSize(
			`${plan.evaluation.assessmentSummary.trim()} (KKTP Minimal: ${plan.evaluation.passingScore})`,
			usableWidth,
		);
		doc.text(evalLines, margin, cursorY);
		cursorY += evalLines.length * 4 + 3;
	}

	const objectiveCodeById = new Map<string, string>();
	for (const obj of plan.goals.objectives) {
		objectiveCodeById.set(obj.id, obj.code);
	}

	if (modLevels.length > 0) {
		autoTable(doc, {
			startY: cursorY,
			margin: { left: margin, right: margin, bottom: 16 },
			head: [["#", "Judul Aktivitas / Soal", "Tipe", "Peran Asesmen", "TP"]],
			body: modLevels.map((lvl) => {
				const tpCodes = (lvl.objectiveIds ?? [])
					.map((id) => objectiveCodeById.get(id) ?? id)
					.join(", ");
				return [
					`#${lvl.orderIndex}`,
					lvl.title,
					LEVEL_TYPE_PRINT[lvl.type],
					ASSESSMENT_ROLE_META[lvl.assessmentRole ?? "formative"].shortLabel,
					tpCodes || "-",
				];
			}),
			theme: "grid",
			styles: {
				font: "helvetica",
				fontSize: 8,
				cellPadding: 2,
				textColor: [30, 41, 59],
				lineColor: [203, 213, 225],
				lineWidth: 0.2,
			},
			headStyles: {
				fillColor: accent.rgb,
				textColor: [255, 255, 255],
				fontStyle: "bold",
			},
			columnStyles: {
				0: { cellWidth: 11, halign: "center", fontStyle: "bold" },
				2: { cellWidth: 26, halign: "center" },
				3: { cellWidth: 24, halign: "center" },
				4: { cellWidth: 24, halign: "center", fontStyle: "bold" },
			},
		});
		cursorY = getLastTableY(cursorY + 18) + 4;
	}

	if (plan.evaluation.rubric.length > 0) {
		autoTable(doc, {
			startY: cursorY,
			margin: { left: margin, right: margin, bottom: 16 },
			head: [
				[
					"Aspek Penilaian",
					"Perlu Bimbingan (<65)",
					"Mulai Berkembang (65–74)",
					"Sesuai Harapan (75–89)",
					"Sangat Mahir (90–100)",
				],
			],
			body: plan.evaluation.rubric.map((r) => [
				r.aspect,
				r.needsGuidance,
				r.developing,
				r.proficient,
				r.exemplary,
			]),
			theme: "grid",
			styles: {
				font: "helvetica",
				fontSize: 7.5,
				cellPadding: 2,
				textColor: [30, 41, 59],
				lineColor: [203, 213, 225],
				lineWidth: 0.2,
				valign: "top",
			},
			headStyles: {
				fillColor: accent.rgb,
				textColor: [255, 255, 255],
				fontStyle: "bold",
				halign: "center",
			},
			columnStyles: {
				0: { cellWidth: 32, fontStyle: "bold", fillColor: [248, 250, 252] },
			},
		});
		cursorY = getLastTableY(cursorY + 20);
	}

	// ── 6. Signature Block & Footers ──────────────────────────────────────────
	renderSignatureBlock(doc, config, cursorY);
	renderPageFooters(doc, config, "Modul Ajar RoboKoding");

	const dateSlug = new Date().toISOString().slice(0, 10);
	doc.save(`modul-ajar-${mod.slug}-${dateSlug}.pdf`);
}
