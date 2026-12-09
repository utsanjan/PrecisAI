export const STYLES = [
  { id: "tldr", label: "TL;DR" },
  { id: "bullets", label: "Bullet points" },
  { id: "takeaways", label: "Key takeaways" },
  { id: "detailed", label: "Detailed" },
];

export const LENGTHS = [
  { id: "short", label: "Short" },
  { id: "medium", label: "Medium" },
  { id: "long", label: "Long" },
];

// name must match api/_prompts.js; speech = BCP-47 code for text-to-speech.
export const LANGUAGES = [
  { name: "English", speech: "en-US" },
  { name: "Hindi", speech: "hi-IN" },
  { name: "Bengali", speech: "bn-IN" },
  { name: "Spanish", speech: "es-ES" },
  { name: "French", speech: "fr-FR" },
  { name: "German", speech: "de-DE" },
  { name: "Portuguese", speech: "pt-BR" },
  { name: "Italian", speech: "it-IT" },
  { name: "Chinese (Simplified)", speech: "zh-CN" },
  { name: "Japanese", speech: "ja-JP" },
  { name: "Korean", speech: "ko-KR" },
  { name: "Arabic", speech: "ar-SA" },
  { name: "Russian", speech: "ru-RU" },
  { name: "Indonesian", speech: "id-ID" },
  { name: "Turkish", speech: "tr-TR" },
];

export const styleLabel = (id) => STYLES.find((s) => s.id === id)?.label || id;
export const speechLang = (name) => LANGUAGES.find((l) => l.name === name)?.speech || "en-US";

const WPM = 230;
export const countWords = (text = "") => (text.trim() ? text.trim().split(/\s+/).length : 0);
export const readMinutes = (words) => Math.max(1, Math.round(words / WPM));

const DEFAULTS = { style: "bullets", length: "medium", language: "English" };
const KEY = "precisai.options";

export function loadOptions() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || "{}") };
  } catch {
    return DEFAULTS;
  }
}
export const saveOptions = (o) => localStorage.setItem(KEY, JSON.stringify(o));
