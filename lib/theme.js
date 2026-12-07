import { hexColor, safeHttpUrl } from "@/lib/text";

export const PRESETS = {
  jasny: {
    label: "Jasny",
    primary: "#0f766e",
    background: "#f4f7f8",
    text: "#14212b",
    card: "#ffffff",
  },
  ciemny: {
    label: "Ciemny",
    primary: "#2dd4bf",
    background: "#101418",
    text: "#e7eef2",
    card: "#1a2229",
  },
  marka: {
    label: "Marka",
    primary: "#1d4ed8",
    background: "#eef2ff",
    text: "#172033",
    card: "#ffffff",
  },
  miekki: {
    label: "Miękki",
    primary: "#be185d",
    background: "#fff1f2",
    text: "#3f1d2e",
    card: "#ffffff",
  },
};

export function defaultTheme(locale = "en") {
  const polish = locale === "pl";
  return {
    preset: "jasny",
    ...colorsFromPreset("jasny"),
    logoUrl: "",
    font: "sans",
    buttonText: polish ? "Dalej" : "Next",
    thankYouTitle: polish ? "Dziękujemy" : "Thank you",
    thankYouText: polish ? "Twoja odpowiedź została zapisana." : "Your response has been saved.",
    screenOutTitle: polish ? "To już wszystko" : "That's all",
    screenOutText: polish
      ? "Dziękujemy. Ta ankieta kończy się w tym miejscu."
      : "Thank you. This survey ends here.",
  };
}

export function buttonInk(hex) {
  const color = hexColor(hex, "#0f766e").slice(1);
  const red = parseInt(color.slice(0, 2), 16);
  const green = parseInt(color.slice(2, 4), 16);
  const blue = parseInt(color.slice(4, 6), 16);
  return (red * 299 + green * 587 + blue * 114) / 1000 > 160 ? "#14212b" : "#ffffff";
}

export function colorsFromPreset(preset) {
  const source = PRESETS[preset] || PRESETS.jasny;
  return {
    primary: source.primary,
    background: source.background,
    text: source.text,
    card: source.card,
  };
}

export function themePreset(preset) {
  return preset === "custom" || preset === "logo" || PRESETS[preset] ? preset : "jasny";
}

export function themeColors(theme, preset) {
  if (preset === "custom" || preset === "logo") {
    return {
      primary: theme?.primary,
      background: theme?.background,
      text: theme?.text,
      card: theme?.card,
    };
  }
  return colorsFromPreset(preset);
}

export function resolveTheme(theme) {
  const base = defaultTheme();
  const preset = themePreset(theme?.preset);
  const colors = themeColors(theme, preset);
  return {
    ...base,
    preset,
    primary: hexColor(colors.primary, base.primary),
    background: hexColor(colors.background, base.background),
    text: hexColor(colors.text, base.text),
    card: hexColor(colors.card, base.card),
    logoUrl: safeHttpUrl(theme?.logoUrl),
    font: theme?.font === "serif" ? "serif" : "sans",
    buttonText: String(theme?.buttonText || base.buttonText).slice(0, 40) || base.buttonText,
    thankYouTitle: String(theme?.thankYouTitle || base.thankYouTitle).slice(0, 120),
    thankYouText: String(theme?.thankYouText || base.thankYouText).slice(0, 500),
    screenOutTitle: String(theme?.screenOutTitle || base.screenOutTitle).slice(0, 120),
    screenOutText: String(theme?.screenOutText || base.screenOutText).slice(0, 500),
  };
}
