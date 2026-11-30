import type { ItemStatus, UpdateCategory, UpdateItem, UpdateLanguage } from "./types";

/**
 * Worker-facing copy. The Kannada and Hindi strings were written for this prototype and
 * should be reviewed by a native speaker from the site team before wider use.
 */
const STRINGS = {
  greeting: { "kn-IN": "ನಮಸ್ಕಾರ, {name}", "hi-IN": "नमस्ते, {name}", "en-IN": "Hello, {name}" },
  askName: {
    "kn-IN": "ನಿಮ್ಮ ಹೆಸರು ಏನು?",
    "hi-IN": "आपका नाम क्या है?",
    "en-IN": "What's your name?",
  },
  askNameHint: {
    "kn-IN": "ನಿಮ್ಮ ವರದಿಗಳ ಮೇಲೆ ಈ ಹೆಸರು ಬರುತ್ತದೆ.",
    "hi-IN": "आपके हर अपडेट पर यही नाम आएगा।",
    "en-IN": "This name goes on every update you send.",
  },
  namePlaceholder: { "kn-IN": "ಹೆಸರು", "hi-IN": "नाम", "en-IN": "Your name" },
  saveName: { "kn-IN": "ಮುಂದುವರಿಸಿ", "hi-IN": "आगे बढ़ें", "en-IN": "Continue" },
  changeName: { "kn-IN": "ಹೆಸರು ಬದಲಿಸಿ", "hi-IN": "नाम बदलें", "en-IN": "Change name" },
  question: {
    "kn-IN": "ಇಂದು ಸೈಟ್‌ನಲ್ಲಿ ಏನಾಯಿತು?",
    "hi-IN": "आज साइट पर क्या हुआ?",
    "en-IN": "What happened on site today?",
  },
  pressThumb: {
    "kn-IN": "ಹೆಬ್ಬೆರಳು ಒತ್ತಿ ಮಾತನಾಡಿ",
    "hi-IN": "अंगूठा दबाकर बोलिए",
    "en-IN": "Press your thumb and speak",
  },
  listening: { "kn-IN": "ಆಲಿಸುತ್ತಿದೆ…", "hi-IN": "सुन रहे हैं…", "en-IN": "Listening…" },
  pressToStop: {
    "kn-IN": "ನಿಲ್ಲಿಸಲು ಮತ್ತೆ ಒತ್ತಿ",
    "hi-IN": "रोकने के लिए फिर दबाएँ",
    "en-IN": "Press again to stop",
  },
  waitingPermission: {
    "kn-IN": "ಮೈಕ್ ಅನುಮತಿಗಾಗಿ ಕಾಯುತ್ತಿದೆ…",
    "hi-IN": "माइक की अनुमति का इंतज़ार…",
    "en-IN": "Waiting for microphone permission…",
  },
  noSpeech: {
    "kn-IN": "ಈ ಬ್ರೌಸರ್ ಧ್ವನಿಯನ್ನು ಗುರುತಿಸುವುದಿಲ್ಲ. ಕೆಳಗೆ ಬರೆಯಿರಿ ಅಥವಾ ಕೀಬೋರ್ಡ್ ಮೈಕ್ ಬಳಸಿ.",
    "hi-IN": "यह ब्राउज़र आवाज़ नहीं पहचानता। नीचे लिखें या कीबोर्ड का माइक इस्तेमाल करें।",
    "en-IN": "This browser can't recognise speech. Write below, or use your keyboard's mic.",
  },
  yourWords: { "kn-IN": "ನಿಮ್ಮ ಮಾತು", "hi-IN": "आपकी बात", "en-IN": "Your words" },
  placeholder: {
    "kn-IN": "ಏನು ಮುಗಿಯಿತು, ಏನು ಬೇಕು, ಏನು ಬಾಕಿ ಇದೆ, ಏನು ಸಮಸ್ಯೆ…",
    "hi-IN": "क्या पूरा हुआ, क्या चाहिए, क्या बाकी है, क्या समस्या है…",
    "en-IN": "What got done, what you need, what's left, what's wrong…",
  },
  example: { "kn-IN": "ಉದಾಹರಣೆ ತುಂಬಿ", "hi-IN": "उदाहरण भरें", "en-IN": "Fill an example" },
  clear: { "kn-IN": "ಅಳಿಸಿ", "hi-IN": "मिटाएँ", "en-IN": "Clear" },
  rackTitle: { "kn-IN": "ವಿಂಗಡಣೆ", "hi-IN": "छँटाई", "en-IN": "Sorted as you speak" },
  rackEmpty: {
    "kn-IN": "ನೀವು ಮಾತನಾಡಿದಂತೆ ಚೀಟಿಗಳು ಇಲ್ಲಿ ಬೀಳುತ್ತವೆ",
    "hi-IN": "आप बोलेंगे तो पर्चियाँ यहाँ गिरेंगी",
    "en-IN": "Slips drop in here as you speak",
  },
  dragHint: {
    "kn-IN": "ಚೀಟಿ ತಪ್ಪು ಡಬ್ಬಿಯಲ್ಲಿದ್ದರೆ ಎಳೆದು ಸರಿಯಾದ ಡಬ್ಬಿಗೆ ಹಾಕಿ, ಅಥವಾ ಒತ್ತಿ ಆರಿಸಿ.",
    "hi-IN": "पर्ची गलत खाने में हो तो खींचकर सही खाने में डालें, या दबाकर चुनें।",
    "en-IN": "Slip in the wrong box? Drag it across, or tap it to choose.",
  },
  moveTo: { "kn-IN": "ಎಲ್ಲಿಗೆ ಹಾಕಬೇಕು?", "hi-IN": "कहाँ डालें?", "en-IN": "Put it in…" },
  discard: { "kn-IN": "ತೆಗೆದುಹಾಕಿ", "hi-IN": "हटाएँ", "en-IN": "Leave it out" },
  photos: { "kn-IN": "ಫೋಟೋ", "hi-IN": "फ़ोटो", "en-IN": "Photos" },
  addPhoto: { "kn-IN": "ಫೋಟೋ ಸೇರಿಸಿ", "hi-IN": "फ़ोटो जोड़ें", "en-IN": "Add photo" },
  removePhoto: { "kn-IN": "ಫೋಟೋ ತೆಗೆಯಿರಿ", "hi-IN": "फ़ोटो हटाएँ", "en-IN": "Remove photo" },
  photoLimit: {
    "kn-IN": "ಒಂದು ವರದಿಗೆ {n} ಫೋಟೋ ಮಾತ್ರ.",
    "hi-IN": "एक अपडेट में सिर्फ़ {n} फ़ोटो।",
    "en-IN": "Up to {n} photos per update.",
  },
  photoFailed: {
    "kn-IN": "{n} ಫೋಟೋ ತೆರೆಯಲಾಗಲಿಲ್ಲ.",
    "hi-IN": "{n} फ़ोटो नहीं खुल सकी।",
    "en-IN": "{n} photo(s) couldn't be opened.",
  },
  hearIt: { "kn-IN": "ಕೇಳಿ", "hi-IN": "सुनें", "en-IN": "Hear it" },
  stopHearing: { "kn-IN": "ನಿಲ್ಲಿಸಿ", "hi-IN": "रोकें", "en-IN": "Stop" },
  noVoice: {
    "kn-IN": "ಈ ಫೋನ್‌ನಲ್ಲಿ ಕನ್ನಡ ಧ್ವನಿ ಇಲ್ಲ, ಆದ್ದರಿಂದ ಓದಿ ಹೇಳಲಾಗುವುದಿಲ್ಲ.",
    "hi-IN": "इस फ़ोन में हिंदी आवाज़ नहीं है, इसलिए पढ़कर नहीं सुना सकते।",
    "en-IN": "This device has no English voice to read it out.",
  },
  send: { "kn-IN": "ಕಳುಹಿಸಿ", "hi-IN": "भेजें", "en-IN": "Send" },
  sending: { "kn-IN": "ಕಳುಹಿಸುತ್ತಿದೆ…", "hi-IN": "भेज रहे हैं…", "en-IN": "Sending…" },
  sentStamp: { "kn-IN": "ಕಳುಹಿಸಲಾಗಿದೆ", "hi-IN": "भेज दिया", "en-IN": "Sent" },
  sentNote: {
    "kn-IN": "ಸೈಟ್ ರಿಜಿಸ್ಟರ್‌ಗೆ ಸೇರಿದೆ.",
    "hi-IN": "साइट रजिस्टर में दर्ज हो गया।",
    "en-IN": "It's in the site register.",
  },
  queuedNote: {
    "kn-IN": "ನೆಟ್‌ವರ್ಕ್ ಇಲ್ಲ. ಸಿಗ್ನಲ್ ಬಂದ ತಕ್ಷಣ ಕಳುಹಿಸುತ್ತೇವೆ.",
    "hi-IN": "नेटवर्क नहीं है। सिग्नल आते ही भेज देंगे।",
    "en-IN": "No signal. It will go as soon as you're back online.",
  },
  waiting: {
    "kn-IN": "{n} ಕಳುಹಿಸಲು ಬಾಕಿ",
    "hi-IN": "{n} भेजना बाकी",
    "en-IN": "{n} waiting to send",
  },
  earlier: {
    "kn-IN": "ನಿಮ್ಮ ಹಿಂದಿನ ವರದಿಗಳು",
    "hi-IN": "आपके पिछले अपडेट",
    "en-IN": "Your earlier updates",
  },
  noneYet: {
    "kn-IN": "ಇನ್ನೂ ಏನೂ ಕಳುಹಿಸಿಲ್ಲ.",
    "hi-IN": "अभी तक कुछ नहीं भेजा।",
    "en-IN": "Nothing sent yet.",
  },
  speakIn: { "kn-IN": "ಮಾತಿನ ಭಾಷೆ", "hi-IN": "बोलने की भाषा", "en-IN": "Speaking in" },
  micBlocked: {
    "kn-IN": "ಮೈಕ್ ಅನುಮತಿ ಇಲ್ಲ. ಬ್ರೌಸರ್ ಸೆಟ್ಟಿಂಗ್‌ನಲ್ಲಿ ಅನುಮತಿಸಿ, ಅಥವಾ ಕೆಳಗೆ ಬರೆಯಿರಿ.",
    "hi-IN": "माइक की अनुमति नहीं है। ब्राउज़र सेटिंग में अनुमति दें, या नीचे लिखें।",
    "en-IN": "The microphone is blocked. Allow it in browser settings, or write below.",
  },
  micMissing: {
    "kn-IN": "ಮೈಕ್ ಸಿಗಲಿಲ್ಲ. ಕೆಳಗೆ ಬರೆಯಿರಿ.",
    "hi-IN": "माइक नहीं मिला। नीचे लिखें।",
    "en-IN": "No microphone found. Write below instead.",
  },
  micBusy: {
    "kn-IN": "ಮೈಕ್ ಬೇರೆ ಆ್ಯಪ್‌ನಲ್ಲಿ ಬಳಕೆಯಲ್ಲಿದೆ.",
    "hi-IN": "माइक किसी और ऐप में चल रहा है।",
    "en-IN": "Another app is using the microphone.",
  },
  micInsecure: {
    "kn-IN": "ಮೈಕ್‌ಗೆ https ಪುಟ ಬೇಕು. ಕೀಬೋರ್ಡ್ ಮೈಕ್ ಬಳಸಿ ಅಥವಾ ಬರೆಯಿರಿ.",
    "hi-IN": "माइक के लिए https पेज चाहिए। कीबोर्ड का माइक इस्तेमाल करें या लिखें।",
    "en-IN": "The mic needs an https page. Use your keyboard's mic, or write below.",
  },
  speechNetwork: {
    "kn-IN": "ಧ್ವನಿ ಸೇವೆಗೆ ಸಂಪರ್ಕ ಸಿಗಲಿಲ್ಲ. ಕೆಳಗೆ ಬರೆಯಿರಿ.",
    "hi-IN": "आवाज़ सेवा से संपर्क नहीं हुआ। नीचे लिखें।",
    "en-IN": "Couldn't reach the speech service. Write below instead.",
  },
  speechStopped: {
    "kn-IN": "ಆಲಿಸುವುದು ನಿಂತಿತು. ಮತ್ತೆ ಒತ್ತಿ ಅಥವಾ ಬರೆಯಿರಿ.",
    "hi-IN": "सुनना रुक गया। फिर दबाएँ या लिखें।",
    "en-IN": "Listening stopped. Press again, or write below.",
  },
} as const satisfies Record<string, Record<UpdateLanguage, string>>;

