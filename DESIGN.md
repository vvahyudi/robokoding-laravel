# RoboKoding Design System (`DESIGN.md`)

> Measured Master UI v2.5.3 architectural craft adapted to RoboKoding's 2 preserved Light/Dark brand palettes (`Ocean Breeze` & `Cosmic Night`) for Indonesian Elementary Students (SD Kelas 1-6), Parents, and Super Admin.

---

## 1. Design Read & Liveliness Dials

**Design Read:**
> Reading this as: Interactive EdTech web app and multi-role SaaS workspace for Indonesian elementary students (ages 6-12), parents, and super admin, in a tactile light-and-depth Master UI material language preserving RoboKoding's 2-theme Light/Dark palettes (`Ocean Breeze` & `Cosmic Night`), dial `ENERGY 2 / RHYTHM 2 / MOTION 2` (student learning arena) and scoped `ENERGY 1 / RHYTHM 1 / MOTION 1` (admin tables and forms).

**Dial:** `ENERGY 2 / RHYTHM 2 / MOTION 2`

| Dial | Value | How It Governs This System |
|---|---|---|
| **ENERGY** | **2 (Balanced)** | Warm, approachable play surfaces anchored by Bibo mascot and crisp calibrated color accents, balanced by calm editorial surfaces in teacher/admin workflows. Never rainbow slop, never sterile wireframe. |
| **RHYTHM** | **2 (Consistent with intentional breaks)** | Structural material ladder (tray -> base -> raised sheet -> inset well) stays predictable across routes while focal actions (Bibo dialogue, active mission board, primary ink CTA) break rhythm deliberately. |
| **MOTION** | **2 (Tactile transitions & purposeful feedback)** | Half-pixel hover lift (`-0.5px`), crisp active press sink (`+0.5px`), puzzle step execution, and celebration entrance. Zero perpetual loops (`prefers-reduced-motion` strips travel/scale completely). |

**Identity Motif:**
1. **Master UI Material Ladder & Half-Pixel Contour (`0.5px`)**: Every card, button, badge, well, and overlay communicates depth through specular top highlight (`inset 0 0.5px 0`), hairline contour rings (`box-shadow: 0 0 0 0.5px ...`), and calibrated multi-stop diffuse shadows rather than thick `border-2` / `border-4` boxes.
2. **Bibo Companion + Playful Display / Crisp Control Pairing**: Friendly `Fredoka` display headlines and Bibo SVG expressions give unmistakable RoboKoding character while `Nunito` UI copy and `tabular-nums` precision keep classroom readability effortless.

---

## 2. Master UI Reference Architecture (Measured from `https://ui.master.co/components`)

Every dimensional, lighting, and motion constant below is measured directly from live `ui.master.co/components` (Master UI v2.5.3) stylesheets and adapted without losing RoboKoding's preserved color palettes or child touch ergonomics.

### 2.1 The 6-Level Material Ladder

Confirmed across both `https://ui.master.co/` homepage showcase cards (`--card-padding: 1.25rem`, vertical `raised` -> `raised-low` face gradient + top `--surface-glow` in dark mode, `--dialog-radius: 1.25rem`, `--switch-width: 2.25rem` pearl thumb, `.tabs` hairline bottom rule) and `https://ui.master.co/components`:

Instead of painting every container `bg-white border-2 border-sky-200`, every surface occupies an explicit step on the material ladder:

| Level | CSS Variable | Role in RoboKoding |
|---|---|---|
| **0. Tray** | `--rk-surface-tray` | Recessed backdrop for grouped modules, exam roster strips, sidebar wells, and card-grid trays |
| **1. Base** | `--rk-surface-base` | Main page canvas (`body`) with subtle solid ground plane (replaces noisy multi-orb radial glow meshes) |
| **2. Inset (Well)** | `--rk-surface-inset` | Cut-in wells: text inputs, `<select>`, segmented control tracks, empty dropzones, program trays, code blocks |
| **3. Raised Low / Raised** | `--rk-surface-raised-low` / `--rk-surface-raised` | Primary resting sheets: cards, raised neutral buttons, table frames, modal content panels |
| **4. Floating** | `--rk-surface-floating` | Elevated overlays: dropdown menus, popovers, modal dialogs, tooltips |
| **5. Inverse / Ink** | `--rk-ink-high` -> `--rk-ink-low` | High-contrast primary actions, active toggles, switch filled tracks, active segmented thumbs |

