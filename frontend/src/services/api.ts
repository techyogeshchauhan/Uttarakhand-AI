/** API service functions for backend communication */
import type { ChatResponse, TranslationResponse, ConversationHistory } from '../types/chat';
import type { VisionAnalysisResponse } from '../types/place';
import type { Language } from '../types';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

const AUTH_STORAGE_KEYS = ['authToken', 'user', 'tokenTimestamp'];

/** Endpoints where a 401 means "wrong credentials", not "session expired" */
const CREDENTIAL_ENDPOINTS = ['/auth/login', '/auth/signup'];

/** Drop the stored session (e.g. after the server rejects the token) */
export function clearStoredSession(): void {
  AUTH_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
}

/**
 * fetch() against the API: sends the stored bearer token (so the backend can
 * attribute activity to the logged-in user) and treats a 401 on an
 * authenticated request as an expired session.
 */
export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = localStorage.getItem('authToken');
  const headers = new Headers(init.headers);
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });

  if (
    response.status === 401 &&
    token &&
    !CREDENTIAL_ENDPOINTS.some((endpoint) => path.startsWith(endpoint))
  ) {
    clearStoredSession();
    if (window.location.pathname !== '/login') {
      window.location.href = '/login';
    }
  }

  return response;
}

/**
 * Handle API errors. The backend reports errors as either `message` or `error`,
 * so read both (otherwise users only ever see "HTTP error! status: 401").
 */
async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const detail = body && (body.message || body.error);
    throw new Error(detail || `Request failed (status ${response.status})`);
  }
  return response.json();
}

// ==================== Chat API ====================

export async function sendChatMessage(
  message: string,
  language: Language = 'english',
  conversationHistory?: ConversationHistory[]
): Promise<ChatResponse> {
  const response = await apiFetch(`/chat/message`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message,
      language,
      conversation_history: conversationHistory || []
    }),
  });

  return handleResponse<ChatResponse>(response);
}

export async function translateText(
  text: string,
  sourceLanguage: Language,
  targetLanguage: Language
): Promise<TranslationResponse> {
  const response = await apiFetch(`/chat/translate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      text,
      source_language: sourceLanguage,
      target_language: targetLanguage
    }),
  });

  return handleResponse<TranslationResponse>(response);
}

export interface SuggestionsResponse {
  success: boolean;
  suggestions: string[];
  language: string;
}

export async function getChatSuggestions(language: Language = 'english'): Promise<SuggestionsResponse> {
  const response = await apiFetch(`/chat/suggestions?language=${encodeURIComponent(language)}`);
  return handleResponse<SuggestionsResponse>(response);
}

// ==================== Regional Languages API ====================

export type RegionalLanguageCode = 'garhwali' | 'kumaoni';

export interface LanguageSummary {
  code: RegionalLanguageCode;
  name: string;
  native_name: string;
  iso_639_3: string;
  region: string;
  speakers: number | null;
  phrase_count: number;
}

export interface Phrase {
  category: string;
  english: string;
  hindi?: string;
  text: string;
  roman: string;
  source: string;
}

export interface LanguageInfo {
  code: RegionalLanguageCode;
  name: string;
  native_name: string;
  iso_639_3: string;
  glottolog?: string;
  family: string;
  script: string;
  region: string;
  speakers: { total?: number; in_uttarakhand?: number; census?: string; note?: string };
  districts: string[];
  status: Record<string, string>;
  dialects: { name: string; region?: string; note?: string }[];
  grammar: Record<string, unknown>;
  phrasebook: Phrase[];
  categories: string[];
  culture: { literature?: string; music?: string[]; media?: string[] };
  sources: Record<string, { title: string; url: string }>;
  review_note: string;
}

export async function getLanguages(): Promise<{ success: boolean; languages: LanguageSummary[] }> {
  const response = await apiFetch('/languages');
  return handleResponse(response);
}

export async function getLanguageInfo(
  code: RegionalLanguageCode,
  category?: string
): Promise<{ success: boolean; language: LanguageInfo }> {
  const query = category ? `?category=${encodeURIComponent(category)}` : '';
  const response = await apiFetch(`/languages/${code}${query}`);
  return handleResponse(response);
}

// ==================== Vision API ====================

export async function analyzeImage(
  imageBase64: string,
  language: Language = 'english'
): Promise<VisionAnalysisResponse> {
  const response = await apiFetch(`/vision/analyze-base64`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      image: imageBase64,
      language
    }),
  });

  return handleResponse<VisionAnalysisResponse>(response);
}

export async function analyzeImageFile(
  file: File,
  language: Language = 'english'
): Promise<VisionAnalysisResponse> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('language', language);

  const response = await apiFetch(`/vision/analyze`, {
    method: 'POST',
    body: formData,
  });

  return handleResponse<VisionAnalysisResponse>(response);
}

// ==================== Itinerary API ====================

export interface ItineraryPreferences {
  duration: number;
  budget: number;
  interests: string[];
  start_location: string;
  travel_style?: string;
  accommodation_type?: string;
  transport_mode?: string;
  language?: Language;
  save?: boolean;
}

export interface ItineraryDay {
  day: number;
  date: string;
  places: Array<{
    name: string;
    time: string;
    description: string;
    cost: number;
  }>;
  accommodation: {
    name: string;
    cost: number;
  };
  meals: {
    breakfast: number;
    lunch: number;
    dinner: number;
  };
  total_cost: number;
}

export interface Itinerary {
  duration: number;
  budget: number;
  days: ItineraryDay[];
  packing_list?: string[];
  travel_tips?: string[];
}

export interface ItineraryResponse {
  success: boolean;
  itinerary: Itinerary;
  language?: string;
  message?: string;
  saved?: boolean;
}

export async function generateItinerary(
  preferences: ItineraryPreferences
): Promise<ItineraryResponse> {
  const response = await apiFetch(`/itinerary/generate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(preferences),
  });

  return handleResponse<ItineraryResponse>(response);
}

