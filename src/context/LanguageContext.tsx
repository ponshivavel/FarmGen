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
  appTagline: { en: 'Smart Farming Decisions', ta: 'தகவல் மற்றும் AI வழி நவீன விவசாயம்' },
  dashboard: { en: 'Dashboard', ta: 'முகப்பு' },
  myFarm: { en: 'My Farm', ta: 'எனது பண்ணை' },
  irrigation: { en: 'Irrigation', ta: 'நீர்ப்பாசனம்' },
  fertilizer: { en: 'Fertilizer', ta: 'உரப் பரிந்துரை' },
  fertilizerRecommendation: { en: 'Fertilizer Recommendation', ta: 'உரப் பரிந்துரை' },
  market: { en: 'Market', ta: 'சந்தை நிலவரம்' },
  marketIntelligence: { en: 'Market Intelligence', ta: 'சந்தை நிலவரம்' },
  aiAdvisor: { en: 'AI Advisor', ta: 'AI ஆலோசகர்' },
  analytics: { en: 'Analytics', ta: 'பகுப்பாய்வு' },
  settings: { en: 'Settings', ta: 'அமைப்புகள்' },
  activeFarm: { en: 'Active Farm', ta: 'தற்போதைய பண்ணை' },
  switchFarm: { en: 'Switch Farm', ta: 'பண்ணை மாற்றுக' },

  // Greetings & Header
  goodMorning: { en: 'Good Morning, Farmer', ta: 'காலை வணக்கம், உழவரே' },
  goodAfternoon: { en: 'Good Afternoon, Farmer', ta: 'மதிய வணக்கம், உழவரே' },
  goodEvening: { en: 'Good Evening, Farmer', ta: 'மாலை வணக்கம், உழவரே' },
  farmOverviewSubtitle: {
    en: 'Here is your farm overview and today\'s recommended actions.',
    ta: 'உங்கள் பண்ணை மேலோட்டம் மற்றும் இன்றைய பரிந்துரைக்கப்பட்ட நடவடிக்கைகள்.',
  },
  farmAtAGlance: { en: 'Your farm at a glance', ta: 'உங்கள் பண்ணை நிலவரம் ஒரே பார்வையில்' },
  notifications: { en: 'Notifications', ta: 'அறிவிப்புகள்' },
  farmerProfile: { en: 'Farmer Profile', ta: 'விவசாயி சுயவிவரம்' },
  farmerName: { en: 'Farmer Name', ta: 'விவசாயி பெயர்' },
  farmerId: { en: 'Farmer ID', ta: 'விவசாயி அடையாள எண்' },
  language: { en: 'Language', ta: 'மொழி' },

  // Farm Summary Fields
  farmLabel: { en: 'Farm', ta: 'பண்ணை' },
  farmName: { en: 'Farm Name', ta: 'பண்ணை பெயர்' },
  farmBoundary: { en: 'Farm Boundary', ta: 'பண்ணை எல்லை' },
  cropLabel: { en: 'Crop', ta: 'பயிர்' },
  cropName: { en: 'Crop Name', ta: 'பயிர் பெயர்' },
  areaLabel: { en: 'Farm Area', ta: 'பரப்பளவு' },
  irrigationMethodLabel: { en: 'Irrigation', ta: 'பாசன முறை' },
  preferences: { en: 'Preferences', ta: 'விருப்பத்தேர்வுகள்' },
  saveChanges: { en: 'Save Changes', ta: 'மாற்றங்களைச் சேமிக்கவும்' },
  savedSuccessfully: { en: 'Saved successfully', ta: 'வெற்றிகரமாகச் சேமிக்கப்பட்டது' },
  statusLabel: { en: 'Status', ta: 'நிலை' },
  acres: { en: 'acres', ta: 'ஏக்கர்' },
  hectares: { en: 'hectares', ta: 'ஹெக்டேர்' },
  planted: { en: 'PLANTED', ta: 'பயிரிடப்பட்டது' },
  notPlanted: { en: 'NOT PLANTED', ta: 'பயிரிடப்படவில்லை' },
  harvested: { en: 'HARVESTED', ta: 'அறுவடை செய்யப்பட்டது' },

  // Farm Map
  farmMapTitle: { en: 'Farm Map & Irrigation Zones', ta: 'பண்ணை வரைபடம் மற்றும் பாசன மண்டலங்கள்' },
  satelliteView: { en: 'Satellite', ta: 'செயற்கைக்கோள்' },
  mapView: { en: 'Map', ta: 'வரைபடம்' },
  boundaryLayer: { en: 'Boundary', ta: 'எல்லை' },
  zonesLayer: { en: 'Zones', ta: 'மண்டலங்கள்' },
  fitFarm: { en: 'Fit Farm', ta: 'பண்ணையைக் காட்டு' },
  editBoundary: { en: 'Edit in My Farm', ta: 'பண்ணை எல்லையை மாற்று' },
  waterPriority: { en: 'Water / Irrigation Priority', ta: 'நீர் / பாசன முன்னுரிமை' },
  priorityHigh: { en: 'High', ta: 'அதிகம்' },
  priorityMedium: { en: 'Medium', ta: 'நடுத்தரம்' },
  priorityMonitor: { en: 'Monitor', ta: 'கண்காணிக்க' },
  priorityLow: { en: 'Low', ta: 'குறைவு' },
  waterStatusLow: { en: 'LOW', ta: 'குறைவு' },
  waterStatusAdequate: { en: 'ADEQUATE', ta: 'போதுமானது' },
  waterStatusMoist: { en: 'MOIST', ta: 'ஈரப்பதம்' },
  zoneInspectTitle: { en: 'Zone Inspection', ta: 'மண்டல விவரங்கள்' },
  zoneRecommendation: { en: 'Recommendation', ta: 'பரிந்துரை' },
  inspectAndIrrigate: { en: 'Inspect this zone and consider irrigation.', ta: 'இந்த மண்டலத்தை ஆய்வு செய்து பாசனம் செய்ய பரிசீலிக்கவும்.' },
  scientificNotice: {
    en: 'NDWI is a vegetation/canopy water-status indicator and is not a direct soil-moisture percentage.',
    ta: 'NDWI என்பது பயிர் இலைகளின் நீர்த்தன்மை காட்டி; இது நேரடி மண் ஈரப்பதம் சதவீதம் அல்ல.',
  },

  // AI Advisor Panel
  aiAdvisorTitle: { en: 'FarmGen AI Advisor', ta: 'பார்ம்ஜென் AI ஆலோசகர்' },
  todayFarmAdvice: { en: "Today's Farm Advice", ta: 'இன்றைய பண்ணை ஆலோசனைகள்' },
  askAiPlaceholder: { en: 'Ask FarmGen AI about your farm...', ta: 'உங்கள் பண்ணை பற்றி AI இடம் கேளுங்கள்...' },
  askAiBtn: { en: 'Ask AI', ta: 'கேட்கவும்' },
  openAiChat: { en: 'Open Full Advisor', ta: 'முழு ஆலோசகரைத் திறக்கவும்' },
  adviceIrrigation: { en: 'Irrigation', ta: 'நீர்ப்பாசனம்' },
  adviceWeather: { en: 'Weather', ta: 'வானிலை' },
  adviceCrop: { en: 'Crop Health', ta: 'பயிர் நலம்' },
  adviceMarket: { en: 'Market', ta: 'சந்தை' },

  // Weather Section
  todayWeather: { en: "Today's Weather", ta: 'இன்றைய வானிலை' },
  weatherForecast: { en: '7-Day Agro Forecast', ta: '7 நாள் வானிலை முன்னறிவிப்பு' },
  temperature: { en: 'Temperature', ta: 'வெப்பநிலை' },
  rainProbability: { en: 'Rain Probability', ta: 'மழை வாய்ப்பு' },
  humidity: { en: 'Humidity', ta: 'ஈரப்பதம்' },
  wind: { en: 'Wind', ta: 'காற்று' },
  liveOpenMeteo: { en: 'Live Open-Meteo', ta: 'நேரலை ஓபன்-மீட்டியோ' },
  today: { en: 'Today', ta: 'இன்று' },
  tomorrow: { en: 'Tomorrow', ta: 'நாளை' },
  upcomingDays: { en: 'Upcoming Days', ta: 'அடுத்த நாட்கள்' },

  // Quick Actions
  quickActions: { en: 'Quick Actions', ta: 'விரைவு நடவடிக்கைகள்' },
  checkIrrigation: { en: 'Check Irrigation', ta: 'பாசனத்தை சரிபார்க்கவும்' },
  fertilizerRecAction: { en: 'Fertilizer Recommendation', ta: 'உரப் பரிந்துரை' },
  marketPriceAction: { en: 'Market Price', ta: 'சந்தை நிலவரம்' },
  askAiAction: { en: 'Ask AI Advisor', ta: 'AI ஆலோசகரிடம் கேட்க' },

  // Data Sources & Status
  dataSources: { en: 'Data Sources', ta: 'தரவு ஆதாரங்கள்' },
  viewSources: { en: 'View Sources & Provenance', ta: 'தரவு மூல விவரங்கள்' },
  liveSentinel2: { en: 'Real Sentinel-2', ta: 'உண்மையான சென்டினல்-2' },
  liveWeather: { en: 'Live Open-Meteo', ta: 'நேரலை ஓபன்-மீட்டியோ' },
  liveMarket: { en: 'Mandi APMC', ta: 'மண்டி நேரலை' },
  aiEngine: { en: 'Gemini AI / Rules', ta: 'ஜெமினி AI / விதிகள்' },
  demoData: { en: 'Demo Mode', ta: 'மாதிரி முறைமை' },
  satelliteOffline: { en: 'Satellite Offline', ta: 'செயற்கைக்கோள் இணைப்பில்லை' },

  // Lifecycle alerts
  fallowAlertTitle: { en: 'Field Fallow / Pre-Planting Operations', ta: 'நிலம் தயார் செய்யும் நிலை' },
  fallowAlertDesc: {
    en: 'No active crop planted. Irrigation and active chemical fertilizer calculations are paused. Review soil preparation and seed selections in My Farm.',
    ta: 'தற்போது பயிர் எதுவும் நடப்படவில்லை. பாசனம் மற்றும் உரப் பரிந்துரைகள் இடைநிறுத்தப்பட்டுள்ளன.',
  },
  harvestedAlertTitle: { en: 'Post-Harvest Field Operations', ta: 'அறுவடைக்கு பிந்தைய களப்பணிகள்' },
  harvestedAlertDesc: {
    en: 'Harvest has concluded. Active irrigation and fertilizer calculations are paused. Incorporate crop residues and prepare for the next rotation cycle.',
    ta: 'அறுவடை முடிந்தது. அடுத்த பயிர் சுழற்சிக்கான நிலத்தயாரிப்பு பணிகளை மேற்கொள்ளவும்.',
  },

  // Irrigation Plain-Language Labels
  irrigationActionToday: { en: "Today's Irrigation Action", ta: 'இன்றைய பாசன நடவடிக்கை' },
  evapotranspiration: { en: 'Evapotranspiration', ta: 'ஆவியாதல் (ET₀)' },
  cropWaterNeed: { en: 'Crop Water Need', ta: 'பயிர் நீர்த் தேவை (ETc)' },
  weatherOrRain: { en: 'Weather & Rain', ta: 'வானிலை & மழை' },
  effectiveRain: { en: 'Effective Rain', ta: 'பயன்படும் மழை' },
  recommendationCol: { en: 'Recommendation', ta: 'பரிந்துரை' },
  runDripFor: { en: 'Run drip for', ta: 'சொட்டுநீர் பாசன நேரம்' },
  recommendedWindow: { en: 'Recommended window', ta: 'பரிந்துரைக்கப்படும் நேரம்' },
  waterRequired: { en: 'Water Quantity', ta: 'தேவையான நீர் அளவு' },
  irrigateAction: { en: 'Irrigate', ta: 'பாசனம் செய்க' },
  rainSkipAction: { en: 'Rain Skip', ta: 'மழை காரணமாக நிறுத்துக' },
  satelliteDataAvailable: { en: 'Satellite data available', ta: 'செயற்கைக்கோள் தரவு உள்ளது' },
  simulatedSatelliteData: { en: 'Simulated satellite data', ta: 'மாதிரி செயற்கைக்கோள் தரவு' },
  satelliteTemporarilyUnavailable: { en: 'Satellite insights are temporarily unavailable.', ta: 'செயற்கைக்கோள் விவரங்கள் தற்காலிகமாக கிடைக்கவில்லை.' },
  runtimeUnavailablePumpPrompt: { en: 'Runtime cannot be calculated until pump flow information is configured.', ta: 'பம்பு நீர் வெளியேற்ற அளவு பதிவு செய்த பின்னரே இயங்கும் நேரத்தைக் கணக்கிட முடியும்.' },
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
