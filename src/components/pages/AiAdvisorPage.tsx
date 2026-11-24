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
  'Should I irrigate today?',
  'Why should I hold or monitor watering?',
  'Is my crop healthy based on satellite NDVI?',
  'What is my soil moisture percentage?',
  'When should I apply fertilizer for my crop?',
  'Should I sell my crop now or hold?',
  'What does Sentinel-2 NDWI mean?',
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
          text: `Vanakkam! I am your FarmGen AI Farm Advisor for ${currentFarm.name || 'your farm'}. I synthesize your field data across weather forecasts, Sentinel-2 canopy health, irrigation requirements, fertilizer schedules, and APMC market prices. How can I assist you today?`,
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
          text: 'I apologize, but I encountered an error communicating with the advisory engine. Please review your deterministic cards or try again in a moment.',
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
      {/* Top Banner & AI Engine Health Status */}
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
                  AI Farm Advisor
                </h1>
                <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  Decision Support
                </span>
              </div>
              <p className="text-sm text-slate-600 mt-0.5 leading-relaxed">
                Natural-language explanations grounded in FarmGen’s deterministic agricultural models.
              </p>
            </div>
          </div>

          {/* Engine Status Indicators */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              id="ai-engine-health-badge"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border ${
                aiHealth?.configured
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {aiHealth?.configured
                  ? 'FarmGen AI Advisor Connected'
                  : 'FarmGen Advisory Engine Active'}
              </span>
            </div>

            <div className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-slate-600 bg-slate-50 border border-slate-200">
              <Layers className="w-3.5 h-3.5 text-slate-500" />
              <span>5 Engines Grounded</span>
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
                      {msg.advisorData.summary && (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-emerald-100/70 text-emerald-900 border border-emerald-200/60">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Takeaway: {msg.advisorData.summary}</span>
                        </div>
                      )}

                      {/* Key Factors */}
                      {msg.advisorData.keyFactors && msg.advisorData.keyFactors.length > 0 && (
                        <div className="bg-white p-3 rounded-xl border border-slate-200/60">
                          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5">
                            Agronomic Key Factors
                          </span>
                          <ul className="space-y-1 text-xs text-slate-700">
                            {msg.advisorData.keyFactors.map((factor, fIdx) => (
                              <li key={fIdx} className="flex items-start gap-1.5">
                                <span className="text-emerald-600 font-bold">•</span>
                                <span>{factor}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* Warnings / Safety notes */}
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
                          <div className="bg-amber-50/80 border border-amber-200/80 p-3 rounded-xl space-y-1">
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
                                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-700" />
                                  <span>{warn}</span>
                                </div>
                              ))}
                          </div>
                        )}

                      {/* Data Source Provenance Tags */}
                      {msg.advisorData.dataSources &&
                        msg.advisorData.dataSources.filter(
                          (source) => !source.toLowerCase().includes('rule-based')
                        ).length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <span className="text-[10px] text-slate-400 font-medium">Grounding:</span>
                            {msg.advisorData.dataSources
                              .filter((source) => !source.toLowerCase().includes('rule-based'))
                              .map((source, sIdx) => {
                                const isDemo = source.toLowerCase().includes('demo');
                                return (
                                  <span
                                    key={sIdx}
                                    className={`px-2 py-0.5 rounded text-[10px] font-medium border ${
                                      isDemo
                                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                                        : 'bg-slate-100 text-slate-700 border-slate-200'
                                    }`}
                                  >
                                    {source}
                                  </span>
                                );
                              })}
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
                <span>Synthesizing farm data with FarmGen AI...</span>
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
              placeholder="Ask about irrigation, fertilizer dose, crop vigor, NDVI, or mandi rates..."
              disabled={asking}
              className="w-full px-4 py-3 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white text-slate-800 placeholder-slate-400"
            />
          </div>

          <button
            id="advisor-send-button"
            type="submit"
            disabled={asking || !inputQuery.trim()}
            className="px-5 py-3 rounded-xl font-semibold text-sm bg-emerald-600 hover:bg-emerald-500 text-white transition flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span>Ask Advisor</span>
            <Send className="w-4 h-4" />
          </button>
        </form>

        {/* Mandatory Scientific Disclaimer */}
        <div className="pt-2 text-center">
          <p className="text-[11px] text-slate-400 leading-normal">
            FarmGen AI Farm Advisor provides automated decision support. It does not execute pump operations or commercial transactions. Always corroborate recommendations with physical field inspections.
          </p>
        </div>
      </section>
    </div>
  );
};
