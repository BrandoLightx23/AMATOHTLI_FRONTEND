import { useState, useEffect, useCallback, useMemo } from "react"
import { translations } from "../i18n/translations"
import { LanguageContext, SUPPORTED_LANGS, DEFAULT_LANG, LANG_STORAGE_KEY as STORAGE_KEY } from "./languageCore"

function getInitialLang() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (SUPPORTED_LANGS.includes(saved)) return saved
  } catch (error) {
    console.warn("Unable to read saved language preference.", error)
  }
  return DEFAULT_LANG
}


const PLACE_ES_TO_EN = [
  ["Perú", "Peru"],
  ["México", "Mexico"],
  ["Brasil", "Brazil"],
  ["Panamá", "Panama"],
  ["Belice", "Belize"],
]


const ROMAN = [[1000,"M"],[900,"CM"],[500,"D"],[400,"CD"],[100,"C"],[90,"XC"],[50,"L"],[40,"XL"],[10,"X"],[9,"IX"],[5,"V"],[4,"IV"],[1,"I"]]
function romanNumeral(n) {
  let out = ""
  for (const [value, glyph] of ROMAN) while (n >= value) { out += glyph; n -= value }
  return out
}

function englishOrdinal(n) {
  const mod100 = n % 100
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`
  switch (n % 10) {
    case 1: return `${n}st`
    case 2: return `${n}nd`
    case 3: return `${n}rd`
    default: return `${n}th`
  }
}

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(getInitialLang)

  const setLang = useCallback((next) => {
    if (!SUPPORTED_LANGS.includes(next)) return
    setLangState(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch (error) {
      console.warn("Unable to save language preference.", error)
    }
  }, [])


  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const t = useCallback((key, vars) => {
    let text = translations[lang]?.[key] ?? translations[DEFAULT_LANG]?.[key] ?? key
    if (vars) {
      Object.entries(vars).forEach(([name, value]) => {
        text = text.split(`{${name}}`).join(String(value))
      })
    }
    return text
  }, [lang])

  
  // Años firmados: negativo = a. C./BCE, 0 = rango que cruza el cambio de
  // era (no existe el año cero), null = sin fecha. Mismas reglas que
  // formatCentury/formatYear en catalog.js del front en producción.
  const formatCentury = useCallback((centuryStart) => {
    if (centuryStart == null || centuryStart === "" || !Number.isFinite(Number(centuryStart))) return null
    const start = Math.floor(Number(centuryStart) / 100) * 100
    if (start < 0) {
      const n = -start / 100
      const range = `${-start}–${-start - 99}`
      return lang === "en"
        ? `${englishOrdinal(n)} century BCE (${range} BCE)`
        : `Siglo ${romanNumeral(n)} a. C. (${range} a. C.)`
    }
    const n = start / 100 + 1
    const range = start === 0 ? "1–99" : `${start}–${start + 99}`
    return lang === "en"
      ? `${englishOrdinal(n)} century CE (${range} CE)`
      : `Siglo ${romanNumeral(n)} d. C. (${range} d. C.)`
  }, [lang])

  
  const countryName = useCallback((name) => {
    if (!name) return name
    return translations[lang]?.[`country.${name}`] ?? name
  }, [lang])

  
  const place = useCallback((value) => {
    if (!value || lang !== "en") return value
    return PLACE_ES_TO_EN.reduce((text, [es, en]) => text.split(es).join(en), value)
  }, [lang])


  const formatYear = useCallback((year) => {
    if (year == null || year === "" || !Number.isFinite(Number(year))) return null
    const y = Math.trunc(Number(year))
    if (y < 0) return lang === "en" ? `${-y} BCE` : `${-y} a. C.`
    if (y === 0) return lang === "en" ? "around the turn of the era" : "alrededor del cambio de era"
    return lang === "en" ? `${y} CE` : `${y} d. C.`
  }, [lang])

  const value = useMemo(
    () => ({ lang, setLang, t, formatCentury, formatYear, countryName, place }),
    [lang, setLang, t, formatCentury, formatYear, countryName, place]
  )

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}
