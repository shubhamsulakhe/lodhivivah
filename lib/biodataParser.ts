export interface ParsedBiodata {
  name?: string
  gender?: 'male' | 'female'
  date_of_birth?: string
  height_cm?: string
  education?: string
  occupation?: string
  city?: string
  gotra?: string
  father_name?: string
  phone?: string
}

function cleanVal(raw: string): string {
  return raw.replace(/^[:\-\s–]+/, '').trim()
}

function normalizeDob(raw: string): string | undefined {
  // Match DD/MM/YYYY or DD-MM-YYYY
  const dmy = raw.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](19\d{2}|20\d{2})\b/)
  if (dmy) {
    const [, dd, mm, yyyy] = dmy
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`
  }
  // Match YYYY-MM-DD
  const ymd = raw.match(/\b(19\d{2}|20\d{2})-(\d{1,2})-(\d{1,2})\b/)
  if (ymd) {
    const [, yyyy, mm, dd] = ymd
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`
  }
  return undefined
}

function parseHeightToCm(raw: string): string | undefined {
  const cmMatch = raw.match(/\b(1[4-9]\d|20\d)\s*cm\b/i)
  if (cmMatch) return cmMatch[1]

  const ftIn = raw.match(/(\d)\s*(?:ft|feet|'|’)\s*(\d{1,2})?/i)
  if (ftIn) {
    const ft = Number(ftIn[1])
    const inches = Number(ftIn[2] || 0)
    if (ft >= 4 && ft <= 7 && inches < 12) {
      return String(Math.round((ft * 12 + inches) * 2.54))
    }
  }
  return undefined
}

/**
 * Parses unstructured Hindi/Hinglish/English WhatsApp biodata messages
 * into structured Wedly onboarding fields at zero API cost.
 */
export function parseBiodataText(text: string): ParsedBiodata {
  const result: ParsedBiodata = {}
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean)

  for (const line of lines) {
    const lower = line.toLowerCase()

    if (/^(?:name|naam|नाम)\b/i.test(line)) {
      const val = cleanVal(line.replace(/^(?:name|naam|नाम)/i, ''))
      if (val) result.name = val
    } else if (/^(?:dob|date of birth|birth date|जन्म\s*तिथि|जन्मतिथि)\b/i.test(line)) {
      const dob = normalizeDob(line)
      if (dob) result.date_of_birth = dob
    } else if (/^(?:height|ऊँचाई|ऊंचाई|कद)\b/i.test(line)) {
      const h = parseHeightToCm(line)
      if (h) result.height_cm = h
    } else if (/^(?:education|qualification|study|शिक्षा|पढ़ाई)\b/i.test(line)) {
      const val = cleanVal(line.replace(/^(?:education|qualification|study|शिक्षा|पढ़ाई)/i, ''))
      if (val) result.education = val
    } else if (/^(?:job|occupation|work|profession|business|व्यवसाय|नौकरी|जॉब)\b/i.test(line)) {
      const val = cleanVal(line.replace(/^(?:job|occupation|work|profession|business|व्यवसाय|नौकरी|जॉब)/i, ''))
      if (val) result.occupation = val
    } else if (/^(?:city|address|location|residence|निवास|पता|शहर)\b/i.test(line)) {
      const val = cleanVal(line.replace(/^(?:city|address|location|residence|निवास|पता|शहर)/i, ''))
      if (val) result.city = val.split(',')[0].trim()
    } else if (/^(?:gotra|गोत्र)\b/i.test(line)) {
      const val = cleanVal(line.replace(/^(?:gotra|गोत्र)/i, ''))
      if (val) result.gotra = val
    } else if (/^(?:father|father's name|पिता|पिता का नाम)\b/i.test(line)) {
      const val = cleanVal(line.replace(/^(?:father's name|father|पिता का नाम|पिता)/i, ''))
      if (val) result.father_name = val
    } else if (/^(?:gender|लिंग)\b/i.test(line) || /\b(bride|girl|yuvati|female|युवती|कन्या)\b/i.test(lower)) {
      if (/\b(female|bride|girl|yuvati|युवती|कन्या|महिला)\b/i.test(lower)) result.gender = 'female'
      else if (/\b(male|groom|boy|yuvak|युवक|वर|पुरुष)\b/i.test(lower)) result.gender = 'male'
    }

    if (!result.phone) {
      const m = line.match(/\b([6-9]\d{9})\b/)
      if (m) result.phone = m[1]
    }
    if (!result.date_of_birth) {
      const dob = normalizeDob(line)
      if (dob) result.date_of_birth = dob
    }
    if (!result.height_cm) {
      const h = parseHeightToCm(line)
      if (h) result.height_cm = h
    }
  }

  return result
}