### 2.2 Signature Contour, Specular Highlight & Shadow Stack

Measured from Master UI v2.5.3:
- `--contour-width: 0.5px` (crisp sub-pixel edge ring via `box-shadow`, zero chunky double borders)
- `--shadow-well`: `inset 0 1px 0 var(--rk-shade-well), 0 0 0 var(--contour-width) var(--rk-line-well)`
- `--shadow-pressed`: `inset 0 1px 2px -0.5px var(--rk-shade-press), inset 0 0 0 var(--contour-width) var(--rk-line-contour), 0 0.5px 0 var(--rk-lip)`
- `--shadow-flat`: `0 0 0 var(--contour-width) var(--rk-line-contour)`
- `--shadow-raised`: `inset 0 0.5px 0 var(--rk-highlight), 0 0 0 var(--contour-width) var(--rk-line-raised), 0 1px 2px var(--rk-shade-raised), 0 1px 2px -1px var(--rk-shade-1-dark), 0 2px 4px -2px var(--rk-shade-2-dark)`
- `--shadow-raised-hover`: `inset 0 0.5px 0 var(--rk-highlight), 0 0 0 var(--contour-width) var(--rk-line-raised-hover), 0 1px 2px -1px var(--rk-shade-1), 0 3px 6px -3px var(--rk-shade-2), 0 6px 12px -6px var(--rk-shade-3), 0 10px 20px -10px var(--rk-shade-4)`
- `--shadow-lifted`: `inset 0 0.5px 0 var(--rk-highlight), 0 0 0 var(--contour-width) var(--rk-line-edge), 0 1px 2px -1px var(--rk-shade-1), 0 3px 6px -3px var(--rk-shade-2), 0 6px 12px -6px var(--rk-shade-3), 0 12px 24px -12px var(--rk-shade-4), 0 24px 48px -24px var(--rk-shade-5)`
- `--shadow-floating`: `inset 0 0.5px 0 var(--rk-highlight), 0 0 0 var(--contour-width) var(--rk-line-contour), 0 1px 2px -1px var(--rk-shade-1), 0 3px 6px -3px var(--rk-shade-2), 0 6px 12px -6px var(--rk-shade-3), 0 12px 24px -12px var(--rk-shade-4), 0 24px 48px -24px var(--rk-shade-4), 0 48px 96px -48px var(--rk-shade-5)`
- `--shadow-overlay`: `var(--shadow-floating), 0 32px 64px -24px var(--rk-shade-overlay)`
- `--shadow-ink`: top specular double highlight + dark bottom inset bevel + edge contour + 3-stop grounded shadow
- `--shadow-ink-hover`: expanded 4-stop diffuse lift shadow
- `--shadow-ink-pressed`: inset press shadow (`inset 0 1px 3px`) + contour ring

### 2.3 Radius, Corner Shape & Spacing Constants

Measured directly from `ui.master.co/components`:
- `--radius-chip: 0.375rem` (6px): badges, inline code, compact tags (replaces pill soup)
- `--radius-control-sm: 0.5rem` (8px): compact buttons, table actions, segmented thumbs
- `--radius-control: 0.625rem` (10px): standard buttons, text inputs, selects
- `--radius-control-lg: 0.75rem` (12px): large kid play buttons, alert banners, dialog controls
- `--radius-surface: 1rem` (16px): cards, modal sheets, panels, trays (replaces bloated `rounded-3xl` 24px everywhere)
- Progressive squircle enhancement:
  ```css
  :root { --corner-shape: round; --corner-scale: 1; }
  @supports (corner-shape: squircle) {
    :root { --corner-shape: squircle; --corner-scale: 1.6; }
  }
  ```

### 2.4 Control Height Scale & Child Ergonomics

| Token | Value | Usage |
|---|---|---|
| `--height-control-xs` | `1.75rem` (28px) | Desktop inline compact action only (auto-expands to `2.75rem` / 44px hit-box on `@media (pointer: coarse)`) |
| `--height-control-sm` | `2rem` (32px) | Secondary toolbar buttons & compact filters (auto-expands hit-box on touch) |
| `--height-control` | `2.375rem` (38px) | Default desktop buttons, inputs, selects (Guru/Admin/Akun) |
| `--height-control-lg` | `2.75rem` (44px) | Mobile primary controls & WCAG R-03 minimum tap target |
| `--height-control-play` | `3rem` (48px) | Kid-friendly coding blocks, arrow pads, quiz options, and primary student CTAs |

