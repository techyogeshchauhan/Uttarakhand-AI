/** API service functions for backend communication */
import type { ChatResponse, TranslationResponse, ConversationHistory } from '../types/chat';
import type { VisionAnalysisResponse } from '../types/place';
import type { Language } from '../types';

// Relative by default: requests go to whichever host served the page and the
// Vite dev server forwards /api to Flask, so the app also works when opened
// from another computer on the network.
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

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
/** An error response from the backend. `code` is its machine-readable reason, e.g. 'no_speech' */
export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string) {
    super(message);
    this.name = 'ApiError';
  }
}

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const detail = body && (body.message || body.error);
    const code = body && typeof body.code === 'string' ? body.code : undefined;
    throw new ApiError(detail || `Request failed (status ${response.status})`, response.status, code);
  }
  return response.json();
}

// ==================== Chat API ====================

export async function sendChatMessage(
  message: string,
  language: Language = 'english',
  conversationHistory?: ConversationHistory[],
  mode: 'text' | 'voice' = 'text'
): Promise<ChatResponse> {
  const response = await apiFetch(`/chat/message`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message,
      language,
      mode,
      conversation_history: conversationHistory || []
    }),
  });

  return handleResponse<ChatResponse>(response);
}

export interface VoiceChatResponse {
  success: boolean;
  transcript: string;
  response: string;
  language: Language;
}

/**
 * Ask by voice. The backend transcribes the recording and answers in the
 * language that was spoken (English, Hindi, Garhwali or Kumaoni).
 */
export async function sendVoiceMessage(
  audio: Blob,
  preferredLanguage: Language,
  conversationHistory: ConversationHistory[] = [],
  signal?: AbortSignal
): Promise<VoiceChatResponse> {
  const form = new FormData();
  form.append('audio', audio, 'question.wav');
  form.append('language', preferredLanguage);
  form.append('conversation_history', JSON.stringify(conversationHistory));
  const response = await apiFetch('/chat/voice', { method: 'POST', body: form, signal });
  return handleResponse<VoiceChatResponse>(response);
}

/** The natural voice could not be produced; `status` 429 means the daily quota is used up */
export class SpeechUnavailableError extends Error {
  constructor(public status: number) {
    super(`Speech unavailable (status ${status})`);
    this.name = 'SpeechUnavailableError';
  }
}

/** Natural Indian-accent speech (WAV) for a sentence or two */
export async function fetchSpeech(text: string, language: string, signal?: AbortSignal): Promise<Blob> {
  const response = await apiFetch('/chat/speak', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, language }),
    signal,
  });
  if (!response.ok) {
    throw new SpeechUnavailableError(response.status);
  }
  return response.blob();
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
  formData.append('file', await prepareVisionUpload(file), file.name);
  formData.append('language', language);

  const response = await apiFetch(`/vision/analyze`, {
    method: 'POST',
    body: formData,
  });

  return handleResponse<VisionAnalysisResponse>(response);
}

// The recognition backend already caps the longest side at 2048px. Resize
// large camera JPEGs before upload so mobile users don't transfer unused pixels.
async function prepareVisionUpload(file: File): Promise<Blob> {
  if (file.type !== 'image/jpeg' || file.size < 1024 * 1024 || !window.createImageBitmap) return file;
  let image: ImageBitmap | undefined;
  try {
    image = await createImageBitmap(file);
    const scale = 2048 / Math.max(image.width, image.height);
    if (scale >= 1) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const jpeg = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9));
    return jpeg && jpeg.size < file.size ? jpeg : file;
  } catch {
    return file;
  } finally {
    image?.close();
  }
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

// ==================== Password reset ====================

const jsonPost = (path: string, body: unknown) =>
  apiFetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

/** Email a reset link. The answer is the same whether or not the account exists. */
export async function requestPasswordReset(email: string): Promise<{ success: boolean; message: string }> {
  return handleResponse(await jsonPost('/auth/forgot-password', { email }));
}

/** Check a reset link before showing the form */
export async function verifyResetToken(token: string): Promise<{ success: boolean; valid: boolean; email?: string }> {
  return handleResponse(await apiFetch(`/auth/reset-password/verify?token=${encodeURIComponent(token)}`));
}

export async function resetPassword(token: string, password: string): Promise<{ success: boolean; message: string }> {
  return handleResponse(await jsonPost('/auth/reset-password', { token, password }));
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
