# UI theme options

Alternative color themes for Northstar CLM. Every option keeps the current layout, spacing,
type sizes and copy; only colors, corner radius and card shadows change.

All colors live in [`frontend/src/theme/tokens.css`](../frontend/src/theme/tokens.css):

- **Layer 1 (primitives)** is the raw palette (`--navy-*`, `--teal-*`, `--slate-*`).
- **Layer 2 (semantic)** maps those to names components use (`--bg`, `--surface`, `--accent`, ...),
  once for light (`:root, [data-theme='light']`) and once for dark (`[data-theme='dark']`).

Switching theme means replacing the Layer 2 values. The light/dark toggle keeps working because
both modes are defined in every option below.

## Options at a glance

| Theme | Sidebar | Accent | Feel | Watch out for |
|---|---|---|---|---|
| Current: navy & teal | Dark navy | Teal | Trustworthy, enterprise | — |
| Indigo | Light, with border | Indigo | Modern SaaS (Linear / Stripe style) | Biggest visual change |
| Forest | Deep green | Green | Calm, finance/legal | Accent is close to the `Active` pill green |
| Graphite & amber | Near-black | Orange-amber | Crisp, dense, great in dark mode | Accent is close to the `Pending` pill amber |
| Ocean | Deep blue | Sky blue | Corporate, banking | Accent is close to the `Procurement review` pill blue |
| Mono | Light, with border | Black / white | Minimal (Vercel style), lets status pills stand out | Links become black text, so they rely on hover underline |
| Glass | Frosted dark glass | Indigo | Glassy and modern: frosted cards over a soft color wash, outlined rounded pills | Also replaces light-mode status backgrounds; blur costs a little GPU on older laptops |

Status pill colors (`--status-*`) and danger colors (`--danger*`) are the same in every option, so
the meaning of each status stays familiar. Don't change those lines.

Recommendation for the demo: **Indigo** if you want it to look clearly refreshed, **Mono** if you
want the status pills to be the only color on screen, **Forest** if you want the smallest step
away from the current look.

## Theme hooks (already in place)

The sidebar brand, "N" logo square, sidebar hover, approvals badge and the glass effects all read
from tokens, so every theme below is a paste into `tokens.css` only. These hooks are defined in
both Layer 2 blocks, and their default values reproduce the current look:

| Token | Used by | Default |
|---|---|---|
| `--sidebar-hover-bg`, `--sidebar-hover-text` | Sidebar item hover | `rgb(255 255 255 / 0.06)`, `#ffffff` |
| `--sidebar-border` | Line between sidebar and page | `transparent` |
| `--brand-text` | "Northstar CLM" in the sidebar | `#ffffff` |
| `--brand-mark`, `--on-brand-mark` | "N" logo square and approvals count badge | `var(--teal-500)`, `#ffffff` |
| `--bg-image` | Color wash behind the page | `none` |
| `--glass-blur` | Blur behind cards, pills, top bar, sidebar, notifications popover | `none` |
| `--pill-border`, `--pill-shine` | Status pill outline and top highlight | `transparent`, `none` |

## How to apply a theme

1. Pick a theme below. In `tokens.css`, replace the matching lines in the **light** block with the
   theme's light values, and the matching lines in the **dark** block with its dark values. Leave
   the `--danger*` and `--status-*` lines alone (Glass is the one exception; see its section).
2. If the theme lists **Shape** values, update those in the first `:root` block (Layer 1).
3. Run the app and check `/theme` (the theme preview page) plus Dashboard, Contracts, a contract
   detail page, and Login, in both light and dark mode.
4. To go back, `git checkout frontend/src/theme/tokens.css`.

---

## Indigo

Light sidebar with a thin border, indigo accent, slightly rounder corners and soft shadows.

**Shape** (Layer 1):

```css
  --radius-sm: 8px;
  --radius-md: 12px;
```

**Light:**

```css
  --bg: #f8f9fc;
  --surface: #ffffff;
  --surface-sunken: #f1f3f8;
  --surface-hover: #f6f7fb;
  --border: #e4e7ef;
  --border-strong: #cfd4e0;

  --text: #141726;
  --text-muted: #5b6178;
  --text-subtle: #7a8099;

  --accent: #4f46e5;
  --accent-hover: #4338ca;
  --accent-soft: #eef0ff;
  --accent-text: #4338ca;
  --on-accent: #ffffff;

  --sidebar-bg: #ffffff;
  --sidebar-text: #5b6178;
  --sidebar-active-bg: #eef0ff;
  --sidebar-active-text: #3730a3;
  --sidebar-hover-bg: #f4f5fa;
  --sidebar-hover-text: #141726;
  --sidebar-border: #e4e7ef;
  --brand-text: #141726;
  --brand-mark: #4f46e5;
  --on-brand-mark: #ffffff;

  --focus-ring: 0 0 0 3px rgb(79 70 229 / 0.3);
  --shadow-card: 0 1px 3px rgb(20 23 38 / 0.06), 0 4px 12px rgb(20 23 38 / 0.04);
```