### 2.5 Motion Physics

- `--lift: 0.5px`
- `--easing-glide: cubic-bezier(0.22, 1, 0.36, 1)`
- `--duration-press: 60ms`
- `--duration-quick: 160ms`
- `--duration-base: 280ms`
- `@media (prefers-reduced-motion: reduce)`: sets `--lift: 0px`, disables hover translation, disables all looping animations and transitions.

---

## 3. Preserved 2-Theme Light/Dark Color System (OKLCH, 100% WCAG AA Verified)

RoboKoding's Light (`Ocean Breeze`) and Dark (`Cosmic Night`) palettes are preserved in hue, mood, and identity. Only lightness/ink pairings on text-bearing buttons and badges are calibrated so **every pairing passes WCAG AA (>= 4.5:1 normal text, >= 3.0:1 non-text boundaries)**, verified via `antislop-human/contrast-check.py`.

### 3.1 Copy-Ready CSS Tokens

```css
:root {
  /* Measured Master UI structural constants */
  --contour-width: 0.5px;
  --corner-shape: round;
  --corner-scale: 1;
  --lift: 0.5px;
  --easing-glide: cubic-bezier(0.22, 1, 0.36, 1);
  --duration-press: 60ms;
  --duration-quick: 160ms;
  --duration-base: 280ms;

  /* Measured Master UI radius scale */
  --radius-chip: 0.375rem;
  --radius-control-sm: 0.5rem;
  --radius-control: 0.625rem;
  --radius-control-lg: 0.75rem;
  --radius-surface: 1rem;
  --radius: 0.625rem;

  /* Measured Master UI control heights */
  --height-control-xs: 1.75rem;
  --height-control-sm: 2rem;
  --height-control: 2.375rem;
  --height-control-lg: 2.75rem;
  --height-control-play: 3rem;

  /* Measured Master UI typography scale */
  --font-size-micro: 0.6875rem;
  --font-size-label: 0.71875rem;
  --font-size-caption: 0.75rem;
  --font-size-meta: 0.78125rem;
  --font-size-secondary: 0.8125rem;
  --font-size-control: 0.84375rem;
  --font-size-body: 0.875rem;
  --font-size-title: 0.9375rem;
  --font-weight-control: 600;
}

@supports (corner-shape: squircle) {
  :root {
    --corner-shape: squircle;
    --corner-scale: 1.6;
  }
}

/* Theme 1 (Default): Ocean Breeze (Preserved Fresh Sky, Emerald & Warm Amber) */
:root,
[data-theme="ocean-breeze"] {
  color-scheme: light;
  --rk-surface-base: oklch(0.975 0.012 244);
  --rk-surface-tray: oklch(0.948 0.017 244);
  --rk-surface-raised: oklch(1 0 0);
  --rk-surface-raised-low: oklch(0.992 0.005 244);
  --rk-surface-inset: oklch(0.954 0.014 244);
  --rk-surface-inset-hover: oklch(0.938 0.018 244);
  --rk-surface-floating: oklch(1 0 0);
  --rk-surface-chip: oklch(0.245 0.032 260 / 0.05);
  --rk-surface-scrim: oklch(0.20 0.025 255 / 0.32);

  --rk-control-high: oklch(1 0 0);
  --rk-control-low: oklch(0.985 0.006 244);

  --rk-text-strong: oklch(0.245 0.032 260);
  --rk-text-body: oklch(0.37 0.028 258);
  --rk-text-muted: oklch(0.49 0.024 260);
  --rk-text-disabled: oklch(0.64 0.02 260);

  --rk-line-hair: oklch(0.245 0.032 260 / 0.08);
  --rk-line-contour: oklch(0.245 0.032 260 / 0.14);
  --rk-line-divider: oklch(0.245 0.032 260 / 0.12);
  --rk-line-strong: oklch(0.245 0.032 260 / 0.24);
  --rk-line-mark: oklch(0.245 0.032 260 / 0.38);
  --rk-line-raised: oklch(0.245 0.032 260 / 0.15);
  --rk-line-raised-hover: oklch(0.245 0.032 260 / 0.24);
  --rk-line-well: oklch(0.245 0.032 260 / 0.10);

  --rk-highlight: oklch(1 0 0 / 0.95);
  --rk-lip: oklch(1 0 0 / 0.90);
  --rk-focus: oklch(0.50 0.135 242);
  --rk-focus-halo: oklch(0.50 0.135 242 / 0.18);

  /* Brand & semantic calibrated inks (all verified >= 5.5:1 WCAG AA) */
  --rk-primary: oklch(0.50 0.135 158);
  --rk-primary-high: oklch(0.54 0.14 158);
  --rk-primary-low: oklch(0.46 0.13 158);
  --rk-primary-fg: oklch(1 0 0);

  --rk-sky: oklch(0.50 0.135 242);
  --rk-sky-high: oklch(0.54 0.14 242);
  --rk-sky-low: oklch(0.46 0.13 242);
  --rk-sky-fg: oklch(1 0 0);

  --rk-amber: oklch(0.84 0.145 82);
  --rk-amber-high: oklch(0.87 0.145 82);
  --rk-amber-low: oklch(0.80 0.145 80);
  --rk-amber-fg: oklch(0.25 0.055 55);

  --rk-violet: oklch(0.49 0.21 290);
  --rk-violet-high: oklch(0.53 0.21 290);
  --rk-violet-low: oklch(0.45 0.20 290);
  --rk-violet-fg: oklch(1 0 0);

  --rk-danger: oklch(0.51 0.195 22);
  --rk-danger-high: oklch(0.55 0.195 22);
  --rk-danger-low: oklch(0.47 0.19 22);
  --rk-danger-fg: oklch(1 0 0);

  /* Semantic soft surfaces (for Alerts, Badges, Phase markers) */
  --rk-info-surface: oklch(0.958 0.025 242);
  --rk-info-text: oklch(0.42 0.12 242);
  --rk-info-line: oklch(0.55 0.13 242 / 0.34);

  --rk-success-surface: oklch(0.958 0.028 158);
  --rk-success-text: oklch(0.40 0.115 158);
  --rk-success-line: oklch(0.52 0.125 158 / 0.34);

  --rk-warning-surface: oklch(0.962 0.042 84);
  --rk-warning-text: oklch(0.40 0.105 62);
  --rk-warning-line: oklch(0.62 0.13 76 / 0.38);

  --rk-violet-surface: oklch(0.956 0.026 290);
  --rk-violet-text: oklch(0.42 0.16 290);
  --rk-violet-line: oklch(0.55 0.16 290 / 0.34);

  --rk-danger-surface: oklch(0.962 0.024 22);
  --rk-danger-text: oklch(0.43 0.165 22);
  --rk-danger-line: oklch(0.55 0.175 22 / 0.34);
}

/* Theme 2: Cosmic Night (Preserved Galaxy Indigo, Violet & Starlight Sky) */
[data-theme="cosmic-night"] {
  color-scheme: dark;
  --rk-surface-base: oklch(0.174 0.023 284);
  --rk-surface-tray: oklch(0.145 0.021 284);
  --rk-surface-raised: oklch(0.228 0.036 283);
  --rk-surface-raised-low: oklch(0.210 0.032 283);
  --rk-surface-inset: oklch(0.158 0.022 284);
  --rk-surface-inset-hover: oklch(0.142 0.020 284);
  --rk-surface-floating: oklch(0.258 0.040 283);
  --rk-surface-chip: oklch(1 0 0 / 0.075);
  --rk-surface-scrim: oklch(0 0 0 / 0.62);

  --rk-control-high: oklch(1 0 0 / 0.085);
  --rk-control-low: oklch(1 0 0 / 0.045);

  --rk-text-strong: oklch(0.935 0.020 286);
  --rk-text-body: oklch(0.835 0.028 285);
  --rk-text-muted: oklch(0.735 0.038 285);
  --rk-text-disabled: oklch(0.54 0.032 285);

  --rk-line-hair: oklch(1 0 0 / 0.08);
  --rk-line-contour: oklch(1 0 0 / 0.14);
  --rk-line-divider: oklch(1 0 0 / 0.13);
  --rk-line-strong: oklch(1 0 0 / 0.24);
  --rk-line-mark: oklch(1 0 0 / 0.38);
  --rk-line-raised: oklch(1 0 0 / 0.10);
  --rk-line-raised-hover: oklch(1 0 0 / 0.18);
  --rk-line-well: oklch(1 0 0 / 0.08);

  --rk-highlight: oklch(1 0 0 / 0.10);
  --rk-lip: oklch(1 0 0 / 0.05);
  --rk-focus: oklch(0.76 0.14 290);
  --rk-focus-halo: oklch(0.76 0.14 290 / 0.22);

  --rk-primary: oklch(0.74 0.155 290);
  --rk-primary-high: oklch(0.78 0.155 290);
  --rk-primary-low: oklch(0.70 0.15 290);
  --rk-primary-fg: oklch(0.17 0.024 284);

  --rk-sky: oklch(0.76 0.125 232);
  --rk-sky-high: oklch(0.80 0.125 232);
  --rk-sky-low: oklch(0.72 0.12 232);
  --rk-sky-fg: oklch(0.16 0.024 260);

  --rk-amber: oklch(0.82 0.14 84);
  --rk-amber-high: oklch(0.86 0.14 84);
  --rk-amber-low: oklch(0.78 0.14 82);
  --rk-amber-fg: oklch(0.18 0.03 60);

  --rk-violet: oklch(0.74 0.155 290);
  --rk-violet-high: oklch(0.78 0.155 290);
  --rk-violet-low: oklch(0.70 0.15 290);
  --rk-violet-fg: oklch(0.17 0.024 284);

  --rk-danger: oklch(0.72 0.175 16);
  --rk-danger-high: oklch(0.76 0.175 16);
  --rk-danger-low: oklch(0.68 0.17 16);
  --rk-danger-fg: oklch(0.16 0.024 284);

  --rk-info-surface: oklch(0.265 0.048 242);
  --rk-info-text: oklch(0.84 0.09 232);
  --rk-info-line: oklch(0.76 0.12 232 / 0.34);

  --rk-success-surface: oklch(0.265 0.045 158);
  --rk-success-text: oklch(0.84 0.10 158);
  --rk-success-line: oklch(0.76 0.12 158 / 0.34);

  --rk-warning-surface: oklch(0.27 0.044 82);
  --rk-warning-text: oklch(0.86 0.11 84);
  --rk-warning-line: oklch(0.80 0.13 84 / 0.36);

  --rk-violet-surface: oklch(0.275 0.055 290);
  --rk-violet-text: oklch(0.86 0.095 290);
  --rk-violet-line: oklch(0.76 0.14 290 / 0.36);

  --rk-danger-surface: oklch(0.27 0.052 18);
  --rk-danger-text: oklch(0.85 0.11 18);
  --rk-danger-line: oklch(0.74 0.15 18 / 0.36);
}
```

