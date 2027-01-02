import type { Language } from "../../../lib/translations";

export const APP_STORE = "https://apps.apple.com/jo/app/infinty-sports/id6781763864";
export const GOOGLE_PLAY = "https://play.google.com/store/apps/details?id=com.infinitysports.app";

const en = {
  big: ["Learn.", "Adapt.", "Evolve."],
  getApp: "Get the app",
  film: "We teach. You become.",
  session: "Inside one session",
  courts: "Pick your floor",
  book: "Book this court",
  programs: "Find your team",
  allPrograms: "All programs",
  news: "On now",
  more: "See the details",
  appTitle: "Your academy, in your pocket",
  appLead: "Free for Infinity families on iPhone and Android.",
  appSteps: [
    ["Every session", "The next training, the sessions left and the latest clip from the coach."],
    ["Their game, scored", "Every skill the coach has marked, drawn on a court."],
    ["A court in seconds", "Choose the day, the time and the length."],
    ["Their month", "Every training counted, ready to share."],
  ],
  scan: "Scan to install",
  next: "Next on court",
  talk: "Come and see it",
  talkLead: "Tell us who plays and we will find the right group.",
  hint: "Scroll",
};
const ar: typeof en = {
  big: ["تعلّم.", "تأقلم.", "تطوّر."],
  getApp: "حمّل التطبيق",
  film: "نحن نعلّم، وأنت تصبح.",
  session: "داخل حصة واحدة",
  courts: "اختر ملعبك",
  book: "احجز هذا الملعب",
  programs: "اعثر على فريقك",
  allPrograms: "كل البرامج",
  news: "يحدث الآن",
  more: "التفاصيل",
  appTitle: "أكاديميتك في جيبك",
  appLead: "مجاني لعائلات إنفينيتي على آيفون وأندرويد.",
  appSteps: [
    ["كل حصة", "التدريب القادم والحصص المتبقية وآخر لقطة من المدرب."],
    ["مستواهم بالأرقام", "كل مهارة قيّمها المدرب، مرسومة على الملعب."],
    ["ملعب في ثوانٍ", "اختر اليوم والوقت والمدة."],
    ["شهرهم كاملًا", "كل تدريب محسوب وجاهز للمشاركة."],
  ],
  scan: "امسح الرمز للتثبيت",
  next: "الفعاليات القادمة",
  talk: "تعال وشاهد بنفسك",
  talkLead: "أخبرنا من سيلعب وسنجد المجموعة المناسبة.",
  hint: "مرّر",
};
export const words = (language: Language) => (language === "ar" ? ar : en);