**Dark:**

```css
  --bg: #0d0f17;
  --surface: #151824;
  --surface-sunken: #10121b;
  --surface-hover: #1b1f2e;
  --border: #262a3a;
  --border-strong: #343a50;

  --text: #e8eaf3;
  --text-muted: #9aa0b8;
  --text-subtle: #7a8099;

  --accent: #818cf8;
  --accent-hover: #a5b4fc;
  --accent-soft: rgb(129 140 248 / 0.14);
  --accent-text: #a5b4fc;
  --on-accent: #12133a;

  --sidebar-bg: #11131d;
  --sidebar-text: #9aa0b8;
  --sidebar-active-bg: rgb(129 140 248 / 0.16);
  --sidebar-active-text: #ffffff;
  --sidebar-hover-bg: rgb(255 255 255 / 0.05);
  --sidebar-hover-text: #ffffff;
  --sidebar-border: #262a3a;
  --brand-text: #ffffff;
  --brand-mark: #6366f1;
  --on-brand-mark: #ffffff;

  --focus-ring: 0 0 0 3px rgb(129 140 248 / 0.4);
  --shadow-card: 0 1px 2px rgb(0 0 0 / 0.3);
```

---

## Forest

Deep green sidebar, warm off-white page, green accent. Closest in structure to the current theme.

**Light:**

```css
  --bg: #f6f5f0;
  --surface: #fffefb;
  --surface-sunken: #efede6;
  --surface-hover: #f8f7f2;
  --border: #e3e0d6;
  --border-strong: #cdc9bc;

  --text: #1b2420;
  --text-muted: #5c665f;
  --text-subtle: #7b847d;

  --accent: #15803d;
  --accent-hover: #166534;
  --accent-soft: #ecf7ef;
  --accent-text: #166534;
  --on-accent: #ffffff;

  --sidebar-bg: #14281e;
  --sidebar-text: #b9cbbf;
  --sidebar-active-bg: rgb(74 222 128 / 0.14);
  --sidebar-active-text: #ffffff;
  --sidebar-hover-bg: rgb(255 255 255 / 0.06);
  --sidebar-hover-text: #ffffff;
  --sidebar-border: transparent;
  --brand-text: #ffffff;
  --brand-mark: #16a34a;
  --on-brand-mark: #ffffff;

  --focus-ring: 0 0 0 3px rgb(21 128 61 / 0.35);
  --shadow-card: 0 1px 2px rgb(27 36 32 / 0.06), 0 1px 3px rgb(27 36 32 / 0.08);
```

**Dark:**

```css
  --bg: #0e1411;
  --surface: #151d19;
  --surface-sunken: #111814;
  --surface-hover: #1a2420;
  --border: #27322c;
  --border-strong: #34443b;

  --text: #e7ece8;
  --text-muted: #a2ada6;
  --text-subtle: #7f8b84;

  --accent: #4ade80;
  --accent-hover: #86efac;
  --accent-soft: rgb(74 222 128 / 0.14);
  --accent-text: #86efac;
  --on-accent: #052e16;

  --sidebar-bg: #0a120e;
  --sidebar-text: #a2ada6;
  --sidebar-active-bg: rgb(74 222 128 / 0.16);
  --sidebar-active-text: #ffffff;
  --sidebar-hover-bg: rgb(255 255 255 / 0.05);
  --sidebar-hover-text: #ffffff;
  --sidebar-border: transparent;
  --brand-text: #ffffff;
  --brand-mark: #16a34a;
  --on-brand-mark: #ffffff;

  --focus-ring: 0 0 0 3px rgb(74 222 128 / 0.4);
  --shadow-card: 0 1px 2px rgb(0 0 0 / 0.3);
```

---

## Graphite & amber

Near-black sidebar, neutral gray surfaces, orange-amber accent, tighter corners, flat cards.

**Shape** (Layer 1):

```css
  --radius-sm: 4px;
  --radius-md: 8px;
```

**Light:**