### 3.2 Verified WCAG AA Contrast Matrix (`contrast-check.py`, 18/18 PASS)

| Pairing | Ocean Breeze | Cosmic Night | Target |
|---|---|---|---|
| `text-strong` on `surface-base` | **15.10:1** PASS | **15.69:1** PASS | >= 4.5:1 |
| `text-body` on `surface-raised` | **10.45:1** PASS | **10.24:1** PASS | >= 4.5:1 |
| `text-muted` on `surface-raised` | **6.25:1** PASS | **7.19:1** PASS | >= 4.5:1 |
| `text-muted` on `surface-tray` | **5.37:1** PASS | **8.34:1** PASS | >= 4.5:1 |
| `primary-fg` on `primary` | **5.50:1** PASS | **7.88:1** PASS | >= 4.5:1 |
| `sky-fg` on `sky` | **5.86:1** PASS | **9.25:1** PASS | >= 4.5:1 |
| `amber-fg` on `amber` | **9.81:1** PASS | **10.77:1** PASS | >= 4.5:1 |
| `danger-fg` on `danger` | **6.38:1** PASS | **7.21:1** PASS | >= 4.5:1 |
| `violet-fg` on `violet` | **6.93:1** PASS | **7.88:1** PASS | >= 4.5:1 |

**QRIS Frame Invariant:** `[data-qris-frame="true"]` and `img[alt*="QRIS"]` always retain `#ffffff` solid backing across both Light and Dark themes so mobile banking scanners decode reliably.

