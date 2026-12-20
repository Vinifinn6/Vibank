export type CardPresetId =
  | "nubank"
  | "inter"
  | "itau"
  | "c6"
  | "santander"
  | "custom";

export type CardBrandId = "mastercard" | "visa" | "elo" | "amex";

export interface CardPreset {
  id: CardPresetId;
  label: string;
  subtitle: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor?: string;
  defaultBrand: CardBrandId;
  chipTone: "gold" | "silver";
}

export const CARD_PRESETS: CardPreset[] = [
  {
    id: "nubank",
    label: "Nubank",
    subtitle: "Roxo ameixa fosco",
    primaryColor: "#4A314D",
    secondaryColor: "#331F36",
    accentColor: "#6A4B6E",
    defaultBrand: "mastercard",
    chipTone: "gold",
  },
  {
    id: "inter",
    label: "Inter",
    subtitle: "Âmbar terracota fosco",
    primaryColor: "#AE532B",
    secondaryColor: "#7F381A",
    accentColor: "#C96E43",
    defaultBrand: "mastercard",
    chipTone: "silver",
  },
  {
    id: "itau",
    label: "Itaú",
    subtitle: "Azul-marinho com detalhe âmbar",
    primaryColor: "#1E2D45",
    secondaryColor: "#131D2E",
    accentColor: "#C96D34",
    defaultBrand: "visa",
    chipTone: "gold",
  },
  {
    id: "c6",
    label: "C6 Carbon",
    subtitle: "Carbono grafite fosco",
    primaryColor: "#22201E",
    secondaryColor: "#141311",
    accentColor: "#3A3632",
    defaultBrand: "mastercard",
    chipTone: "gold",
  },
  {
    id: "santander",
    label: "Santander",
    subtitle: "Bordô vinho fosco",
    primaryColor: "#6E262B",
    secondaryColor: "#4B171B",
    accentColor: "#8F3A40",
    defaultBrand: "visa",
    chipTone: "silver",
  },
  {
    id: "custom",
    label: "Personalizado",
    subtitle: "Sua cor ou gradiente suave",
    primaryColor: "#4E6E58",
    secondaryColor: "#344C3C",
    accentColor: "#6B8E76",
    defaultBrand: "mastercard",
    chipTone: "gold",
  },
];

export const CARD_BRANDS: { id: CardBrandId; label: string }[] = [
  { id: "mastercard", label: "Mastercard" },
  { id: "visa", label: "Visa" },
  { id: "elo", label: "Elo" },
  { id: "amex", label: "Amex" },
];

export const CARD_CUSTOM_SWATCHES: {
  name: string;
  primary: string;
  secondary: string;
}[] = [
  { name: "Sálvia Editorial", primary: "#4E6E58", secondary: "#334A3B" },
  { name: "Ameixa Fosca", primary: "#4A314D", secondary: "#311E34" },
  { name: "Terracota", primary: "#9E4F37", secondary: "#723624" },
  { name: "Azul Ardósia", primary: "#2E4057", secondary: "#1D2A3A" },
  { name: "Café Expresso", primary: "#3A2E28", secondary: "#221A16" },
  { name: "Oliva Seca", primary: "#5D6145", secondary: "#3E412D" },
  { name: "Areia Dourada", primary: "#B89065", secondary: "#8E6B46" },
  { name: "Grafite", primary: "#2A2A2D", secondary: "#18181A" },
  { name: "Linho Claro", primary: "#DFD7C8", secondary: "#C8BDA9" },
  { name: "Rosa Argila", primary: "#8F5A5B", secondary: "#693E3F" },
];

export function encodeBankStyle(presetId: CardPresetId, brandId: CardBrandId): string {
  return `${presetId}|${brandId}`;
}

export function parseBankStyle(bankStyle?: string | null): {
  presetId: CardPresetId;
  brandId: CardBrandId;
} {
  if (!bankStyle) {
    return { presetId: "nubank", brandId: "mastercard" };
  }

  const [rawPreset, rawBrand] = bankStyle.split("|");
  const normalizedPreset =
    rawPreset === "plum" ? "nubank" : rawPreset;

  const validPresets: CardPresetId[] = [
    "nubank",
    "inter",
    "itau",
    "c6",
    "santander",
    "custom",
  ];
  const presetId: CardPresetId = validPresets.includes(
    normalizedPreset as CardPresetId
  )
    ? (normalizedPreset as CardPresetId)
    : "custom";

  const preset = CARD_PRESETS.find((p) => p.id === presetId) ?? CARD_PRESETS[0];

  const validBrands: CardBrandId[] = ["mastercard", "visa", "elo", "amex"];
  const brandId: CardBrandId = validBrands.includes(rawBrand as CardBrandId)
    ? (rawBrand as CardBrandId)
    : preset.defaultBrand;

  return { presetId, brandId };
}

export function getPresetById(presetId: CardPresetId): CardPreset {
  return CARD_PRESETS.find((item) => item.id === presetId) ?? CARD_PRESETS[0];
}

/**
 * Avalia se uma cor hexadecimal e clara para ajustar contraste do texto no cartao fisico.
 */
export function isLightHexColor(hex?: string | null): boolean {
  if (!hex || !/^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(hex)) {
    return false;
  }

  const cleaned = hex.slice(1);
  const fullHex =
    cleaned.length === 3
      ? cleaned
          .split("")
          .map((c) => c + c)
          .join("")
      : cleaned;

  const r = parseInt(fullHex.slice(0, 2), 16);
  const g = parseInt(fullHex.slice(2, 4), 16);
  const b = parseInt(fullHex.slice(4, 6), 16);

  // Luminancia relativa perceptiva (YIQ)
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 165;
}

export function buildCardSurfaceStyle(params: {
  presetId: CardPresetId;
  customColor?: string | null;
  customGradient?: string | null;
}): {
  background: string;
  borderColor: string;
  isLight: boolean;
  accentDotColor?: string;
} {
  const preset = getPresetById(params.presetId);
  const primary = params.customColor || preset.primaryColor;
  const secondary = params.customGradient || preset.secondaryColor;
  const isLight = isLightHexColor(primary);

  const background =
    secondary && secondary !== primary
      ? `linear-gradient(135deg, ${primary} 0%, ${secondary} 100%)`
      : primary;

  return {
    background,
    borderColor: isLight
      ? "rgba(30, 28, 26, 0.14)"
      : "rgba(255, 255, 255, 0.14)",
    isLight,
    accentDotColor: params.presetId === "itau" ? "#D67B3E" : undefined,
  };
}