```css
  --bg: #f4f4f5;
  --surface: #ffffff;
  --surface-sunken: #ececee;
  --surface-hover: #f7f7f8;
  --border: #e4e4e7;
  --border-strong: #d4d4d8;

  --text: #18181b;
  --text-muted: #52525b;
  --text-subtle: #71717a;

  --accent: #c2410c;
  --accent-hover: #9a3412;
  --accent-soft: #fff4ed;
  --accent-text: #9a3412;
  --on-accent: #ffffff;

  --sidebar-bg: #18181b;
  --sidebar-text: #a1a1aa;
  --sidebar-active-bg: rgb(251 146 60 / 0.14);
  --sidebar-active-text: #ffffff;
  --sidebar-hover-bg: rgb(255 255 255 / 0.06);
  --sidebar-hover-text: #ffffff;
  --sidebar-border: transparent;
  --brand-text: #fafafa;
  --brand-mark: #ea580c;
  --on-brand-mark: #ffffff;

  --focus-ring: 0 0 0 3px rgb(194 65 12 / 0.3);
  --shadow-card: none;
```

**Dark:**

```css
  --bg: #0c0c0e;
  --surface: #17171a;
  --surface-sunken: #111113;
  --surface-hover: #1e1e22;
  --border: #2a2a2f;
  --border-strong: #3a3a40;

  --text: #ececef;
  --text-muted: #a1a1aa;
  --text-subtle: #7c7c85;

  --accent: #fb923c;
  --accent-hover: #fdba74;
  --accent-soft: rgb(251 146 60 / 0.14);
  --accent-text: #fdba74;
  --on-accent: #2a1003;

  --sidebar-bg: #09090b;
  --sidebar-text: #a1a1aa;
  --sidebar-active-bg: rgb(251 146 60 / 0.16);
  --sidebar-active-text: #ffffff;
  --sidebar-hover-bg: rgb(255 255 255 / 0.05);
  --sidebar-hover-text: #ffffff;
  --sidebar-border: transparent;
  --brand-text: #fafafa;
  --brand-mark: #ea580c;
  --on-brand-mark: #ffffff;

  --focus-ring: 0 0 0 3px rgb(251 146 60 / 0.4);
  --shadow-card: none;
```

---

## Ocean

Deep blue sidebar, cool blue-gray page, sky-blue accent. Reads as classic corporate.

**Light:**

```css
  --bg: #f4f7fb;
  --surface: #ffffff;
  --surface-sunken: #eaf0f7;
  --surface-hover: #f6f9fc;
  --border: #d9e2ec;
  --border-strong: #c0cddb;

  --text: #0c2340;
  --text-muted: #48596e;
  --text-subtle: #66788d;

  --accent: #0369a1;
  --accent-hover: #075985;
  --accent-soft: #e0f2fe;
  --accent-text: #075985;
  --on-accent: #ffffff;

  --sidebar-bg: #0c2340;
  --sidebar-text: #c3d1e3;
  --sidebar-active-bg: rgb(56 189 248 / 0.16);
  --sidebar-active-text: #ffffff;
  --sidebar-hover-bg: rgb(255 255 255 / 0.06);
  --sidebar-hover-text: #ffffff;
  --sidebar-border: transparent;
  --brand-text: #ffffff;
  --brand-mark: #0284c7;
  --on-brand-mark: #ffffff;

  --focus-ring: 0 0 0 3px rgb(3 105 161 / 0.35);
  --shadow-card: 0 1px 2px rgb(12 35 64 / 0.05), 0 1px 3px rgb(12 35 64 / 0.08);
```

**Dark:**

```css
  --bg: #08162a;
  --surface: #0f2038;
  --surface-sunken: #0b1a2f;
  --surface-hover: #142843;
  --border: #1f3552;
  --border-strong: #2b4669;

  --text: #e5eef8;
  --text-muted: #a0b2c7;
  --text-subtle: #7a8ea6;

  --accent: #38bdf8;
  --accent-hover: #7dd3fc;
  --accent-soft: rgb(56 189 248 / 0.14);
  --accent-text: #7dd3fc;
  --on-accent: #04263a;

  --sidebar-bg: #061120;
  --sidebar-text: #a0b2c7;
  --sidebar-active-bg: rgb(56 189 248 / 0.16);
  --sidebar-active-text: #ffffff;
  --sidebar-hover-bg: rgb(255 255 255 / 0.05);
  --sidebar-hover-text: #ffffff;
  --sidebar-border: transparent;
  --brand-text: #ffffff;
  --brand-mark: #0284c7;
  --on-brand-mark: #ffffff;

  --focus-ring: 0 0 0 3px rgb(56 189 248 / 0.4);
  --shadow-card: 0 1px 2px rgb(0 0 0 / 0.3);
```

---

## Mono