---

## 4. Typography System

| Role | Font Family | Size Scale | Weight | Tracking & Numerals |
|---|---|---|---|---|
| **Page H1 (Display)** | `Fredoka`, `Nunito`, sans-serif | `clamp(1.75rem, 2.8vw + 1rem, 2.75rem)` | `700` | `-0.025em`, `line-height: 1.15` |
| **Section H2** | `Fredoka`, `Nunito`, sans-serif | `clamp(1.25rem, 1.4vw + 0.85rem, 1.75rem)` | `700` | `-0.02em`, `line-height: 1.25` |
| **Card / Dialog Title (H3)** | `Fredoka`, `Nunito`, sans-serif | `1rem` - `1.125rem` | `600`-`700` | `-0.015em` |
| **Body Copy** | `Nunito`, sans-serif | `0.875rem` (workspace) / `1rem` (student play) | `500`-`600` | `line-height: 1.55` |
| **Controls & Buttons** | `Nunito`, sans-serif | `0.84375rem` (`--font-size-control`) / `0.9375rem` (play) | `600`-`700` | `0px` (never screaming `font-black`) |
| **Captions & Table Headers** | `Nunito`, sans-serif | `0.75rem` (`--font-size-caption`) | `600` | Sentence case or gentle `0.04em` on section markers |
| **Figures, Codes, Timers, Invoices** | `ui-monospace`, `SFMono-Regular`, monospace | `0.75rem` - `1.75rem` | `600`-`700` | `font-variant-numeric: tabular-nums` |