export interface ItinerarySuggestions {
  quick_trips: Array<{ name: string; duration: number; budget: number; description: string }>;
  interests: string[];
  travel_styles: string[];
}

export async function getItinerarySuggestions(): Promise<{
  success: boolean;
  suggestions: ItinerarySuggestions;
}> {
  const response = await apiFetch(`/itinerary/suggestions`);
  return handleResponse(response);
}

// ==================== Emergency API ====================

export interface EmergencyContact {
  name: string;
  number: string;
  description: string;
}

export interface WeatherData {
  location: string;
  temperature: number;
  feels_like: number;
  description: string;
  humidity: number;
  wind_speed: number;
  pressure: number;
  visibility: number;
  icon: string;
  condition: string;
  travel_advice: string;
}

export interface WeatherResponse {
  success: boolean;
  data: WeatherData;
  message?: string;
}

export interface EmergencyAdviceResponse {
  success: boolean;
  advice: string;
  language?: string;
  message?: string;
}

export interface TravelAlert {
  id: number;
  type: string;
  severity: 'low' | 'moderate' | 'high';
  title: string;
  message: string;
  location: string;
  valid_until: string;
}

export async function getEmergencyAdvice(
  situation: string,
  location: string = '',
  language: Language = 'english'
): Promise<EmergencyAdviceResponse> {
  const response = await apiFetch(`/emergency/advice`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      situation,
      location,
      language
    }),
  });

  return handleResponse<EmergencyAdviceResponse>(response);
}

export async function getEmergencyContacts(): Promise<{
  success: boolean;
  contacts: EmergencyContact[];
  count: number;
}> {
  const response = await apiFetch(`/emergency/contacts`);
  return handleResponse(response);
}

export async function getWeather(location: string): Promise<WeatherResponse> {
  const response = await apiFetch(
    `/emergency/weather?location=${encodeURIComponent(location)}`
  );
  return handleResponse<WeatherResponse>(response);
}

export async function getAlerts(location?: string): Promise<{
  success: boolean;
  alerts: TravelAlert[];
  count: number;
}> {
  const path = location
    ? `/emergency/alerts?location=${encodeURIComponent(location)}`
    : `/emergency/alerts`;
  const response = await apiFetch(path);
  return handleResponse(response);
}

// ==================== Auth API ====================

export interface SignupData {
  email: string;
  password: string;
  name: string;
  language?: Language;
}

export interface LoginData {
  email: string;
  password: string;
}

export interface AuthResponse {
  success: boolean;
  message: string;
  data?: {
    user: {
      _id: string;
      email: string;
      name: string;
      language: string;
      created_at: string;
    };
    token: string;
  };
  error?: string;
}

export async function signup(data: SignupData): Promise<AuthResponse> {
  const response = await apiFetch(`/auth/signup`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  });

  return handleResponse<AuthResponse>(response);
}

export async function login(data: LoginData): Promise<AuthResponse> {
  const response = await apiFetch(`/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  });

  return handleResponse<AuthResponse>(response);
}

// ==================== Chat History API ====================

export interface SaveMessageData {
  session_id?: string;
  role: 'user' | 'assistant';
  content: string;
  metadata?: {
    language?: string;
    query_type?: string;
    tokens_used?: number;
    response_time?: number;
  };
}

export async function saveMessage(data: SaveMessageData): Promise<any> {
  if (!localStorage.getItem('authToken')) return { success: false, error: 'Not authenticated' };

  const response = await apiFetch(`/history/message`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(data),
  });

  return handleResponse(response);
}

export async function submitFeedback(messageId: string, rating: number, comment?: string): Promise<any> {
  if (!localStorage.getItem('authToken')) return { success: false, error: 'Not authenticated' };

  const response = await apiFetch(`/history/feedback`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ message_id: messageId, rating, comment }),
  });

  return handleResponse(response);
}
