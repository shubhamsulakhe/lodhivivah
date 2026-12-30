export interface ParsedBiodata {
  name?: string
  gender?: 'male' | 'female'
  date_of_birth?: string
  height_cm?: string
  education?: string
  occupation?: string
  annual_income?: string
  city?: string
  state?: string
  gotra?: string
  community?: string
  father_name?: string
  mother_name?: string
  phone?: string
  about_me?: string
}

function cleanVal(raw: string): string {
  return raw.replace(/^[:\-\s–•*]+/, '').trim()
}

function normalizeDob(raw: string): string | undefined {
  const dmy = raw.match(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](19\d{2}|20\d{2})\b/)
  if (dmy) {
    const [, dd, mm, yyyy] = dmy
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`
  }
  const ymd = raw.match(/\b(19\d{2}|20\d{2})-(\d{1,2})-(\d{1,2})\b/)
  if (ymd) {
    const [, yyyy, mm, dd] = ymd
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`
  }
  return undefined
}

function parseHeightToCm(raw: string): string | undefined {
  const cmMatch = raw.match(/\b(1[4-9]\d|20\d)\s*(?:cm|सेमी)?\b/i)
  if (cmMatch) return cmMatch[1]

  const ftIn = raw.match(/(\d)\s*(?:ft|feet|फुट|'|’|\.)\s*(\d{1,2})?/i)
  if (ftIn) {
    const ft = Number(ftIn[1])
    const inches = Number(ftIn[2] || 0)
    if (ft >= 4 && ft <= 7 && inches < 12) {
      return String(Math.round((ft * 12 + inches) * 2.54))
    }
  }
  return undefined
}

function detectCommunity(text: string): string | undefined {
  const lower = text.toLowerCase()
  if (/lodhi|लोधी|लोधे|rajput\s*lodhi/i.test(lower)) return 'lodhi_kshatriya'
  if (/pawar|पवार|pawara/i.test(lower)) return 'pawar'
  if (/kurmi|कुर्मी|patel/i.test(lower)) return 'kurmi'
  if (/kirar|किरार/i.test(lower)) return 'kirar'
  if (/yadav|यादव|ahir/i.test(lower)) return 'yadav'
  if (/teli|तेली|sahu/i.test(lower)) return 'teli'
  if (/gond|गोंड/i.test(lower)) return 'gond'
  if (/brahmin|ब्राह्मण|pandit|sharma/i.test(lower)) return 'brahmin'
  if (/rajput|राजपूत/i.test(lower)) return 'rajput'
  return undefined
}

function detectState(text: string): string | undefined {
  const lower = text.toLowerCase()
  if (/madhya\s*pradesh|\bmp\b|मध्य\s*प्रदेश|bhopal|indore|jabalpur|gwalior|rewa|sagar|damoh|balaghat|ujjain|katni|satna|narsinghpur|chhindwara/i.test(lower)) return 'Madhya Pradesh'
  if (/uttar\s*pradesh|\bup\b|उत्तर\s*प्रदेश|jhansi|kanpur|lucknow|agra|mahoba|hamirpur|lalitpur|banda|etawah/i.test(lower)) return 'Uttar Pradesh'
  if (/chhattisgarh|\bcg\b|छत्तीसगढ़|raipur|bilaspur|durg|bhilai/i.test(lower)) return 'Chhattisgarh'
  if (/maharashtra|महाराष्ट्र|nagpur|pune|mumbai|gondia|bhandara/i.test(lower)) return 'Maharashtra'
  if (/rajasthan|राजस्थान|jaipur|dholpur|kota/i.test(lower)) return 'Rajasthan'
  if (/delhi|दिल्ली|ncr|noida|gurgaon|gurugram/i.test(lower)) return 'Delhi NCR'
  return undefined
}

/**
 * Parses unstructured Hindi/Hinglish/English WhatsApp biodata messages
 * into 15 structured Wedly onboarding fields at zero API cost.
 */
export function parseBiodataText(text: string): ParsedBiodata {
  const result: ParsedBiodata = {}
  const lines = text
    .split(/\r?\n/)
    .map(l => l.replace(/^[\-\*•▪➤🔹🔸✅👉]+\s*/, '').trim())
    .filter(Boolean)

  for (const line of lines) {
    const lower = line.toLowerCase()

    if (/^(?:candidate\s*name|full\s*name|name|naam|नाम)\b/i.test(line)) {
      const val = cleanVal(line.replace(/^(?:candidate\s*name|full\s*name|name|naam|नाम)/i, ''))
      if (val) result.name = val
    } else if (/^(?:dob|date of birth|birth\s*date|जन्म\s*तिथि|जन्मतिथि)\b/i.test(line)) {
      const dob = normalizeDob(line)
      if (dob) result.date_of_birth = dob
    } else if (/^(?:height|ऊँचाई|ऊंचाई|कद)\b/i.test(line)) {
      const h = parseHeightToCm(line)
      if (h) result.height_cm = h
    } else if (/^(?:education|qualification|study|शिक्षा|पढ़ाई|योग्यता)\b/i.test(line)) {
      const val = cleanVal(line.replace(/^(?:education|qualification|study|शिक्षा|पढ़ाई|योग्यता)/i, ''))
      if (val) result.education = val
    } else if (/^(?:job|occupation|work|profession|business|व्यवसाय|नौकरी|जॉब|कार्य)\b/i.test(line)) {
      const val = cleanVal(line.replace(/^(?:job|occupation|work|profession|business|व्यवसाय|नौकरी|जॉब|कार्य)/i, ''))
      if (val) result.occupation = val
    } else if (/^(?:income|salary|package|ctc|आय|वार्षिक\s*आय|सैलरी|पैकेज)\b/i.test(line)) {
      const val = cleanVal(line.replace(/^(?:income|salary|package|ctc|आय|वार्षिक\s*आय|सैलरी|पैकेज)/i, ''))
      if (val) result.annual_income = val
    } else if (/^(?:city|address|location|residence|hometown|निवास|पता|शहर|ग्राम)\b/i.test(line)) {
      const val = cleanVal(line.replace(/^(?:city|address|location|residence|hometown|निवास|पता|शहर|ग्राम)/i, ''))
      if (val) result.city = val.split(',')[0].trim()
    } else if (/^(?:gotra|गोत्र|कश्यप|गौत्र)\b/i.test(line)) {
      const val = cleanVal(line.replace(/^(?:gotra|गोत्र|गौत्र)/i, ''))
      if (val) result.gotra = val
    } else if (/^(?:father(?:'s)?\s*name|father|पिता(?:\s*का\s*नाम)?)\b/i.test(line)) {
      const val = cleanVal(line.replace(/^(?:father(?:'s)?\s*name|father|पिता(?:\s*का\s*नाम)?)/i, ''))
      if (val) result.father_name = val
    } else if (/^(?:mother(?:'s)?\s*name|mother|माता(?:\s*का\s*नाम)?)\b/i.test(line)) {
      const val = cleanVal(line.replace(/^(?:mother(?:'s)?\s*name|mother|माता(?:\s*का\s*नाम)?)/i, ''))
      if (val) result.mother_name = val
    } else if (/^(?:about|bio|siblings|भाई|बहन|परिवार|विवरण)\b/i.test(line)) {
      const val = cleanVal(line.replace(/^(?:about|bio|विवरण)/i, ''))
      if (val) result.about_me = result.about_me ? `${result.about_me}. ${val}` : val
    } else if (/^(?:gender|लिंग)\b/i.test(line) || /\b(bride|girl|yuvati|female|युवती|कन्या|सुश्री)\b/i.test(lower)) {
      if (/\b(female|bride|girl|yuvati|युवती|कन्या|महिला|सुश्री)\b/i.test(lower)) result.gender = 'female'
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

  const comm = detectCommunity(text)
  if (comm) result.community = comm

  const st = detectState(text)
  if (st) result.state = st

  return result
}
