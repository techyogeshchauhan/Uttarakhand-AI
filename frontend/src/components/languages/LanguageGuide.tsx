/**
 * Local Languages page - Garhwali and Kumaoni
 * Facts, dialects, grammar basics and a phrasebook built from researched data
 * served by the backend (/api/languages).
 */

import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, ExternalLink, Info, Loader2, MapPin, Search, Square, Users, Volume2 } from 'lucide-react';
import Navbar from '../common/Navbar';
import Footer from '../common/Footer';
import type { Language } from '../../types';
import { getLanguageInfo, type LanguageInfo, type RegionalLanguageCode } from '../../services/api';
import { speechPlayer, useSpeechState } from '../../utils/speechPlayer';

interface LanguageGuideProps {
  language: Language;
  onLanguageChange: (lang: Language) => void;
}

const TABS: { code: RegionalLanguageCode; label: string; native: string }[] = [
  { code: 'garhwali', label: 'Garhwali', native: 'गढ़वळि' },
  { code: 'kumaoni', label: 'Kumaoni', native: 'कुमाऊँनी' },
];

const CATEGORY_LABELS: Record<string, string> = {
  greetings: 'Greetings',
  questions: 'Questions',
  travel: 'Travel',
  food: 'Food',
  help: 'Help',
  words: 'Common words',
  numbers: 'Numbers',
};

const GRAMMAR_SECTIONS: { key: string; title: string }[] = [
  { key: 'pronouns', title: 'Pronouns' },
  { key: 'question_words', title: 'Question words' },
  { key: 'copula', title: "Verb 'to be'" },
  { key: 'postpositions', title: 'Postpositions' },
];