Black-and-white UI with a light bordered sidebar and flat cards. The only color on screen comes
from the status pills, so contract state is what the eye lands on.

**Shape** (Layer 1):

```css
  --radius-sm: 6px;
  --radius-md: 8px;
```

**Light:**

```css
  --bg: #fafafa;
  --surface: #ffffff;
  --surface-sunken: #f2f2f2;
  --surface-hover: #f7f7f7;
  --border: #e5e5e5;
  --border-strong: #d4d4d4;

  --text: #0a0a0a;
  --text-muted: #525252;
  --text-subtle: #737373;

  --accent: #0a0a0a;
  --accent-hover: #262626;
  --accent-soft: #f2f2f2;
  --accent-text: #0a0a0a;
  --on-accent: #ffffff;

  --sidebar-bg: #ffffff;
  --sidebar-text: #525252;
  --sidebar-active-bg: #f2f2f2;
  --sidebar-active-text: #0a0a0a;
  --sidebar-hover-bg: #f7f7f7;
  --sidebar-hover-text: #0a0a0a;
  --sidebar-border: #e5e5e5;
  --brand-text: #0a0a0a;
  --brand-mark: #0a0a0a;
  --on-brand-mark: #ffffff;

  --focus-ring: 0 0 0 3px rgb(10 10 10 / 0.25);
  --shadow-card: none;
```

**Dark:**

```css
  --bg: #0a0a0a;
  --surface: #141414;
  --surface-sunken: #0f0f0f;
  --surface-hover: #1a1a1a;
  --border: #262626;
  --border-strong: #363636;

  --text: #f5f5f5;
  --text-muted: #a3a3a3;
  --text-subtle: #7a7a7a;

  --accent: #f5f5f5;
  --accent-hover: #d4d4d4;
  --accent-soft: rgb(255 255 255 / 0.08);
  --accent-text: #f5f5f5;
  --on-accent: #0a0a0a;

  --sidebar-bg: #0a0a0a;
  --sidebar-text: #a3a3a3;
  --sidebar-active-bg: rgb(255 255 255 / 0.08);
  --sidebar-active-text: #ffffff;
  --sidebar-hover-bg: rgb(255 255 255 / 0.05);
  --sidebar-hover-text: #ffffff;
  --sidebar-border: #262626;
  --brand-text: #ffffff;
  --brand-mark: #f5f5f5;
  --on-brand-mark: #0a0a0a;

  --focus-ring: 0 0 0 3px rgb(255 255 255 / 0.3);
  --shadow-card: none;
```

---

## Glass

Frosted, see-through cards, top bar and sidebar floating over a soft indigo, teal and pink color
wash. Corners are rounder, and status pills become fully rounded glass chips with a thin border
in their own status color and a light top highlight.

Glass uses the `--bg-image`, `--glass-blur`, `--pill-border` and `--pill-shine` hooks above, so
like the other themes it is a paste into `tokens.css` only. Pills already use `--radius-full`
(fully rounded); the outline and highlight are what make them read as rounded glass chips.

### Glass tokens

**Shape** (Layer 1):

```css
  --radius-sm: 10px;
  --radius-md: 16px;
```

**Light:**

```css
  --bg: #eef1f8;
  --bg-image:
    radial-gradient(at 0% 0%, rgb(99 102 241 / 0.22), transparent 50%),
    radial-gradient(at 100% 10%, rgb(20 184 166 / 0.20), transparent 45%),
    radial-gradient(at 60% 100%, rgb(236 72 153 / 0.14), transparent 50%);
  --surface: rgb(255 255 255 / 0.58);
  --surface-sunken: rgb(255 255 255 / 0.38);
  --surface-hover: rgb(255 255 255 / 0.78);
  --border: rgb(255 255 255 / 0.75);
  --border-strong: rgb(17 24 39 / 0.14);

  --text: #111827;
  --text-muted: #4b5468;
  --text-subtle: #6b7287;

  --accent: #4f46e5;
  --accent-hover: #4338ca;
  --accent-soft: rgb(79 70 229 / 0.10);
  --accent-text: #4338ca;
  --on-accent: #ffffff;

  --sidebar-bg: rgb(17 24 39 / 0.78);
  --sidebar-text: #cbd2e1;
  --sidebar-active-bg: rgb(255 255 255 / 0.12);
  --sidebar-active-text: #ffffff;
  --sidebar-hover-bg: rgb(255 255 255 / 0.07);
  --sidebar-hover-text: #ffffff;
  --sidebar-border: transparent;
  --brand-text: #ffffff;
  --brand-mark: linear-gradient(135deg, #6366f1, #14b8a6);
  --on-brand-mark: #ffffff;

  --glass-blur: blur(18px) saturate(160%);
  --pill-border: color-mix(in srgb, currentColor 28%, transparent);
  --pill-shine: inset 0 1px 0 rgb(255 255 255 / 0.65);

  --focus-ring: 0 0 0 3px rgb(79 70 229 / 0.3);
  --shadow-card: 0 8px 28px rgb(31 41 85 / 0.10), inset 0 1px 0 rgb(255 255 255 / 0.7);

  --status-draft-bg: rgb(100 116 139 / 0.12);
  --status-procurement-bg: rgb(59 130 246 / 0.12);
  --status-legalfin-bg: rgb(139 92 246 / 0.12);
  --status-approved-bg: rgb(20 160 143 / 0.12);
  --status-active-bg: rgb(34 197 94 / 0.12);
  --status-rejected-bg: rgb(239 68 68 / 0.10);
  --status-pending-bg: rgb(245 158 11 / 0.14);
```

