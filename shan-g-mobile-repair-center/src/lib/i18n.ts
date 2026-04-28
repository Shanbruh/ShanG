import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

const resources = {
  en: {
    translation: {
      welcome: "Welcome to Shan G",
      select_device: "Select Device",
      select_problem: "What's the issue?",
      diagnosing: "Diagnosing...",
      diagnosis_result: "Diagnosis Result",
      repair_estimate: "Repair Estimate",
      pricing_normal: "Normal Repair",
      pricing_original: "Near Original Parts",
      job_id: "Job ID",
      track_status: "Track Job",
      pay: "Payment",
      admin_dashboard: "Admin Dashboard",
      disclaimer: "Final diagnosis will be confirmed after physical inspection.",
      status: {
        received: "Received",
        diagnosing: "Diagnosing",
        repaired: "Repaired",
        not_repaired: "Not Repaired",
        closed: "Closed"
      }
    }
  },
  roman: {
    translation: {
      welcome: "Shan G mein khush amdeed",
      select_device: "Apna mobile select karein",
      select_problem: "Kia masla aa raha hai?",
      diagnosing: "Check kar rahe hain...",
      diagnosis_result: "Checkup ka result",
      repair_estimate: "Kitna kharcha hoga",
      pricing_normal: "Aam repair",
      pricing_original: "Behtreen (Asli ke qareeb) saman",
      job_id: "Job ID",
      track_status: "Status check karein",
      pay: "Payment karein",
      admin_dashboard: "Shop Dashboard",
      disclaimer: "Final tashkhees physical inspection ke baad confirm hogi.",
      status: {
        received: "Mil gaya",
        diagnosing: "Check ho raha hai",
        repaired: "Theek ho gaya",
        not_repaired: "Theek nahi ho saka",
        closed: "Wapas kar dia"
      }
    }
  },
  urdu: {
    translation: {
      welcome: "شان جی میں خوش آمدید",
      select_device: "اپنا موبائل منتخب کریں",
      select_problem: "کیا مسئلہ ہے؟",
      diagnosing: "تشخیص ہو رہی ہے...",
      diagnosis_result: "تشخیصی نتیجہ",
      repair_estimate: "اندازہ خرچہ",
      pricing_normal: "عام مرمت",
      pricing_original: "اصلی کے قریب پارٹس",
      job_id: "جاب آئی ڈی",
      track_status: "اسٹیٹس چیک کریں",
      pay: "ادائیگی",
      admin_dashboard: "ایڈمن ڈیش بورڈ",
      disclaimer: "حتمی تشخیص فزیکل انسپیکشن کے بعد کنفرم ہو گی۔",
      status: {
        received: "موصول ہو گیا",
        diagnosing: "چیک ہو رہا ہے",
        repaired: "ٹھیک ہو گیا",
        not_repaired: "ٹھیک نہیں ہوا",
        closed: "بند ہو گیا"
      }
    }
  }
};

i18n
  .use(initReactI18next)
  .init({
    resources,
    lng: 'roman',
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false
    }
  });

export default i18n;