const LanguageGuide: React.FC<LanguageGuideProps> = ({ language, onLanguageChange }) => {
  const [active, setActive] = useState<RegionalLanguageCode>(
    language === 'kumaoni' ? 'kumaoni' : 'garhwali'
  );
  const [cache, setCache] = useState<Partial<Record<RegionalLanguageCode, LanguageInfo>>>({});
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<string>('all');
  const [search, setSearch] = useState('');
  const speech = useSpeechState();

  // Stop any phrase still playing when leaving the page
  useEffect(() => () => speechPlayer.stop(), []);

  const info = cache[active];

  useEffect(() => {
    if (cache[active]) return;
    let cancelled = false;
    setError(null);
    getLanguageInfo(active)
      .then((res) => {
        if (!cancelled) setCache((prev) => ({ ...prev, [active]: res.language }));
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message || 'Could not load language data');
      });
    return () => {
      cancelled = true;
    };
  }, [active, cache]);

  const switchTab = (code: RegionalLanguageCode) => {
    setActive(code);
    setCategory('all');
    setSearch('');
  };

  const phrases = useMemo(() => {
    if (!info) return [];
    const q = search.trim().toLowerCase();
    return info.phrasebook.filter((p) => {
      if (category !== 'all' && p.category !== category) return false;
      if (!q) return true;
      return [p.english, p.text, p.roman, p.hindi ?? ''].some((v) => v.toLowerCase().includes(q));
    });
  }, [info, category, search]);

  return (
    <div className="atlas-page">
      <Navbar currentLanguage={language} onLanguageChange={onLanguageChange} />

      {/* Hero */}
      <div className="border-b border-stone-200 bg-[#eeefe5] py-9 md:py-12 text-emerald-950">
        <div className="atlas-wrap">
          <h1 className="atlas-heading mb-4">Local Languages of Uttarakhand</h1>
          <p className="text-stone-700 max-w-2xl">
            Learn a few words of Garhwali and Kumaoni, the Central Pahari languages spoken across the hills.
            A greeting in the local language goes a long way with your hosts.
          </p>
          <div className="mt-6 flex flex-wrap gap-2" role="tablist">
            {TABS.map((tab) => (
              <button
                key={tab.code}
                role="tab"
                aria-selected={active === tab.code}
                onClick={() => switchTab(tab.code)}
                className={`px-4 py-2 rounded-full font-semibold transition-colors ${
                  active === tab.code
                    ? 'bg-emerald-950 text-white'
                    : 'bg-white text-emerald-950 hover:bg-emerald-50'
                }`}
              >
                {tab.label} <span className="ml-1 font-normal">{tab.native}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <main className="flex-1 atlas-wrap py-10 space-y-8">
        {error && (
          <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg">{error}</div>
        )}
        {!info && !error && <p className="text-stone-500">Loading…</p>}

        {info && (
          <>
            {/* Facts */}
            <section className="grid md:grid-cols-3 gap-4">
              <div className="bg-white rounded-xl border border-stone-200 p-5">
                <div className="flex items-center gap-2 text-emerald-800 font-semibold mb-2">
                  <Users className="w-5 h-5" /> Speakers
                </div>
                <p className="text-2xl font-bold text-stone-800">
                  {info.speakers.total ? info.speakers.total.toLocaleString('en-IN') : '—'}
                </p>
                <p className="text-sm text-stone-500">{info.speakers.census}</p>
              </div>
              <div className="bg-white rounded-xl border border-stone-200 p-5">
                <div className="flex items-center gap-2 text-emerald-800 font-semibold mb-2">
                  <MapPin className="w-5 h-5" /> Where it is spoken
                </div>
                <p className="text-stone-700">{info.region}</p>
                <p className="text-sm text-stone-500 mt-1">{info.districts.join(', ')}</p>
              </div>
              <div className="bg-white rounded-xl border border-stone-200 p-5">
                <div className="flex items-center gap-2 text-emerald-800 font-semibold mb-2">
                  <Info className="w-5 h-5" /> Status
                </div>
                <p className="text-stone-700">UNESCO: {info.status.unesco}</p>
                <p className="text-sm text-stone-500 mt-1">
                  {info.script} script · ISO 639-3 <code>{info.iso_639_3}</code>
                </p>
              </div>
            </section>

            {/* Phrasebook */}
            <section className="bg-white rounded-xl border border-stone-200 p-6">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-4">
                <h2 className="font-serif text-2xl text-emerald-950 flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-emerald-700" /> Phrasebook
                </h2>
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search English, Hindi or Devanagari"
                    className="pl-9 pr-3 py-2 border border-stone-300 rounded-lg w-full md:w-72 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-600"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-2 mb-4">
                {['all', ...info.categories].map((c) => (
                  <button
                    key={c}
                    onClick={() => setCategory(c)}
                    className={`px-3 py-1 rounded-full text-sm border transition-colors ${
                      category === c
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-stone-700 border-stone-300 hover:border-emerald-600'
                    }`}
                  >
                    {c === 'all' ? 'All' : CATEGORY_LABELS[c] ?? c}
                  </button>
                ))}
              </div>

              {phrases.length === 0 ? (
                <p className="text-stone-500">No phrases match.</p>
              ) : (
                <div className="relative overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="text-sm text-stone-500 border-b border-stone-200">
                        <th className="py-2 pr-4 font-medium">English</th>
                        <th className="py-2 pr-4 font-medium">{info.name}</th>
                        <th className="py-2 pr-4 font-medium">Pronunciation</th>
                        <th className="py-2 pr-4 font-medium">Hindi</th>
                        <th className="py-2 font-medium"><span className="sr-only">Listen</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {phrases.map((p) => (
                        <tr key={`${p.category}-${p.text}-${p.english}`} className="border-b border-stone-100">
                          <td className="py-2 pr-4 text-stone-700">{p.english}</td>
                          <td className="py-2 pr-4 text-lg font-semibold text-emerald-900">{p.text}</td>
                          <td className="py-2 pr-4 text-stone-500 italic">{p.roman}</td>
                          <td className="py-2 pr-4 text-stone-600">{p.hindi}</td>
                          <td className="py-2">
                            {(() => {
                              const id = `phrase-${info.code}-${p.text}`;
                              const active = speech.id === id && speech.status !== 'idle';
                              return (
                                <button
                                  onClick={() => (active ? speechPlayer.stop() : speechPlayer.speak(p.text, info.code, id))}
                                  className={`p-2 rounded-md hover:bg-emerald-50 ${active ? 'text-rose-600' : 'text-stone-500 hover:text-emerald-700'}`}
                                  aria-label={active ? 'Stop' : `Listen to ${p.text}`}
                                  title={active ? 'Stop' : 'Listen'}
                                >
                                  {active && speech.status === 'loading' ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                  ) : active ? (
                                    <Square className="w-4 h-4 fill-current" />
                                  ) : (
                                    <Volume2 className="w-4 h-4" />
                                  )}
                                </button>
                              );
                            })()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Grammar basics */}
            <section className="bg-white rounded-xl border border-stone-200 p-6">
              <h2 className="font-serif text-2xl text-emerald-950 mb-4">Grammar basics</h2>
              <div className="grid md:grid-cols-2 gap-6">
                {GRAMMAR_SECTIONS.map(({ key, title }) => {
                  const values = info.grammar[key] as Record<string, string> | undefined;
                  if (!values) return null;
                  return (
                    <div key={key}>
                      <h3 className="font-semibold text-emerald-800 mb-2">{title}</h3>
                      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                        {Object.entries(values).map(([meaning, word]) => (
                          <React.Fragment key={meaning}>
                            <dt className="text-stone-500">{meaning}</dt>
                            <dd className="text-stone-800 font-medium">{word}</dd>
                          </React.Fragment>
                        ))}
                      </dl>
                    </div>
                  );
                })}
              </div>
              {Array.isArray(info.grammar.copula_examples) && (
                <div className="mt-6">
                  <h3 className="font-semibold text-emerald-800 mb-2">"To be" in use</h3>
                  <ul className="list-disc pl-5 space-y-1 text-sm text-stone-700">
                    {(info.grammar.copula_examples as string[]).map((ex) => (
                      <li key={ex}>{ex}</li>
                    ))}
                  </ul>
                </div>
              )}
              {typeof info.grammar.verb_example === 'string' && (
                <p className="mt-4 text-sm text-stone-700">
                  <span className="font-semibold text-emerald-800">Verb example: </span>
                  {info.grammar.verb_example}
                </p>
              )}
              {Array.isArray(info.grammar.notes) && (
                <ul className="mt-6 list-disc pl-5 space-y-1 text-sm text-stone-600">
                  {(info.grammar.notes as string[]).map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              )}
            </section>

            {/* Dialects and culture */}
            <section className="grid md:grid-cols-2 gap-6">
              <div className="bg-white rounded-xl border border-stone-200 p-6">
                <h2 className="font-serif text-2xl text-emerald-950 mb-4">Dialects</h2>
                <ul className="space-y-2 text-sm">
                  {info.dialects.map((d) => (
                    <li key={d.name}>
                      <span className="font-semibold text-stone-800">{d.name}</span>
                      {d.region && <span className="text-stone-500"> — {d.region}</span>}
                      {d.note && <span className="block text-stone-500">{d.note}</span>}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="bg-white rounded-xl border border-stone-200 p-6 space-y-3 text-sm">
                <h2 className="font-serif text-2xl text-emerald-950">Culture</h2>
                {info.culture.literature && <p className="text-stone-700">{info.culture.literature}</p>}
                {info.culture.music && info.culture.music.length > 0 && (
                  <p>
                    <span className="font-semibold text-stone-800">Music: </span>
                    <span className="text-stone-600">{info.culture.music.join(', ')}</span>
                  </p>
                )}
                {info.culture.media && info.culture.media.length > 0 && (
                  <p>
                    <span className="font-semibold text-stone-800">Media: </span>
                    <span className="text-stone-600">{info.culture.media.join(', ')}</span>
                  </p>
                )}
                {info.status.official && <p className="text-stone-600">{info.status.official}</p>}
                {info.status.education && <p className="text-stone-600">{info.status.education}</p>}
              </div>
            </section>

            {/* Sources */}
            <section className="bg-amber-50 border border-amber-200 rounded-xl p-6 text-sm">
              <p className="text-amber-900 mb-3">{info.review_note}</p>
              <p className="font-semibold text-stone-800 mb-1">Sources</p>
              <ul className="space-y-1">
                {Object.entries(info.sources).map(([id, src]) => (
                  <li key={id}>
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-800 hover:underline inline-flex items-center gap-1"
                    >
                      {src.title} <ExternalLink className="w-3 h-3" />
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </main>

      <Footer />
    </div>
  );
};

export default LanguageGuide;
