export const SITE_URL = 'https://www.wedly.co.in'
export const SITE_NAME = 'Wedly'

export interface SamajLandingConfig {
  slug: string
  communityKey: string
  cityFilter?: string
  nameEn: string
  nameHi: string
  headlineEn: string
  headlineHi: string
  descriptionEn: string
  descriptionHi: string
  keywords: string[]
  faqs: { q: string; a: string }[]
}

export const SAMAJ_LANDING_PAGES: SamajLandingConfig[] = [
  {
    slug: 'lodhi-kshatriya',
    communityKey: 'lodhi_kshatriya',
    nameEn: 'Lodhi Kshatriya Matrimony',
    nameHi: 'लोधी क्षत्रिय विवाह मंच',
    headlineEn: 'Verified Lodhi Kshatriya Brides & Grooms',
    headlineHi: 'लोधी क्षत्रिय समाज के सत्यापित युवक-युवती रिश्ते',
    descriptionEn:
      'Find human-verified Lodhi Kshatriya brides & grooms with Gotra compatibility check, free PNG biodata cards, WhatsApp auto-fill, and official Lodhi Parichay Sammelan events on Wedly.',
    descriptionHi:
      'लोधी क्षत्रिय समाज के लिए गोत्र-सुरक्षित और 100% सत्यापित वर-वधू प्रोफ़ाइल, मुफ्त बायोडाटा कार्ड और ऑनलाइन परिचय सम्मेलन।',
    keywords: [
      'Lodhi matrimony',
      'Lodhi vivah',
      'Lodhi Kshatriya shaadi',
      'Lodhi bride groom profiles',
      'लोधी क्षत्रिय विवाह',
      'लोधी समाज परिचय सम्मेलन',
    ],
    faqs: [
      {
        q: 'How is Gotra safety checked for Lodhi Kshatriya matches?',
        a: 'Wedly automatically compares your family Gotra with candidate profiles so same-Gotra families are flagged clearly before you connect.',
      },
      {
        q: 'Can I register for Lodhi Yuvak-Yuvati Parichay Sammelan on Wedly?',
        a: 'Yes. Visit the Events section on Wedly to submit Sammelan registration online without any login barrier and download biodata cards cleanly.',
      },
      {
        q: 'Is joining Wedly free for Lodhi families?',
        a: 'Yes — creating a verified profile, browsing matches, Gotra score checks, PNG biodata card downloads, and joining Sammelans are completely free.',
      },
    ],
  },
  {
    slug: 'lodhi-parichay-sammelan',
    communityKey: 'lodhi_kshatriya',
    nameEn: 'Lodhi Yuvak-Yuvati Parichay Sammelan 2026',
    nameHi: 'लोधी युवक-युवती परिचय सम्मेलन',
    headlineEn: 'Online Lodhi Parichay Sammelan & Digital Patrika',
    headlineHi: 'ऑनलाइन लोधी युवक-युवती परिचय सम्मेलन व डिजिटल पत्रिका',
    descriptionEn:
      'Register online in 2 minutes for Lodhi Samaj Parichay Sammelan 2026. Share clean digital biodata cards, convert WhatsApp biodatas automatically, and connect with verified families across MP, UP & CG.',
    descriptionHi:
      'घर बैठे लोधी समाज परिचय सम्मेलन में पंजीयन करें, डिजिटल पत्रिका में नाम शामिल करें और तुरंत सत्यापित रिश्ते देखें।',
    keywords: [
      'Lodhi Parichay Sammelan 2026',
      'Lodhi Yuvak Yuvati Parichay Sammelan',
      'लोधी परिचय सम्मेलन पंजीयन',
      'जय लोधेश्वर सामाजिक संस्थान',
    ],
    faqs: [
      {
        q: 'Do parents need to install an app to submit Sammelan details?',
        a: 'No login or download is required to submit a Sammelan entry on Wedly.co.in/events. Families can submit details in Hindi or English in under 2 minutes.',
      },
      {
        q: 'Can Sammelan entries become full Wedly matrimony profiles later?',
        a: 'Yes. Confirmed participants receive direct claim links to add photos and start receiving real-time chat interests on Wedly.',
      },
    ],
  },
  {
    slug: 'lodhi-bhopal',
    communityKey: 'lodhi_kshatriya',
    cityFilter: 'Bhopal',
    nameEn: 'Lodhi Matrimony in Bhopal, MP',
    nameHi: 'भोपाल लोधी समाज विवाह',
    headlineEn: 'Verified Lodhi Samaj Matches in Bhopal & Central MP',
    headlineHi: 'भोपाल और आसपास के लोधी समाज रिश्ते',
    descriptionEn:
      'Connect with educated, human-verified Lodhi Kshatriya families in Bhopal, Sehore, Vidisha, and Raisen on Wedly — featuring Gotra matching and free WhatsApp biodata card maker.',
    descriptionHi: 'भोपाल, विदिशा व मध्य प्रदेश के शिक्षित और सत्यापित लोधी क्षत्रिय परिवारों से सीधे जुड़ें।',
    keywords: ['Lodhi matrimony Bhopal', 'Bhopal Lodhi vivah', 'MP Lodhi Samaj brides grooms'],
    faqs: [
      {
        q: 'Are Bhopal profiles verified before appearing on Wedly?',
        a: 'Every profile goes through manual human review before appearing in search results to prevent duplicate or fake entries.',
      },
    ],
  },
  {
    slug: 'lodhi-jabalpur',
    communityKey: 'lodhi_kshatriya',
    cityFilter: 'Jabalpur',
    nameEn: 'Lodhi Matrimony in Jabalpur & Mahakoshal',
    nameHi: 'जबलपुर व महाकौशल लोधी विवाह',
    headlineEn: 'Verified Lodhi Brides & Grooms in Jabalpur, Damoh & Katni',
    headlineHi: 'जबलपुर, दमोह, नरसिंहपुर व कटनी के लोधी समाज रिश्ते',
    descriptionEn:
      'Trusted matrimony platform for Lodhi Kshatriya families across Jabalpur, Damoh, Narsinghpur, Sagar, and Katni with Gotra filtering & live family chat.',
    descriptionHi: 'जबलपुर व महाकौशल क्षेत्र के सत्यापित लोधी परिवारों के लिए भरोसेमंद विवाह मंच।',
    keywords: ['Lodhi matrimony Jabalpur', 'Damoh Lodhi vivah', 'Mahakoshal Lodhi Samaj'],
    faqs: [
      {
        q: 'Can families filter matches by district or nearby cities?',
        a: 'Yes, Wedly lets you filter verified Lodhi profiles across Jabalpur, Sagar, Damoh, Bhopal, and nearby districts or search by voice with Wedly AI.',
      },
    ],
  },
  {
    slug: 'lodhi-indore',
    communityKey: 'lodhi_kshatriya',
    cityFilter: 'Indore',
    nameEn: 'Lodhi Matrimony in Indore & Malwa',
    nameHi: 'इंदौर लोधी समाज विवाह',
    headlineEn: 'Verified Lodhi Professionals & Families in Indore',
    headlineHi: 'इंदौर व मालवा के सत्यापित लोधी क्षत्रिय रिश्ते',
    descriptionEn:
      'Browse verified Lodhi Kshatriya engineers, doctors, government employees, and business families settled in Indore, Ujjain, and Dewas.',
    descriptionHi: 'इंदौर, उज्जैन व देवास के नौकरीपेशा व व्यवसायी लोधी परिवारों से सुरक्षित जुड़ें।',
    keywords: ['Lodhi matrimony Indore', 'Indore Lodhi Samaj rishtey'],
    faqs: [
      {
        q: 'How can parents create a profile quickly from mobile?',
        a: 'Use Wedly WhatsApp Biodata Auto-Fill or the free Biodata Card Maker to auto-populate all details in under 10 seconds.',
      },
    ],
  },
  {
    slug: 'kurmi',
    communityKey: 'kurmi',
    nameEn: 'Kurmi Samaj Matrimony',
    nameHi: 'कुर्मी समाज विवाह मंच',
    headlineEn: 'Verified Kurmi Samaj Brides & Grooms',
    headlineHi: 'कुर्मी समाज के सत्यापित युवक-युवती रिश्ते',
    descriptionEn:
      'Dedicated matrimony space for Kurmi & Patel Samaj families across MP, UP, Chhattisgarh & Maharashtra — with Gotra filter, instant WhatsApp biodata card maker & private contact controls.',
    descriptionHi: 'कुर्मी समाज के परिवारों के लिए गोत्र मिलान, सुरक्षित चैट व मुफ्त बायोडाटा कार्ड सेवा।',
    keywords: ['Kurmi matrimony', 'Kurmi Samaj vivah', 'Kurmi bride groom Bhopal', 'कुर्मी समाज विवाह'],
    faqs: [
      {
        q: 'Does Wedly protect mobile numbers from unknown callers?',
        a: 'Yes. Mobile numbers stay hidden on public pages and are unlocked only via verified mutual interest chat or Silver/Gold plans.',
      },
    ],
  },
  {
    slug: 'pawar',
    communityKey: 'pawar',
    nameEn: 'Pawar Samaj Matrimony',
    nameHi: 'पवार समाज विवाह मंच',
    headlineEn: 'Verified Pawar Samaj Families Across MP & Maharashtra',
    headlineHi: 'पवार समाज के सत्यापित रिश्ते (मध्य प्रदेश व महाराष्ट्र)',
    descriptionEn:
      'Connect with verified Pawar Samaj matches from Balaghat, Chhindwara, Betul, Bhopal, Nagpur & Gondia with bilingual Hindi/English support.',
    descriptionHi: 'बालाघाट, छिंदवाड़ा, बैतूल, नागपुर व भोपाल के पवार समाज परिवारों से जुड़ें।',
    keywords: ['Pawar Samaj matrimony', 'Bhoyar Pawar vivah', 'Balaghat Pawar matrimony'],
    faqs: [
      {
        q: 'Can our Pawar Sanstha host an online Parichay Sammelan on Wedly?',
        a: 'Yes! Any registered Samaj committee can request a dedicated Sammelan page on Wedly at zero cost to collect clean forms and print Patrika PDFs.',
      },
    ],
  },
  {
    slug: 'kirar',
    communityKey: 'kirar',
    nameEn: 'Kirar Samaj Matrimony',
    nameHi: 'किरार समाज विवाह मंच',
    headlineEn: 'Verified Kirar Samaj Matrimony & Biodata Cards',
    headlineHi: 'किरार समाज के सत्यापित वर-वधू व बायोडाटा कार्ड',
    descriptionEn:
      'Trusted matrimony app for Kirar Samaj families with Gotra checks, instant PNG biodata download for family WhatsApp sharing, and manual human verification.',
    descriptionHi: 'किरार समाज के लिए गोत्र जांच और परिवार में शेयर करने हेतु मुफ्त बायोडाटा कार्ड सेवा।',
    keywords: ['Kirar Samaj matrimony', 'Kirar vivah MP', 'किरार समाज विवाह'],
    faqs: [
      {
        q: 'Is there a free option to try Wedly before upgrading?',
        a: 'Every approved profile gets free profile browsing, Gotra checks, chat on mutual match, plus a 7-day free Silver trial automatically once 80% complete with photo.',
      },
    ],
  },
  {
    slug: 'yadav',
    communityKey: 'yadav',
    nameEn: 'Yadav Samaj Matrimony',
    nameHi: 'यादव समाज विवाह मंच',
    headlineEn: 'Verified Yadav Samaj Brides & Grooms',
    headlineHi: 'यादव समाज के सत्यापित परिवार व रिश्ते',
    descriptionEn:
      'Join verified Yadav Samaj families on Wedly — Hindi/English interface, voice-powered AI matchmaker, WhatsApp biodata importer, and verified contact security.',
    descriptionHi: 'यादव समाज के परिवारों के लिए हिंदी-अंग्रेजी आसान ऐप, AI सहायक व सुरक्षित संपर्क सेवा।',
    keywords: ['Yadav Samaj matrimony', 'Yadav vivah app', 'यादव समाज विवाह'],
    faqs: [
      {
        q: 'Can parents use Wedly easily in Hindi?',
        a: 'Yes — toggle the top Hindi button anywhere on Wedly to view forms, matches, biodata tools, and AI guidance in simple Hindi.',
      },
    ],
  },
  {
    slug: 'teli',
    communityKey: 'teli',
    nameEn: 'Teli / Sahu Samaj Matrimony',
    nameHi: 'तेली / साहू समाज विवाह मंच',
    headlineEn: 'Verified Teli & Sahu Samaj Matrimony',
    headlineHi: 'तेली व साहू समाज के सत्यापित रिश्ते',
    descriptionEn:
      'Verified matrimony community for Teli & Sahu families across central India with Gotra checks, bilingual cards, and Samaj Sammelan tools.',
    descriptionHi: 'तेली व साहू समाज के लिए 100% सत्यापित वर-वधू व परिचय सम्मेलन मंच।',
    keywords: ['Teli Samaj matrimony', 'Sahu Samaj vivah', 'तेली समाज विवाह'],
    faqs: [
      {
        q: 'How long does human profile approval take?',
        a: 'Complete profiles with a clear front-face photo are verified within 24 hours by Team Wedly.',
      },
    ],
  },
  {
    slug: 'gond',
    communityKey: 'gond',
    nameEn: 'Gond Samaj Matrimony',
    nameHi: 'गोंड समाज विवाह मंच',
    headlineEn: 'Verified Gond Samaj Matrimony Community',
    headlineHi: 'गोंड समाज के सत्यापित युवक-युवती रिश्ते',
    descriptionEn:
      'Safe, respectful matrimony platform for Gond Samaj families with clan/Gotra consideration, bilingual navigation, and downloadable WhatsApp biodata cards.',
    descriptionHi: 'गोंड समाज के परिवारों के लिए सुरक्षित व सम्मानजनक विवाह मंच।',
    keywords: ['Gond Samaj matrimony', 'Gond vivah MP CG', 'गोंड समाज विवाह'],
    faqs: [
      {
        q: 'Are community registrations free?',
        a: 'Yes, creating your family profile, generating PNG biodata cards, and receiving interests are 100% free.',
      },
    ],
  },
]

export function getSamajPageBySlug(slug: string): SamajLandingConfig | null {
  return SAMAJ_LANDING_PAGES.find(p => p.slug === slug) || null
}
