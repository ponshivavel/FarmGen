import React, { createContext, useContext, useState, useEffect } from 'react';

export type Language = 'en' | 'ta';

export interface Translations {
  [key: string]: {
    en: string;
    ta: string;
  };
}

export const TRANSLATIONS: Translations = {
  // Brand & Navigation
  appName: { en: 'FarmGen', ta: 'பார்ம்ஜென்' },
  appTagline: { en: 'Smart Farming', ta: 'எளிய நவீன விவசாயம்' },
  dashboard: { en: 'Dashboard', ta: 'முகப்பு' },
  myFarm: { en: 'My Farm Map', ta: 'எனது பண்ணை வரைபடம்' },
  irrigation: { en: 'Irrigation Advice', ta: 'நீர்ப்பாசன ஆலோசனை' },
  fertilizer: { en: 'Fertilizer Advice', ta: 'உர ஆலோசனை' },
  fertilizerRecommendation: { en: 'Fertilizer Advice', ta: 'உர ஆலோசனை' },
  market: { en: 'Market Prices', ta: 'சந்தை விலைகள்' },
  marketIntelligence: { en: 'Market Prices', ta: 'சந்தை விலைகள்' },
  aiAdvisor: { en: 'Farm Assistant', ta: 'பண்ணை உதவியாளர்' },
  analytics: { en: 'Analytics', ta: 'பகுப்பாய்வு' },
  settings: { en: 'Settings', ta: 'அமைப்புகள்' },
  activeFarm: { en: 'Active Farm', ta: 'தற்போதைய பண்ணை' },
  switchFarm: { en: 'Switch Farm', ta: 'பண்ணை மாற்றுக' },
  buyerPortal: { en: 'Buyer Portal', ta: 'கொள்முதல் தளம்' },

  // Greetings & Header
  goodMorning: { en: 'Good Morning', ta: 'காலை வணக்கம்' },
  goodAfternoon: { en: 'Good Afternoon', ta: 'மதிய வணக்கம்' },
  goodEvening: { en: 'Good Evening', ta: 'மாலை வணக்கம்' },
  farmOverviewSubtitle: {
    en: 'Here is your farm overview and today\'s practical advice.',
    ta: 'உங்கள் பண்ணை நிலவரம் மற்றும் இன்றைய எளிய நடைமுறை ஆலோசனைகள்.',
  },
  farmAtAGlance: { en: 'Your farm at a glance', ta: 'உங்கள் பண்ணை நிலவரம் ஒரே பார்வையில்' },
  notifications: { en: 'Notifications', ta: 'அறிவிப்புகள்' },
  farmerProfile: { en: 'Farmer Profile', ta: 'விவசாயி விவரம்' },
  farmerName: { en: 'Farmer Name', ta: 'விவசாயி பெயர்' },
  farmerId: { en: 'Farmer ID', ta: 'அடையாள எண்' },
  language: { en: 'Language', ta: 'மொழி' },

  // Farm Summary Fields
  farmLabel: { en: 'Farm', ta: 'பண்ணை' },
  farmName: { en: 'Farm Name', ta: 'பண்ணை பெயர்' },
  farmBoundary: { en: 'Farm Boundary', ta: 'பண்ணை எல்லை' },
  cropLabel: { en: 'Crop', ta: 'பயிர்' },
  cropName: { en: 'Crop Name', ta: 'பயிர் பெயர்' },
  cropStatus: { en: 'Crop Status', ta: 'பயிர் நிலை' },
  areaLabel: { en: 'Farm Area', ta: 'பரப்பளவு' },
  irrigationMethodLabel: { en: 'Irrigation', ta: 'பாசன முறை' },
  preferences: { en: 'Preferences', ta: 'விருப்பங்கள்' },
  saveChanges: { en: 'Save Changes', ta: 'சேமிக்கவும்' },
  savedSuccessfully: { en: 'Saved successfully', ta: 'வெற்றிகரமாகச் சேமிக்கப்பட்டது' },
  statusLabel: { en: 'Status', ta: 'நிலை' },
  acres: { en: 'acres', ta: 'ஏக்கர்' },
  hectares: { en: 'hectares', ta: 'ஹெக்டேர்' },
  planted: { en: 'Growing', ta: 'பயிரிடப்பட்டுள்ளது' },
  notPlanted: { en: 'Fallow / Not Planted', ta: 'பயிரிடப்படவில்லை' },
  harvested: { en: 'Harvest Complete', ta: 'அறுவடை முடிந்தது' },

  // Clean Natural Messages
  cropGrowingWell: { en: 'Your crop is growing well.', ta: 'உங்கள் பயிர் நன்கு வளர்கிறது.' },
  rainExpectedTomorrow: {
    en: 'Rain is expected tomorrow. Check your irrigation schedule.',
    ta: 'நாளை மழை பெய்ய வாய்ப்புள்ளது. பாசன அட்டவணையை சரிபார்க்கவும்.',
  },
  fieldNeedsWater: { en: 'Your field may need water today.', ta: 'உங்கள் நிலத்திற்கு இன்று நீர் தேவைப்படலாம்.' },
  noCropAdded: { en: 'No crop has been added yet.', ta: 'பயிர் எதுவும் இன்னும் சேர்க்கப்படவில்லை.' },
  harvestCompleteMsg: { en: 'Your harvest is complete.', ta: 'அறுவடை முடிந்தது.' },
  addFarmDetails: {
    en: 'Add your farm details to get recommendations.',
    ta: 'பரிந்துரைகளைப் பெற உங்கள் பண்ணை விவரங்களைச் சேர்க்கவும்.',
  },

  // Farm Map & Water Zones
  farmMapTitle: { en: 'My Farm Map', ta: 'எனது பண்ணை வரைபடம்' },
  satelliteView: { en: 'Satellite', ta: 'செயற்கைக்கோள்' },
  mapView: { en: 'Map', ta: 'வரைபடம்' },
  boundaryLayer: { en: 'Boundary', ta: 'எல்லை' },
  zonesLayer: { en: 'Moisture Zones', ta: 'ஈரப்பத மண்டலங்கள்' },
  fitFarm: { en: 'Fit to Farm', ta: 'பண்ணையைக் காட்டு' },
  editBoundary: { en: 'Edit Boundary', ta: 'எல்லையை மாற்று' },
  fieldMoistureStatus: { en: 'Field Moisture Status', ta: 'நில ஈரப்பத நிலை' },
  waterPriority: { en: 'Field Moisture Status', ta: 'நில ஈரப்பத நிலை' },
  canopyMoisture: { en: 'Crop Moisture Indicator', ta: 'பயிர் ஈரப்பதம்' },
  cropHealthIndicator: { en: 'Crop Health Indicator', ta: 'பயிர் நலம்' },

  // Simple Status Labels
  statusGood: { en: 'Good', ta: 'நன்று' },
  statusNormal: { en: 'Normal', ta: 'சாதாரண நிலை' },
  statusNeedsAttention: { en: 'Needs Attention', ta: 'கவனிக்க வேண்டும்' },
  statusInsufficientData: { en: 'Insufficient Satellite Data', ta: 'செயற்கைக்கோள் தகவல் போதாது' },

  priorityHigh: { en: 'Needs Attention', ta: 'கவனிக்க வேண்டும்' },
  priorityMedium: { en: 'Moderate', ta: 'மிதமானது' },
  priorityMonitor: { en: 'Normal', ta: 'சாதாரண நிலை' },
  priorityLow: { en: 'Good', ta: 'நன்று' },
  waterStatusLow: { en: 'Needs Attention', ta: 'கவனிக்க வேண்டும்' },
  waterStatusAdequate: { en: 'Good', ta: 'போதுமானது' },
  waterStatusMoist: { en: 'Good (Moist)', ta: 'நன்று (ஈரப்பதம்)' },

  zoneInspectTitle: { en: 'Zone Information', ta: 'மண்டல விவரம்' },
  zoneRecommendation: { en: 'Advice', ta: 'ஆலோசனை' },
  inspectAndIrrigate: { en: 'Check this field area and irrigate if the topsoil is dry.', ta: 'மண் காய்ந்திருந்தால் இந்த பகுதியில் நீர் பாய்ச்சவும்.' },
  scientificNotice: {
    en: 'Satellite imagery provides a crop moisture indicator and does not measure exact soil moisture percentage.',
    ta: 'செயற்கைக்கோள் தரவு பயிரின் ஈரப்பதத்தைக் காட்டும் கருவியே; இது நேரடி மண் ஈரப்பதம் சதவீதம் அல்ல.',
  },

  // Farm Assistant
  aiAdvisorTitle: { en: 'Farm Assistant', ta: 'பண்ணை உதவியாளர்' },
  todayFarmAdvice: { en: "Today's Farm Advice", ta: 'இன்றைய பண்ணை ஆலோசனைகள்' },
  askAiPlaceholder: { en: 'Ask a question about your farm (e.g. watering, fertilizer, pests)...', ta: 'உங்கள் பண்ணை பற்றி கேளுங்கள் (நீர், உரம், பூச்சி)...' },
  askAiBtn: { en: 'Ask', ta: 'கேட்க' },
  openAiChat: { en: 'Open Farm Assistant', ta: 'பண்ணை உதவியாளரைத் திறக்கவும்' },
  adviceIrrigation: { en: 'Watering', ta: 'நீர்ப்பாசனம்' },
  adviceWeather: { en: 'Weather', ta: 'வானிலை' },
  adviceCrop: { en: 'Crop Health', ta: 'பயிர் நலம்' },
  adviceMarket: { en: 'Market Price', ta: 'சந்தை விலை' },
  assistantGreeting: { en: 'Hello! How can I help with your farm today?', ta: 'வணக்கம்! உங்கள் பண்ணை தொடர்பாக இன்று நான் எவ்வாறு உதவலாம்?' },

  // Weather Section
  todayWeather: { en: "Today's Weather", ta: 'இன்றைய வானிலை' },
  weatherForecast: { en: '7-Day Forecast', ta: '7 நாள் வானிலை' },
  temperature: { en: 'Temperature', ta: 'வெப்பநிலை' },
  rainProbability: { en: 'Rain Chance', ta: 'மழை வாய்ப்பு' },
  humidity: { en: 'Humidity', ta: 'ஈரப்பதம்' },
  wind: { en: 'Wind', ta: 'காற்று' },
  liveOpenMeteo: { en: 'Weather Service', ta: 'வானிலை சேவை' },
  today: { en: 'Today', ta: 'இன்று' },
  tomorrow: { en: 'Tomorrow', ta: 'நாளை' },
  upcomingDays: { en: 'Upcoming Days', ta: 'அடுத்த நாட்கள்' },

  // Quick Actions
  quickActions: { en: 'Quick Actions', ta: 'விரைவு வழிகள்' },
  checkIrrigation: { en: 'Watering Schedule', ta: 'பாசன நேரம்' },
  fertilizerRecAction: { en: 'Fertilizer Advice', ta: 'உர ஆலோசனை' },
  marketPriceAction: { en: 'Market Prices', ta: 'சந்தை விலைகள்' },
  askAiAction: { en: 'Ask Farm Assistant', ta: 'உதவியாளரிடம் கேட்க' },

  // Market & Selling Advice
  sellingAdvice: { en: 'Selling Advice', ta: 'விற்பனை ஆலோசனை' },
  priceIncreased: { en: 'Price increased', ta: 'விலை உயர்ந்துள்ளது' },
  priceDecreased: { en: 'Price decreased', ta: 'விலை குறைந்துள்ளது' },
  priceStable: { en: 'Price remained stable', ta: 'விலை நிலையாக உள்ளது' },

  // Help & Explanations
  pumpCapacityHelp: {
    en: 'Enter your pump capacity if you know it. This helps estimate watering time.',
    ta: 'தெரிந்தால் பம்பு திறனைப் பதிவு செய்யவும். இது பாசன நேரத்தைக் கணக்கிட உதவும்.',
  },
  calculationDetails: { en: 'Calculation Details', ta: 'கணக்கீட்டு விவரங்கள்' },
  moreDetails: { en: 'More Details', ta: 'கூடுதல் விவரங்கள்' },

  // Lifecycle alerts
  fallowAlertTitle: { en: 'Land Preparation & Fallow', ta: 'நிலம் தயார் செய்யும் நிலை' },
  fallowAlertDesc: {
    en: 'No active crop is currently planted. Review soil preparation in My Farm.',
    ta: 'தற்போது பயிர் எதுவும் நடப்படவில்லை. நிலத்தயாரிப்பு பணிகளை மேற்கொள்ளவும்.',
  },
  harvestedAlertTitle: { en: 'Harvest Concluded', ta: 'அறுவடை முடிந்தது' },
  harvestedAlertDesc: {
    en: 'Harvest is complete. Clear field residue and prepare for your next crop season.',
    ta: 'அறுவடை முடிந்தது. அடுத்த பயிருக்கான நிலத்தயாரிப்பு பணிகளை மேற்கொள்ளவும்.',
  },

  // Irrigation Plain-Language Labels
  irrigationActionToday: { en: "Today's Irrigation Advice", ta: 'இன்றைய பாசன ஆலோசனை' },
  waterRequired: { en: 'Water Required', ta: 'தேவையான நீர்' },
  runDripFor: { en: 'Estimated pump time', ta: 'பம்பு இயங்கும் நேரம்' },
  recommendedWindow: { en: 'Recommended time', ta: 'பரிந்துரைக்கப்படும் நேரம்' },
  irrigateAction: { en: 'Water Today', ta: 'இன்று பாசனம் செய்க' },
  rainSkipAction: { en: 'Pause for Rain', ta: 'மழை காரணமாக நிறுத்துக' },
  holdAction: { en: 'Hold / Adequate', ta: 'போதுமானது' },
  satelliteDataAvailable: { en: 'Satellite checked', ta: 'செயற்கைக்கோள் சரிபார்க்கப்பட்டது' },
  simulatedSatelliteData: { en: 'Demo satellite view', ta: 'மாதிரி செயற்கைக்கோள் பார்வை' },
  satelliteTemporarilyUnavailable: { en: 'Satellite information could not be checked.', ta: 'செயற்கைக்கோள் தகவலை தற்போது சரிபார்க்க முடியவில்லை.' },
  runtimeUnavailablePumpPrompt: { en: 'Enter pump capacity in Settings to see estimated pump time.', ta: 'பம்பு திறனைப் பதிவு செய்தால் இயங்கும் நேரத்தைக் காணலாம்.' },
};

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string) => string;
}

const LanguageContext = createContext<LanguageContextType>({
  language: 'en',
  setLanguage: () => {},
  t: (key) => key,
});

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem('farmgen_language');
      if (saved === 'ta' || saved === 'en') return saved;
    } catch {
      // ignore
    }
    return 'en';
  });

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    try {
      localStorage.setItem('farmgen_language', lang);
    } catch {
      // ignore
    }
  };

  const t = (key: string): string => {
    const item = TRANSLATIONS[key];
    if (!item) return key;
    return item[language] || item.en || key;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => useContext(LanguageContext);
