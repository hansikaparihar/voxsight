export type AppLanguage = 'en' | 'hi';

export interface TranslationStrings {
  appTagline: string;
  skipToMain: string;
  navHome: string;
  navEveryday: string;
  navReading: string;
  navShopping: string;
  navClothing: string;
  navCurrency: string;
  navPreferences: string;
  navSettings: string;
  navAccount: string;
  welcomeNamed: (name: string) => string;
  welcomeUnnamed: string;
  dashboardSubtitle: string;
  cameraOffHeading: string;
  cameraOffBody: string;
  startCamera: string;
  stopCamera: string;
  uploadPhoto: string;
  analyzePhoto: string;
  captureAndAnalyze: string;
  scanBarcode: string;
  tapToSpeak: string;
  listening: string;
  repeatAudio: string;
  pauseAudio: string;
  resumeAudio: string;
  stopAudio: string;
  languageLabel: string;
  onboardingCta: string;
  assistantStatusLabel: string;
  recentScansHeading: string;
  savedProductsHeading: string;
  shoppingListHeading: string;
  followUpPlaceholder: string;
  followUpHeading: string;
  honestyNotice: string;
}

const EN: TranslationStrings = {
  appTagline: 'Audio-first visual assistant',
  skipToMain: 'Skip to main content',
  navHome: 'Home',
  navEveryday: 'Everyday',
  navReading: 'Reading',
  navShopping: 'Smart Shopping',
  navClothing: 'Clothing & Colours',
  navCurrency: 'Currency (INR)',
  navPreferences: 'Preferences',
  navSettings: 'Settings',
  navAccount: 'Account',
  welcomeNamed: (name: string) => `Welcome back, ${name}`,
  welcomeUnnamed: 'Welcome to VOXSIGHT',
  dashboardSubtitle:
    'VOXSIGHT adapts to your voice, language, and reading preferences. Ask what is in front of you or follow up about the latest image.',
  cameraOffHeading: 'Camera preview is off',
  cameraOffBody:
    'Start your device camera or upload a photo. Images are analysed on demand and are not saved by default.',
  startCamera: 'Start Camera',
  stopCamera: 'Stop Camera',
  uploadPhoto: 'Upload Photo',
  analyzePhoto: 'Analyze Photo',
  captureAndAnalyze: 'Capture & Analyze',
  scanBarcode: 'Scan Barcode / QR',
  tapToSpeak: 'Tap to Speak',
  listening: 'Listening',
  repeatAudio: 'Repeat',
  pauseAudio: 'Pause',
  resumeAudio: 'Resume',
  stopAudio: 'Stop',
  languageLabel: 'Language',
  onboardingCta: 'Personalise VOXSIGHT',
  assistantStatusLabel: 'Assistant status',
  recentScansHeading: 'Recent scan history',
  savedProductsHeading: 'Saved favourite products',
  shoppingListHeading: 'Shopping list',
  followUpPlaceholder: 'Ask a follow-up question about this image...',
  followUpHeading: 'Ask about this image',
  honestyNotice:
    'Standard camera photos cannot reliably measure distance, provide continuous navigation, or guarantee real-time obstacle avoidance.',
};

const HI: TranslationStrings = {
  appTagline: 'ऑडियो-आधारित विज़ुअल सहायक',
  skipToMain: 'मुख्य सामग्री पर जाएं',
  navHome: 'होम',
  navEveryday: 'दैनिक सहायक',
  navReading: 'रीडिंग सहायक',
  navShopping: 'स्मार्ट शॉपिंग',
  navClothing: 'कपड़े और रंग',
  navCurrency: 'मुद्रा (INR)',
  navPreferences: 'प्राथमिकताएं',
  navSettings: 'सेटिंग्स',
  navAccount: 'खाता',
  welcomeNamed: (name: string) => `नमस्ते, ${name}`,
  welcomeUnnamed: 'VOXSIGHT में आपका स्वागत है',
  dashboardSubtitle:
    'VOXSIGHT आपकी आवाज़, भाषा और पढ़ने की पसंद के अनुसार ढलता है। अपने सामने क्या है पूछें या पिछली तस्वीर पर आगे सवाल करें।',
  cameraOffHeading: 'कैमरा प्रीव्यू बंद है',
  cameraOffBody:
    'लाइव कैप्चर के लिए कैमरा शुरू करें या फ़ोटो अपलोड करें। कैमरे की तस्वीरें डिफ़ॉल्ट रूप से सहेजी नहीं जातीं।',
  startCamera: 'कैमरा शुरू करें',
  stopCamera: 'कैमरा बंद करें',
  uploadPhoto: 'फ़ोटो अपलोड करें',
  analyzePhoto: 'फ़ोटो जांचें',
  captureAndAnalyze: 'कैप्चर और जांचें',
  scanBarcode: 'बारकोड / QR स्कैन',
  tapToSpeak: 'बोलने के लिए दबाएं',
  listening: 'सुन रहा है',
  repeatAudio: 'दोहराएं',
  pauseAudio: 'रोकें',
  resumeAudio: 'जारी रखें',
  stopAudio: 'बंद करें',
  languageLabel: 'भाषा',
  onboardingCta: 'VOXSIGHT को व्यक्तिगत बनाएं',
  assistantStatusLabel: 'सहायक स्थिति',
  recentScansHeading: 'हालिया स्कैन इतिहास',
  savedProductsHeading: 'पसंदीदा उत्पाद',
  shoppingListHeading: 'खरीदारी सूची',
  followUpPlaceholder: 'इस तस्वीर के बारे में अगला सवाल पूछें...',
  followUpHeading: 'इस तस्वीर पर सवाल पूछें',
  honestyNotice:
    'सामान्य कैमरा फ़ोटो से सटीक दूरी मापना, लगातार नेविगेशन या रीयल-टाइम बाधा से बचाव संभव नहीं है।',
};

export function getStrings(lang: AppLanguage): TranslationStrings {
  return lang === 'hi' ? HI : EN;
}

export function speechLocaleFor(lang: AppLanguage): string {
  return lang === 'hi' ? 'hi-IN' : 'en-US';
}
