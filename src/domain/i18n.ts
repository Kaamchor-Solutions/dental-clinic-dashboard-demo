// Patient-facing message templates in English, Hindi and Marathi.
// Messages never include clinical details (DPDP / WhatsApp healthcare template guidance).
import type { Lang } from './types'

export type MessageKind =
  | 'prereg'
  | 'booking'
  | 'reminder24'
  | 'paymentLink'
  | 'paymentReminder'
  | 'receipt'
  | 'followupCheck'
  | 'recall'
  | 'callOpener'

export type MessageVars = Partial<{
  name: string
  clinic: string
  date: string
  time: string
  doctor: string
  amount: string
  link: string
  purpose: string
  months: string
}>

export const LANG_LABEL: Record<Lang, string> = { en: 'English', hi: 'हिंदी', mr: 'मराठी' }

const T: Record<MessageKind, Record<Lang, string>> = {
  prereg: {
    en: 'Hello {name}, thank you for contacting {clinic}. Please fill this short form before your visit (2 minutes): {link}\nIt asks about your health so the doctor can treat you safely.',
    hi: 'नमस्ते {name}, {clinic} से संपर्क करने के लिए धन्यवाद। कृपया आने से पहले यह छोटा फ़ॉर्म भरें (2 मिनट): {link}\nइसमें आपकी सेहत से जुड़े सवाल हैं ताकि डॉक्टर सुरक्षित इलाज कर सकें।',
    mr: 'नमस्कार {name}, {clinic} शी संपर्क केल्याबद्दल धन्यवाद. भेटीपूर्वी कृपया हा छोटा फॉर्म भरा (2 मिनिटे): {link}\nयात तुमच्या आरोग्याविषयी प्रश्न आहेत, जेणेकरून डॉक्टर सुरक्षित उपचार करू शकतील.',
  },
  booking: {
    en: 'Hi {name}, your appointment at {clinic} is confirmed for {date} at {time} with {doctor}. Reply 1 to confirm, 2 to reschedule.',
    hi: 'नमस्ते {name}, {clinic} में आपकी अपॉइंटमेंट {date} को {time} बजे {doctor} के साथ तय है। पुष्टि के लिए 1, बदलने के लिए 2 भेजें।',
    mr: 'नमस्कार {name}, {clinic} मध्ये तुमची अपॉइंटमेंट {date} रोजी {time} वाजता {doctor} यांच्यासोबत निश्चित झाली आहे. खात्रीसाठी 1, बदलण्यासाठी 2 पाठवा.',
  },
  reminder24: {
    en: 'Reminder: {name}, see you tomorrow at {time} at {clinic}. Reply 1 to confirm or 2 to reschedule.',
    hi: 'याद दिलाना: {name}, कल {time} बजे {clinic} में मिलते हैं। पुष्टि के लिए 1 या बदलने के लिए 2 भेजें।',
    mr: 'आठवण: {name}, उद्या {time} वाजता {clinic} मध्ये भेटूया. खात्रीसाठी 1 किंवा बदलण्यासाठी 2 पाठवा.',
  },
  paymentLink: {
    en: 'Hi {name}, here is your payment link from {clinic} for {amount} ({purpose}). Pay by UPI, card or netbanking: {link}',
    hi: 'नमस्ते {name}, {clinic} की ओर से {amount} ({purpose}) का पेमेंट लिंक: {link}\nUPI, कार्ड या नेटबैंकिंग से भुगतान करें।',
    mr: 'नमस्कार {name}, {clinic} कडून {amount} ({purpose}) साठी पेमेंट लिंक: {link}\nUPI, कार्ड किंवा नेटबँकिंगने पैसे भरा.',
  },
  paymentReminder: {
    en: 'Hi {name}, a gentle reminder that {amount} is pending at {clinic}. Pay here: {link}',
    hi: 'नमस्ते {name}, {clinic} में {amount} बाकी है। यहाँ भुगतान करें: {link}',
    mr: 'नमस्कार {name}, {clinic} मध्ये {amount} बाकी आहे. येथे पैसे भरा: {link}',
  },
  receipt: {
    en: 'Thank you {name}. We received {amount}. Your receipt: {link}',
    hi: 'धन्यवाद {name}। हमें {amount} मिल गए हैं। आपकी रसीद: {link}',
    mr: 'धन्यवाद {name}. आम्हाला {amount} मिळाले. तुमची पावती: {link}',
  },
  followupCheck: {
    en: 'Hi {name}, this is {clinic} checking how you are feeling after your visit. Please reply:\n1 - Feeling fine\n2 - Some discomfort\n3 - Pain, swelling or bleeding, please call me',
    hi: 'नमस्ते {name}, {clinic} से हम जानना चाहते हैं कि आप कैसा महसूस कर रहे हैं। कृपया जवाब दें:\n1 - ठीक हूँ\n2 - थोड़ी तकलीफ़ है\n3 - दर्द, सूजन या खून, कृपया फ़ोन करें',
    mr: 'नमस्कार {name}, {clinic} मधून विचारत आहोत, उपचारानंतर कसे वाटते? कृपया उत्तर द्या:\n1 - बरे वाटते\n2 - थोडा त्रास आहे\n3 - दुखणे, सूज किंवा रक्त, कृपया फोन करा',
  },
  recall: {
    en: 'Hi {name}, it has been {months} months since your last check-up at {clinic}. Book your visit: {link}\nReply STOP to opt out.',
    hi: 'नमस्ते {name}, {clinic} में आपकी पिछली जाँच को {months} महीने हो गए हैं। अपॉइंटमेंट बुक करें: {link}\nबंद करने के लिए STOP भेजें।',
    mr: 'नमस्कार {name}, {clinic} मधील शेवटच्या तपासणीला {months} महिने झाले. भेट बुक करा: {link}\nबंद करण्यासाठी STOP पाठवा.',
  },
  callOpener: {
    en: 'Hello, this is the automated care assistant from {clinic}, calling for {name}. This call is recorded for your file. Is now a good time?',
    hi: 'नमस्ते, मैं {clinic} की ऑटोमेटेड केयर असिस्टेंट बोल रही हूँ, {name} जी के लिए। यह कॉल आपकी फ़ाइल के लिए रिकॉर्ड हो रही है। क्या अभी बात कर सकते हैं?',
    mr: 'नमस्कार, मी {clinic} ची स्वयंचलित केअर असिस्टंट बोलत आहे, {name} यांच्यासाठी. हा कॉल तुमच्या फाइलसाठी रेकॉर्ड होत आहे. आता बोलू शकतो का?',
  },
}

export const message = (kind: MessageKind, lang: Lang, vars: MessageVars): string =>
  T[kind][lang].replace(/\{(\w+)\}/g, (_, k: string) => (vars as Record<string, string>)[k] ?? `{${k}}`)

export const MESSAGE_LABEL: Record<MessageKind, string> = {
  prereg: 'Pre-registration link',
  booking: 'Booking confirmation',
  reminder24: '24-hour reminder',
  paymentLink: 'Payment link',
  paymentReminder: 'Payment reminder',
  receipt: 'Receipt',
  followupCheck: 'Follow-up check',
  recall: 'Recall reminder',
  callOpener: 'AI call opening line',
}