export type StringKey = keyof typeof STRINGS;

export function t(
  key: StringKey,
  language: UpdateLanguage,
  values: Record<string, string | number> = {},
) {
  return STRINGS[key][language].replace(/\{(\w+)\}/gu, (_, name: string) =>
    String(values[name] ?? ""),
  );
}

export const CATEGORY_NAMES: Record<UpdateCategory | "unsorted", Record<UpdateLanguage, string>> = {
  completed: { "kn-IN": "ಮುಗಿದ ಕೆಲಸ", "hi-IN": "पूरा हुआ काम", "en-IN": "Done" },
  materials: { "kn-IN": "ಬೇಕಾದ ಸಾಮಗ್ರಿ", "hi-IN": "ज़रूरी सामान", "en-IN": "Materials needed" },
  pending: { "kn-IN": "ಬಾಕಿ ಕೆಲಸ", "hi-IN": "बाकी काम", "en-IN": "Still to do" },
  issues: { "kn-IN": "ಸಮಸ್ಯೆ", "hi-IN": "समस्या", "en-IN": "Problems" },
  unsorted: { "kn-IN": "ವಿಂಗಡಿಸಿಲ್ಲ", "hi-IN": "बिना छँटा", "en-IN": "Not sorted" },
};

export const STATUS_NAMES: Record<Exclude<ItemStatus, "open">, Record<UpdateLanguage, string>> = {
  ordered: { "kn-IN": "ಆರ್ಡರ್ ಆಗಿದೆ", "hi-IN": "ऑर्डर हो गया", "en-IN": "Ordered" },
  delivered: { "kn-IN": "ಬಂದಿದೆ", "hi-IN": "आ गया", "en-IN": "Received" },
  done: { "kn-IN": "ಮುಗಿದಿದೆ", "hi-IN": "हो गया", "en-IN": "Done" },
  resolved: { "kn-IN": "ಸರಿಯಾಗಿದೆ", "hi-IN": "ठीक हो गया", "en-IN": "Fixed" },
};

