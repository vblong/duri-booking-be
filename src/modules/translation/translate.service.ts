import fs from "node:fs";

export function initTranslation() {
    loadTranslation("en");
    loadTranslation("de");
    loadTranslation("vi");
}
export function loadTranslation(lang: string) {
    return JSON.parse(
        fs.readFileSync(`./src/resources/translations/${lang}.json`, "utf8")
    );
}

const translations: { [key: string]: any } = {
    en: loadTranslation("en"),
    de: loadTranslation("de"),
    vi: loadTranslation("vi")
};

export async function t(lang: string, key: string, vars: { [key: string]: any } = {}) {
    try {
        let text = key.split(".").reduce((o, i) => o[i], translations[lang]);
        Object.keys(vars).forEach(v => {
            text = text.replace(`{{${v}}}`, vars[v]);
        });
        return text;
    } catch (err: any) {
        console.error(err);
        console.error(`Missing translation for ${key}`)
        return key;
    }
}