---

## 5. Core UI Primitives Blueprint (`src/components/ui/`)

All raw `rounded-3xl border-2 border-sky-200 bg-white` and `.btn-3d` ad-hoc styling across the repository will be replaced by a cohesive set of Master UI-crafted primitives in `src/components/ui/`:

| Primitive | File | Master UI Craft Spec |
|---|---|---|
| **Surface** | `src/components/ui/surface.tsx` | `Tray`, `Sheet` (`flat` / `raised` / `lifted` / `floating`), and `Well` (`inset`) components implementing the 6-level material ladder |
| **Button** | `src/components/ui/button.tsx` | Raised neutral default (`linear-gradient(180deg, control-high, control-low)` + `--shadow-raised`), `primary` ink, `sky`, `amber`, `violet`, `destructive`, `quiet`, `outline`. Sizes: `xs` / `sm` / `default` / `lg` / `play` (`48px` for kid puzzle blocks) / `icon`. Hover lift `-0.5px`, active press sink `+0.5px` into inset well, native `:focus-visible`, coarse-pointer 44px hit-box |
| **Card** | `src/components/ui/card.tsx` | Raised sheet (`--radius-surface: 1rem`, `--shadow-raised`, specular top highlight, `0.5px` contour), `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`. Interactive cards lift to `--shadow-raised-hover`. Strictly 1 surface layer per group (eliminating nested bordered boxes) |
| **Input / Select / Textarea** | `src/components/ui/input.tsx`, `src/components/ui/password-input.tsx` | Cut-in inset well (`--rk-surface-inset` + `--shadow-well`) transitioning smoothly to `--rk-surface-raised` with sharp `0.5px` contour + `3.5px` `--rk-focus-halo` on focus, `danger-surface` wash on `aria-invalid="true"`. Paired with `<Field>` label/hint/error wrapper so every input has a real `<label htmlFor>` |
| **Badge / Chip** | `src/components/ui/badge.tsx` | Crisp `6px` (`--radius-chip`) inline label with `0.5px` inset contour, `tabular-nums`, variants: `default`, `raised`, `ink`, `outline`, `info`, `success`, `warning`, `danger`, `violet`, `phaseA`/`B`/`C`. Real status dot only when state is genuinely live/active |
| **SegmentedControl & Tabs** | `src/components/ui/segmented.tsx` | `SegmentedControl`: inset well track (`--shadow-well`, 4px inset padding) with raised active thumb sheet (`--shadow-raised`). `Tabs`: clean bottom hairline with crisp ink active underline |
| **Switch** | `src/components/ui/switch.tsx` | Recessed track with pearl-sheen raised thumb sliding onto calibrated `--rk-primary` ink fill, 44px touch target |
| **Dialog / Modal** | `src/components/ui/dialog.tsx` | Unified portal modal (`createPortal` to `document.body`), `--rk-surface-floating` + `--shadow-overlay`, dark translucent scrim (`--rk-surface-scrim`, zero stacked blur), `Escape` close, focus restoration, accessible `aria-labelledby`, `X` close button with `aria-label`, `max-h-[90dvh]` |
| **Alert / Callout** | `src/components/ui/alert.tsx` | Master UI tonal alert (`info` / `success` / `warning` / `danger` / `neutral`) using `--rk-*-surface` + `0.5px` tinted contour, semantic icon + title + body (replacing emoji banners) |
| **Table** | `src/components/ui/table.tsx` | Framed inside a single `Sheet`, hairline row dividers (`--rk-line-divider`), `12px` sentence-case sortable headings with crisp sort direction icon, `tabular-nums` on numbers, horizontal scroll wrapper |
| **Progress** | `src/components/ui/progress.tsx` | Recessed inset well track (`--shadow-well`) with smooth single-tone calibrated primary fill (replacing rainbow multi-color gradients) |
| **DropdownMenu** | `src/components/ui/dropdown-menu.tsx` | Floating sheet (`--rk-surface-floating` + `--shadow-floating`), refined `8px` item radius, keyboard accessible |