Glass is the one theme that changes the light-mode status **backgrounds**: they become
see-through tints of the same hue, so the glass shows through the pill. Keep every
`--status-*-fg` line as it is.

**Dark:**

```css
  --bg: #070b16;
  --bg-image:
    radial-gradient(at 0% 0%, rgb(99 102 241 / 0.30), transparent 50%),
    radial-gradient(at 100% 10%, rgb(20 184 166 / 0.22), transparent 45%),
    radial-gradient(at 60% 100%, rgb(236 72 153 / 0.16), transparent 50%);
  --surface: rgb(255 255 255 / 0.06);
  --surface-sunken: rgb(255 255 255 / 0.03);
  --surface-hover: rgb(255 255 255 / 0.10);
  --border: rgb(255 255 255 / 0.10);
  --border-strong: rgb(255 255 255 / 0.18);

  --text: #eef0f7;
  --text-muted: #a8afc4;
  --text-subtle: #858da5;

  --accent: #a5b4fc;
  --accent-hover: #c7d2fe;
  --accent-soft: rgb(165 180 252 / 0.14);
  --accent-text: #c7d2fe;
  --on-accent: #14153d;

  --sidebar-bg: rgb(255 255 255 / 0.04);
  --sidebar-text: #a8afc4;
  --sidebar-active-bg: rgb(255 255 255 / 0.10);
  --sidebar-active-text: #ffffff;
  --sidebar-hover-bg: rgb(255 255 255 / 0.06);
  --sidebar-hover-text: #ffffff;
  --sidebar-border: rgb(255 255 255 / 0.08);
  --brand-text: #ffffff;
  --brand-mark: linear-gradient(135deg, #6366f1, #14b8a6);
  --on-brand-mark: #ffffff;

  --glass-blur: blur(18px) saturate(160%);
  --pill-border: color-mix(in srgb, currentColor 28%, transparent);
  --pill-shine: inset 0 1px 0 rgb(255 255 255 / 0.10);

  --focus-ring: 0 0 0 3px rgb(165 180 252 / 0.4);
  --shadow-card: 0 8px 28px rgb(0 0 0 / 0.35), inset 0 1px 0 rgb(255 255 255 / 0.06);
```

The existing dark status backgrounds are already see-through, so leave them as they are.

**Optional:** for fully rounded buttons to match the pills, set `border-radius: var(--radius-full)`
on `.btn` in `index.css`.

**Check before the demo:** text on see-through surfaces depends on what's behind it. Look at muted
text in table headers and action bars, and at the login card, in both modes. If anything feels
faint, raise `--surface` opacity (for example `0.58` to `0.70` in light mode).

---

## Other low-effort polish (any theme)

These are still look-and-feel only, with no layout or copy changes:

- **Load the Inter font.** `--font-sans` lists Inter first, but nothing loads it, so most machines
  fall back to the system font. Self-host it (for example `npm i @fontsource-variable/inter` and
  `import '@fontsource-variable/inter'` in `main.tsx`) and update `--font-sans` to
  `'Inter Variable', 'Inter', system-ui, ...`. Self-hosting avoids depending on a CDN during the demo.
- **Softer cards.** Any theme can borrow Indigo's two-layer `--shadow-card` and `--radius-md: 12px`
  for a lighter, more modern feel.
- **Pick one mode for the demo.** Decide on light or dark before the demo and check every page in
  it. The toggle remembers the last choice per browser.
- **Contrast check.** After pasting a theme, look at muted text on sunken surfaces (action bars,
  table headers) and at pills in dark mode; those are the first places contrast drops.
