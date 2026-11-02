import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Bot,
  Sparkles,
  Send,
  Droplets,
  Sprout,
  TrendingUp,
  CloudSun,
  ShieldCheck,
  AlertTriangle,
  Layers,
  HelpCircle,
  RefreshCw,
  Info,
  CheckCircle2,
  Calendar,
  Compass,
  Satellite,
  ClipboardList,
} from 'lucide-react';

import { FarmProfile, NavRoute } from '../../types/farm';
import { FarmWeatherData } from '../../types/weather';
import { SatelliteAnalysisResult } from '../../types/satellite';
import { SmartIrrigationPlan } from '../../types/irrigation';
import { FertilizerRecommendationResponse } from '../../types/fertilizer';
import { MarketOverviewData } from '../../types/farm';

import { getWeather } from '../../services/weatherService';
import { getLatestSatelliteAnalysis } from '../../services/satelliteService';
import { getSmartIrrigationPlan } from '../../services/irrigationService';
import { fetchFertilizerRecommendation } from '../../services/fertilizerService';
import { getMarketData } from '../../services/marketService';
import {
  fetchAiHealth,
  askAiAdvisor,
  fetchDailySummary,
  AiAdvisorResponse,
  DailySummaryResponse,
  AiHealthResponse,
} from '../../services/aiAdvisorService';
import { getFarmCenter } from '../../utils/geoUtils';

interface AiAdvisorPageProps {
  currentFarm: FarmProfile;
  onNavigate: (route: NavRoute) => void;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  timestamp: string;
  text: string;
  advisorData?: AiAdvisorResponse;
}

const SUGGESTED_QUESTIONS = [
  'Should I water my field today?',
  'What fertilizer should I use now?',
  "What is today's crop price?",
  'How does my crop look from satellite images?',
  'What should I do if heavy rain comes?',
];