---

## 6. Component & Route Transformation Matrix

Every component and route in `src/` will adopt the Master UI primitives above:

1. **Foundation & Shell (`src/styles.css`, `src/routes/__root.tsx`, `src/components/AppHeader.tsx`, `src/components/AppShell.tsx`)**
   - Rewrite `src/styles.css` with the Master UI token ladder, contour/shadow definitions, base-layer `cursor: pointer`/`not-allowed`, `:focus-visible`, `@media (prefers-reduced-motion: reduce)`, `@media (prefers-contrast: more)`, and remove all ~180 lines of brittle `[data-theme="cosmic-night"] .bg-white` hacks.
   - `AppHeader`: Master UI translucent top bar (single `backdrop-filter` element on guest layout per R-10), `inset 0 -1px 0 var(--rk-line-hair)`, clean wordmark (`Robo` + calibrated `Koding` ink), 44px mobile controls, labeled mobile menu drawer.
   - `AppShell`: Solid `surface-tray` / `surface-raised` left rail (no unnecessary blur on desktop sidebar), clear grouped nav labels, active indicator using raised surface + ink weight + left mark, accessible portal mobile drawer, clean footer without emoji or em dash.
2. **Modals & Overlays (`SettingsModal`, `ParentalGateModal`, `TanyaBiboModal`, `PdfLayoutSettingsModal`, `ModuleCurriculumStudioModal`, `StudentProgressTable` delete confirm, `CurriculumManager` modals, `main.$levelId` celebration)**
   - Migrate every single modal to the unified `Dialog` primitive (`createPortal`, `Escape`, focus-visible, `aria-label` on close button, solid Master UI floating sheet without rainbow gradient headers).
   - Replace all 5 `window.confirm()` / `window.prompt()` calls with accessible in-app `Dialog` confirmation/input modals.
3. **Shared Components (`BiboMascot`, `BiboCoachPanel`, `SpeakButton`, `ThemeGallery`, `DiagnosticBanner`, `TeacherLoginGate`)**
   - `BiboDialogue`: calm `Sheet` with tinted subtle status surface instead of `border-2 rounded-3xl`.
   - `BiboCoachPanel`: raised `Card` with recessed inset reply well, clean icon + label (no `Sparkles` + emoji soup).
   - `ThemeSwitch` & `FloatingSoundToggle`: inline Light/Dark sliding toggle switch (`Ocean Breeze` <-> `Cosmic Night`) in header/sidebar/settings + unobtrusive bottom-left `44px` floating sound mute button (`z-30`, auto-offset past the `256px` sidebar on desktop).
   - `SpeakButton`: Master UI raised/ink button with clear playing indicator.
4. **Interactive Student Players (`GridPuzzlePlayer`, `LessonPlayer`, `QuizPlayer`)**
   - `GridPuzzlePlayer`: `Tray` board housing crisp `inset` grid tiles, `48px` Master UI tactile `play` command buttons (retaining distinct hue accents for Arrows / Turns / Loops / Conditionals while passing WCAG AA >= 5.5:1), recessed program tray well with 44px reorder/delete targets.
   - `LessonPlayer` & `QuizPlayer`: calm raised story/question `Card`, recessed progress dots/bars, `48px` tactile answer options (`Choice` cards) with icon + text feedback (never color-only).