export const EXAMPLES: Record<UpdateLanguage, string> = {
  "kn-IN":
    "ಇಂದು ಎರಡು ಕೊಠಡಿಗಳ ಇಟ್ಟಿಗೆ ಕೆಲಸ ಮುಗಿಸಿದ್ದೇವೆ. ಇನ್ನೂ 15 ಸಿಮೆಂಟ್ ಚೀಲಗಳು ಬೇಕು. ವಿದ್ಯುತ್ ಕೆಲಸ ಬಾಕಿ ಇದೆ.",
  "hi-IN":
    "आज दो कमरों की ईंट का काम पूरा किया। 15 सीमेंट की बोरियां और चाहिए। बिजली का काम अभी बाकी है।",
  "en-IN":
    "Today we completed brickwork for two rooms. We need 15 more cement bags. Electrical work is still pending.",
};

const READBACK_INTRO: Record<UpdateLanguage, string> = {
  "kn-IN": "ನೀವು ಹೇಳಿದ್ದು ಹೀಗೆ ವಿಂಗಡಣೆಯಾಗಿದೆ.",
  "hi-IN": "आपकी बात ऐसे छाँटी गई है।",
  "en-IN": "Here is how your update was sorted.",
};

const READBACK_EMPTY: Record<UpdateLanguage, string> = {
  "kn-IN": "ಇನ್ನೂ ಏನೂ ಹೇಳಿಲ್ಲ.",
  "hi-IN": "अभी कुछ नहीं कहा गया।",
  "en-IN": "Nothing has been said yet.",
};

/** What the read-back button says aloud: each box's name, then what is in it. */
export function readbackScript(
  items: Pick<UpdateItem, "category" | "text">[],
  language: UpdateLanguage,
) {
  const filed = items.filter((item) => item.category);
  if (filed.length === 0) return READBACK_EMPTY[language];
  const parts = [READBACK_INTRO[language]];
  for (const category of ["completed", "materials", "pending", "issues"] as const) {
    const inBox = filed.filter((item) => item.category === category);
    if (inBox.length === 0) continue;
    parts.push(
      `${CATEGORY_NAMES[category][language]}: ${inBox.map((item) => item.text.replace(/[.।]+$/u, "")).join(". ")}.`,
    );
  }
  return parts.join(" ");
}
