import nextI18nextConfig from "../../next-i18next.config";

// Map legacy config values like zh-CN to the locale folders in public/locales
const LANGUAGE_ALIASES: Record<string, string> = {
    "zh-cn": "zh-Hans",
};

// The locale for settings.language, or the default locale when none is set. Safe to use in browser code.
export default function normalizeLanguage(language?: string | null) {
    if (!language) return nextI18nextConfig.i18n.defaultLocale;
    return LANGUAGE_ALIASES[language.toLowerCase()] || language;
}