5. **Teacher, Parent, Subscription & Admin Routes (`index.tsx`, `petualangan.tsx`, `main.$levelId.tsx`, `ujian.tsx`, `murid.tsx`, `kurikulum.tsx`, `akun.tsx`, `berlangganan.tsx`, `admin.tsx`, `StudentProgressTable`, `ExamResultsTable`, `CurriculumManager`)**
   - `index.tsx`: remove eyebrow pill duplicating H1, replace 3-tab boxes with Master UI `SegmentedControl` / `Choice` cards, clean single-surface form with proper `<label htmlFor>` and inset inputs.
   - `petualangan.tsx`: crisp student hero `Card`, Master UI `SegmentedControl` / `Choice` phase switcher, clean module `Tray` containing lifted level `Card`s without nested triple borders.
   - `ujian.tsx`: crisp sticky countdown HUD (`top-0` on logged-in desktop / `top-14` on mobile), tabular clock display, calm urgent state without frantic `animate-pulse`.
   - `murid.tsx`, `kurikulum.tsx`, `StudentProgressTable`, `ExamResultsTable`, `CurriculumManager`: unified Master UI `Table`, `Input`, `Select`, `Badge`, `SegmentedControl`, and KPI `Card`s with `tabular-nums`, removing infrastructure jargon (`Neon PostgreSQL`, `TEACHER_PASSCODE`, `tweakcn`).
   - `berlangganan.tsx` & `akun.tsx` & `admin.tsx`: unified Master UI billing cards, QRIS white-frame card, invoice table, and settings sections.

---

## 7. Written Reasons (R-31) & Trade-Offs Requiring Confirmation (R-37)

### R-31 Decision Ledger
- **Why Master UI material ladder?** Half-pixel contours, top specular highlights, and inset wells create unmistakable physical tactility and hierarchy without heavy `border-2`/`border-4` visual clutter.
- **Why keep RoboKoding's Light & Dark OKLCH palettes with calibrated ink lightness?** Trimming to 2 modes (`Ocean Breeze` Light + `Cosmic Night` Dark) reduces maintenance overhead by a third while keeping comfortable night-time study mode and 100% WCAG AA (>= 5.37:1).
- **Why `Fredoka` + `Nunito` + `tabular-nums` monospace?** Elementary students (ages 6-12) need open, rounded letterforms for easy reading (`Fredoka`/`Nunito`), while admin scoreboards, timers, codes, and invoices require aligned tabular numerals.
- **Why replace `.btn-3d` chunky borders with Master UI lift-and-sink buttons?** Master UI's `-0.5px` hover lift + inset pressed sink achieves tactile button physics cleanly across both Light and Dark modes without failing contrast or clashing with modern admin workspaces.
- **Why strip decorative emojis & `Sparkles` icons from UI chrome?** Removing decorative chrome emojis and generic AI sparkles eliminates AI-slop signals while letting Bibo's custom SVG mascot and purposeful pedagogical visuals stand out.
- **Why cap `backdrop-blur` to 1 overlay element?** Keeps visual hierarchy crisp, respects R-10 dose cap, and improves low-end school laptop/tablet rendering performance.

### R-37 Confirmations Before Implementation
1. **Control height vs. child ergonomics:** Master UI uses `38px` (`2.375rem`) for standard desktop buttons, whereas RoboKoding serves SD Kelas 1-6 students on tablets/phones and `antislop` R-03 requires `>= 44px` touch targets. **Proposal:** Keep `38px` on desktop Teacher/Admin toolbars (with `44px` coarse-pointer touch hit-boxes) and use `44px-48px` (`lg`/`play`) on all student interactive buttons and mobile controls.
2. **Educational emojis inside quiz/lesson data payloads:** UI chrome emojis (headers, buttons, footers, error banners, badges) will be replaced with crisp semantic icons or plain text. Pedagogical illustrations inside seed/quiz content (e.g. bread/jam steps or student badge icons stored in DB/seed data) can either be kept as playful lesson content or migrated to clean inline SVG tokens. **Proposal:** Strip all UI chrome emojis immediately; keep DB-stored quiz option payloads intact so production student data (`RAISNU01`/`RAISNU02`) remains 100% untouched.