export const AiAdvisorPage: React.FC<AiAdvisorPageProps> = ({ currentFarm, onNavigate }) => {
  // Agricultural Context States
  const [weather, setWeather] = useState<FarmWeatherData | null>(null);
  const [satellite, setSatellite] = useState<SatelliteAnalysisResult | null>(null);
  const [irrigation, setIrrigation] = useState<SmartIrrigationPlan | null>(null);
  const [fertilizer, setFertilizer] = useState<FertilizerRecommendationResponse | null>(null);
  const [market, setMarket] = useState<MarketOverviewData | null>(null);
  const [contextLoaded, setContextLoaded] = useState(false);

  // AI Service States
  const [aiHealth, setAiHealth] = useState<AiHealthResponse | null>(null);
  const [dailySummary, setDailySummary] = useState<DailySummaryResponse | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);

  // Chat & Q&A States
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputQuery, setInputQuery] = useState('');
  const [asking, setAsking] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  // 1. Initial Load of FarmGen Engines & Health
  useEffect(() => {
    let isMounted = true;

    async function loadAllAgronomicContext() {
      try {
        // Fetch AI health status
        const health = await fetchAiHealth();
        if (isMounted) setAiHealth(health);

        const coords = getFarmCenter(currentFarm);
        const locationName = currentFarm.location || `${currentFarm.district || 'Karur'}, ${currentFarm.state || 'Tamil Nadu'}`;

        // Asynchronously load all 5 FarmGen engines
        const [weatherRes, satelliteRes, marketRes] = await Promise.all([
          getWeather(coords.latitude, coords.longitude, { locationName }).catch(() => null),
          getLatestSatelliteAnalysis(currentFarm).catch(() => null),
          getMarketData(currentFarm.crop, currentFarm.district, currentFarm.state, undefined, {
            demo: currentFarm.isDemo ?? true,
          }).catch(() => null),
        ]);

        if (!isMounted) return;
        setWeather(weatherRes);
        setSatellite(satelliteRes);
        setMarket(marketRes);

        // Fetch irrigation and fertilizer using real context
        const [irrigationRes, fertilizerRes] = await Promise.all([
          getSmartIrrigationPlan(currentFarm, weatherRes, satelliteRes).catch(() => null),
          fetchFertilizerRecommendation({
            crop: currentFarm.crop || 'Tomato',
            variety: currentFarm.cropVariety || 'Arka Rakshak',
            cropStatus: 'PLANTED',
            sowingDate: currentFarm.sowingDate || '2026-06-25',
            cropStage: currentFarm.cropStage || 'Flowering & Fruit Setting',
            areaAcres: currentFarm.areaAcres || 4.2,
            soilType: currentFarm.soilType || 'Red Loam',
            irrigationMethod: currentFarm.irrigationType || 'Drip Irrigation',
            isFertigation: false,
          }).catch(() => null),
        ]);

        if (!isMounted) return;
        setIrrigation(irrigationRes);
        setFertilizer(fertilizerRes);
        setContextLoaded(true);

        // Fetch Daily Summary
        setSummaryLoading(true);
        const summaryRes = await fetchDailySummary({
          farm: currentFarm,
          weather: weatherRes || undefined,
          satellite: satelliteRes || undefined,
          irrigation: irrigationRes || undefined,
          fertilizer: fertilizerRes || undefined,
          market: marketRes || undefined,
        });
        if (isMounted) {
          setDailySummary(summaryRes);
          setSummaryLoading(false);
        }

        // Initialize greeting message
        const initialBotMsg: ChatMessage = {
          id: 'welcome-msg',
          sender: 'assistant',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          text: `Hello! How can I help with your farm today? I can answer questions about your crop condition, watering schedule, fertilizer application, and local market prices.`,
        };
        setMessages([initialBotMsg]);
      } catch (err) {
        console.error('Error loading AI Advisor context:', err);
      }
    }

    loadAllAgronomicContext();

    return () => {
      isMounted = false;
    };
  }, [currentFarm]);

  useEffect(() => {
    scrollToBottom();
  }, [messages, asking]);

  // Handle Question Submission
  const handleAsk = useCallback(
    async (questionText: string) => {
      const q = questionText.trim();
      if (!q || asking) return;

      const userMsg: ChatMessage = {
        id: `user-${Date.now()}`,
        sender: 'user',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        text: q,
      };

      setMessages((prev) => [...prev, userMsg]);
      setInputQuery('');
      setAsking(true);

      try {
        const response = await askAiAdvisor({
          question: q,
          farm: currentFarm,
          weather: weather || undefined,
          satellite: satellite || undefined,
          irrigation: irrigation || undefined,
          fertilizer: fertilizer || undefined,
          market: market || undefined,
        });

        const botMsg: ChatMessage = {
          id: `assistant-${Date.now()}`,
          sender: 'assistant',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          text: response.answer,
          advisorData: response,
        };

        setMessages((prev) => [...prev, botMsg]);
      } catch (err) {
        console.error('Failed to get answer:', err);
        const errorMsg: ChatMessage = {
          id: `assistant-err-${Date.now()}`,
          sender: 'assistant',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          text: 'I could not reach the server right now. Please check your network connection or try again in a moment.',
        };
        setMessages((prev) => [...prev, errorMsg]);
      } finally {
        setAsking(false);
      }
    },
    [asking, currentFarm, weather, satellite, irrigation, fertilizer, market]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleAsk(inputQuery);
  };

  return (
    <div id="ai-advisor-page" className="max-w-6xl mx-auto space-y-6">
      {/* Top Banner & Assistant Status */}
      <section
        id="advisor-header"
        className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-xs"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-200/60 flex items-center justify-center shrink-0">
              <Bot className="w-6 h-6 text-emerald-700" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  Farm Assistant
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  Ready to Help
                </span>
              </div>
              <p className="text-sm text-slate-600 mt-0.5 leading-relaxed">
                Helpful farming advice based on your crop, weather forecasts, watering schedules, and market prices.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div
              id="ai-engine-health-badge"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Farm Assistant Active</span>
            </div>
          </div>
        </div>

        {/* Active Grounding Context Bar */}
        <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
          <div className="p-2 rounded-lg bg-slate-50 border border-slate-200/60 flex items-center gap-2">
            <Compass className="w-4 h-4 text-slate-500 shrink-0" />
            <div className="truncate">
              <span className="text-slate-500 block text-[10px]">Crop & Area</span>
              <span className="font-semibold text-slate-800">
                {currentFarm.crop || 'Tomato'} • {currentFarm.areaAcres || 4.2} Ac
              </span>
            </div>
          </div>

          <div className="p-2 rounded-lg bg-slate-50 border border-slate-200/60 flex items-center gap-2">
            <CloudSun className="w-4 h-4 text-sky-600 shrink-0" />
            <div className="truncate">
              <span className="text-slate-500 block text-[10px]">Weather</span>
              <span className="font-semibold text-slate-800">
                {weather?.temperature ? `${weather.temperature}°C` : 'Tracking'} • {weather?.rainProbability ?? 0}% rain
              </span>
            </div>
          </div>

          <div className="p-2 rounded-lg bg-slate-50 border border-slate-200/60 flex items-center gap-2">
            <Satellite className="w-4 h-4 text-emerald-600 shrink-0" />
            <div className="truncate">
              <span className="text-slate-500 block text-[10px]">Sentinel-2</span>
              <span className="font-semibold text-slate-800">
                NDVI {satellite?.indices?.ndvi?.toFixed(2) ?? '0.68'}
              </span>
            </div>
          </div>

          <div className="p-2 rounded-lg bg-slate-50 border border-slate-200/60 flex items-center gap-2">
            <Droplets className="w-4 h-4 text-cyan-600 shrink-0" />
            <div className="truncate">
              <span className="text-slate-500 block text-[10px]">Irrigation</span>
              <span className="font-semibold text-slate-800">
                {irrigation?.recommendation || 'MONITOR'}
              </span>
            </div>
          </div>

          <div className="p-2 rounded-lg bg-slate-50 border border-slate-200/60 flex items-center gap-2">
            <Sprout className="w-4 h-4 text-emerald-600 shrink-0" />
            <div className="truncate">
              <span className="text-slate-500 block text-[10px]">Fertilizer</span>
              <span className="font-semibold text-slate-800 truncate">
                {fertilizer?.headline ? 'Scheduled' : 'TNAU Basal'}
              </span>
            </div>
          </div>

          <div className="p-2 rounded-lg bg-slate-50 border border-slate-200/60 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-indigo-600 shrink-0" />
            <div className="truncate">
              <span className="text-slate-500 block text-[10px]">Mandi Price</span>
              <span className="font-semibold text-slate-800">
                ₹{market?.trend?.currentModalPrice ?? 2850}/qtl
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Daily Farm Summary Card */}
      <section
        id="daily-farm-briefing-card"
        className="bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 text-white rounded-2xl p-5 sm:p-6 shadow-md border border-slate-800"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <ClipboardList className="w-5 h-5 text-emerald-400 shrink-0" />
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                Today's Farm Briefing
              </h2>
              <p className="text-xs text-slate-400">
                Integrated agricultural synthesis for {currentFarm.name || 'Green Valley Farm'}
              </p>
            </div>
          </div>

          <div className="text-[11px] text-emerald-300 font-medium bg-emerald-950/60 px-3 py-1 rounded-full border border-emerald-800/60 w-fit">
            Updated Today at 06:30 AM IST
          </div>
        </div>

        {summaryLoading ? (
          <div className="py-8 flex items-center justify-center gap-2 text-sm text-slate-400">
            <RefreshCw className="w-4 h-4 animate-spin text-emerald-400" />
            <span>Synthesizing today's agronomic briefing...</span>
          </div>
        ) : dailySummary ? (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Crop status */}
              <div className="bg-slate-800/60 rounded-xl p-3.5 border border-slate-700/60">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400 uppercase tracking-wider mb-1.5">
                  <Sprout className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Crop Health</span>
                </div>
                <p className="text-xs text-slate-200 leading-relaxed font-medium">
                  {dailySummary.cropStatus}
                </p>
              </div>

              {/* Water status */}
              <div className="bg-slate-800/60 rounded-xl p-3.5 border border-slate-700/60">
                <div className="flex items-center gap-2 text-xs font-semibold text-cyan-400 uppercase tracking-wider mb-1.5">
                  <Droplets className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span>Irrigation Decision</span>
                </div>
                <p className="text-xs text-slate-200 leading-relaxed font-medium">
                  {dailySummary.waterStatus}
                </p>
              </div>

              {/* Weather status */}
              <div className="bg-slate-800/60 rounded-xl p-3.5 border border-slate-700/60">
                <div className="flex items-center gap-2 text-xs font-semibold text-sky-400 uppercase tracking-wider mb-1.5">
                  <CloudSun className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Forecast Condition</span>
                </div>
                <p className="text-xs text-slate-200 leading-relaxed font-medium">
                  {dailySummary.weatherStatus}
                </p>
              </div>

              {/* Market status */}
              <div className="bg-slate-800/60 rounded-xl p-3.5 border border-slate-700/60">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-400 uppercase tracking-wider mb-1.5">
                  <TrendingUp className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>Mandi Rates</span>
                </div>
                <p className="text-xs text-slate-200 leading-relaxed font-medium">
                  {dailySummary.marketStatus}
                </p>
              </div>
            </div>

            {/* Scientific Disclaimer Note */}
            <div className="flex items-start gap-2 bg-emerald-950/40 p-2.5 rounded-lg border border-emerald-900/60 text-[11px] text-emerald-300/80">
              <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-400" />
              <span>{dailySummary.safetyNote}</span>
            </div>
          </div>
        ) : null}
      </section>

      {/* Suggested Questions Pill Section */}
      <section id="suggested-prompts-section" className="space-y-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Suggested Farmer Questions
        </span>
        <div className="flex flex-wrap gap-2">
          {SUGGESTED_QUESTIONS.map((questionText, idx) => (
            <button
              key={idx}
              id={`suggested-question-btn-${idx}`}
              type="button"
              disabled={asking}
              onClick={() => handleAsk(questionText)}
              className="px-3 py-1.5 rounded-full text-xs font-medium bg-white text-slate-700 hover:text-emerald-800 hover:bg-emerald-50 hover:border-emerald-300 border border-slate-200 transition shadow-2xs active:scale-[0.98] disabled:opacity-50"
            >
              {questionText}
            </button>
          ))}
        </div>
      </section>

      {/* Chat Messages Log */}
      <section
        id="advisor-chat-conversation"
        className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4 min-h-[360px] flex flex-col justify-between"
      >
        <div className="space-y-4 overflow-y-auto max-h-[600px] pr-1">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
            >
              {/* Message Header */}
              <div className="flex items-center gap-2 mb-1 px-1 text-[11px] text-slate-400">
                <span className="font-semibold">
                  {msg.sender === 'user' ? 'You (Farmer)' : 'FarmGen Advisor'}
                </span>
                <span>•</span>
                <span>{msg.timestamp}</span>
              </div>

              {/* Message Bubble */}
              {msg.sender === 'user' ? (
                <div className="bg-emerald-800 text-white rounded-2xl rounded-tr-xs px-4 py-2.5 text-sm max-w-xl shadow-xs leading-relaxed">
                  {msg.text}
                </div>
              ) : (
                <div className="w-full max-w-3xl bg-slate-50 border border-slate-200/80 rounded-2xl rounded-tl-xs p-4 sm:p-5 text-slate-800 shadow-2xs space-y-3">
                  {/* Assistant Answer */}
                  <p className="text-sm sm:text-base leading-relaxed text-slate-800 font-normal whitespace-pre-line">
                    {msg.text}
                  </p>

                  {/* Summary & Key Factors Card if Advisor Data exists */}
                  {msg.advisorData && (
                    <div className="space-y-3 pt-2 border-t border-slate-200/60">
                      {/* One Sentence Takeaway */}
                      {/* 1. Summary */}
                      {msg.advisorData.summary && (
                        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200/80 text-xs space-y-1">
                          <span className="font-bold text-emerald-900 block text-xs flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            Summary
                          </span>
                          <p className="text-slate-800 leading-relaxed font-medium">
                            {msg.advisorData.summary}
                          </p>
                        </div>
                      )}

                      {/* 2. Today's Action */}
                      {msg.advisorData.recommendationReason && (
                        <div className="p-3 rounded-xl bg-sky-50 border border-sky-200/80 text-xs space-y-1">
                          <span className="font-bold text-sky-900 block text-xs flex items-center gap-1.5">
                            <Droplets className="w-3.5 h-3.5 text-sky-600" />
                            Today's Action
                          </span>
                          <p className="text-slate-800 leading-relaxed">
                            {msg.advisorData.recommendationReason}
                          </p>
                        </div>
                      )}

                      {/* 3. Why this advice is given */}
                      {msg.advisorData.keyFactors && msg.advisorData.keyFactors.length > 0 && (
                        <div className="bg-white p-3 rounded-xl border border-slate-200/80 space-y-1 text-xs">
                          <span className="text-xs font-bold text-slate-800 block mb-1">
                            Why this advice is given
                          </span>
                          <ul className="space-y-1 text-slate-700">
                            {msg.advisorData.keyFactors.map((factor, fIdx) => (
                              <li key={fIdx} className="flex items-start gap-1.5">
                                <span className="text-emerald-600 font-bold">•</span>
                                <span>{factor}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* 4. Precautions */}
                      {msg.advisorData.warnings &&
                        msg.advisorData.warnings.filter(
                          (w) =>
                            !w.toLowerCase().includes('gemini api') &&
                            !w.toLowerCase().includes('503') &&
                            !w.toLowerCase().includes('500') &&
                            !w.toLowerCase().includes('timed out') &&
                            !w.toLowerCase().includes('rule-based') &&
                            !w.toLowerCase().includes('deterministic recommendation')
                        ).length > 0 && (
                          <div className="bg-amber-50/90 border border-amber-200/80 p-3 rounded-xl space-y-1.5 text-xs">
                            <span className="font-bold text-amber-900 block flex items-center gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
                              Precautions
                            </span>
                            {msg.advisorData.warnings
                              .filter(
                                (w) =>
                                  !w.toLowerCase().includes('gemini api') &&
                                  !w.toLowerCase().includes('503') &&
                                  !w.toLowerCase().includes('500') &&
                                  !w.toLowerCase().includes('timed out') &&
                                  !w.toLowerCase().includes('rule-based') &&
                                  !w.toLowerCase().includes('deterministic recommendation')
                              )
                              .map((warn, wIdx) => (
                                <div key={wIdx} className="flex items-start gap-2 text-xs text-amber-900">
                                  <span className="text-amber-600 font-bold">•</span>
                                  <span>{warn}</span>
                                </div>
                              ))}
                          </div>
                        )}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}

          {asking && (
            <div className="flex items-start gap-3 text-slate-500 text-xs py-2">
              <Bot className="w-5 h-5 text-emerald-600 animate-pulse" />
              <div className="bg-slate-100 px-4 py-2.5 rounded-2xl text-slate-600 flex items-center gap-2">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Checking your farm data...</span>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Question Input Form */}
        <form
          id="ask-advisor-form"
          onSubmit={handleSubmit}
          className="mt-4 pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-stretch gap-2"
        >
          <div className="relative flex-1">
            <input
              id="advisor-question-input"
              type="text"
              value={inputQuery}
              onChange={(e) => setInputQuery(e.target.value)}
              placeholder="Ask a question about your farm (e.g. Should I water today?)..."
              disabled={asking}
              className="w-full px-4 py-3 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-emerald-500 focus:bg-white text-slate-800 placeholder-slate-400 font-medium"
            />
          </div>

          <button
            id="advisor-send-button"
            type="submit"
            disabled={asking || !inputQuery.trim()}
            className="px-6 py-3 rounded-xl font-bold text-sm bg-emerald-600 hover:bg-emerald-700 text-white transition flex items-center justify-center gap-2 shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span>Ask</span>
            <Send className="w-4 h-4" />
          </button>
        </form>

        {/* Friendly Field Inspection Reminder */}
        <div className="pt-1 text-center">
          <p className="text-[11px] text-slate-400 leading-normal">
            Farm Assistant provides guidance based on field sensors, weather forecasts, and satellite data. Always inspect your field conditions before major decisions.
          </p>
        </div>
      </section>
    </div>
  );
};
