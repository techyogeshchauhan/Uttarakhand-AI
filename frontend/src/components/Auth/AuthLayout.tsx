/**
 * Shared layout for the sign-in, sign-up and password reset screens:
 * form on the left, a full-height photo slideshow of Uttarakhand on the right
 * (a photo banner on top on phones).
 */
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Camera, Map as MapIcon, MapPin, Mic } from 'lucide-react';

import { destinationPhotos as SLIDES } from '../../utils/destinationPhotos';

const FEATURES = [
  { icon: Mic, title: 'Voice AI Guide', text: 'Ask in English, हिंदी, गढ़वळि or कुमाऊँनी' },
  { icon: Camera, title: 'Place Recognition', text: 'Snap a photo, learn its story' },
  { icon: MapIcon, title: 'Trip Planning', text: 'Itineraries made for you' },
];

const SLIDE_MS = 6000;

/** Cross-fading slideshow; stays on the first photo for users who prefer reduced motion */
function useSlideshow(count: number) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % count), SLIDE_MS);
    return () => window.clearInterval(id);
  }, [count]);
  return [index, setIndex] as const;
}

const SlideImages: React.FC<{ index: number }> = ({ index }) => (
  <>
    {SLIDES.map((slide, i) => (
      <img
        key={slide.src}
        src={slide.src}
        alt={`${slide.place}, ${slide.district}`}
        loading={i === 0 ? 'eager' : 'lazy'}
        className={`absolute inset-0 w-full h-full object-cover ease-out ${
          i === index ? 'opacity-100 scale-105' : 'opacity-0 scale-100'
        }`}
        style={{ transitionProperty: 'opacity, transform', transitionDuration: i === index ? '1500ms, 7000ms' : '1500ms, 0ms' }}
        aria-hidden={i !== index}
      />
    ))}
  </>
);

const PhotoCredit: React.FC<{ slide: (typeof SLIDES)[number]; className: string }> = ({ slide, className }) => (
  <p className={className}>
    Photo:{' '}
    <a href={slide.source} target="_blank" rel="noopener noreferrer" className="hover:underline">
      {slide.credit}
    </a>
    , {slide.license}, via Wikimedia Commons
  </p>
);

const AuthLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const navigate = useNavigate();
  const [slide, setSlide] = useSlideshow(SLIDES.length);
  const current = SLIDES[slide];

  return (
    <div className="min-h-screen bg-[#f5f3eb] lg:flex">
      {/* Mobile: photo banner on top */}
      <div className="relative h-44 sm:h-52 lg:hidden overflow-hidden">
        <SlideImages index={slide} />
        <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/20 to-black/60" />
        <div className="relative z-10 h-full flex flex-col justify-between p-5 text-white">
          <button
            onClick={() => navigate('/')}
            className="self-start flex items-center gap-2 text-sm font-medium bg-black/25 backdrop-blur-sm px-3 py-1.5 rounded-full hover:bg-black/40"
          >
            <ArrowLeft className="w-4 h-4" /> Home
          </button>
          <div className="pb-6">
            <p className="text-2xl font-bold drop-shadow">देवभूमि उत्तराखंड</p>
            <p className="text-sm text-white/85 flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5" /> {current.place} · {current.district}
            </p>
          </div>
        </div>
      </div>

      {/* Form column */}
      <div className="relative -mt-6 lg:mt-0 rounded-t-3xl lg:rounded-none bg-[#f5f3eb] lg:w-[48%] xl:w-[44%] flex items-center justify-center px-6 py-10 lg:py-12">
        <div className="max-w-md w-full">
          <button
            onClick={() => navigate('/')}
            className="hidden lg:flex items-center gap-2 text-stone-600 hover:text-emerald-700 font-medium mb-8 transition-colors group"
          >
            <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
            <span>Back to Home</span>
          </button>

          <div className="flex items-center gap-3 mb-8">
            <img src="/images/uttarakhand-seal.png" alt="Government of Uttarakhand" className="h-14 w-auto" width={55} height={56} />
            <div>
              <p className="font-serif text-xl text-emerald-950 leading-tight">Uttarakhand Tourism AI</p>
              <p className="text-sm text-emerald-700 font-medium">देवभूमि · Land of Gods</p>
            </div>
          </div>

          {children}

          <PhotoCredit slide={current} className="lg:hidden mt-8 text-center text-[11px] text-stone-400" />
        </div>
      </div>

      {/* Desktop: full-height photo slideshow */}
      <div className="hidden lg:block lg:flex-1 relative overflow-hidden min-h-screen">
        <SlideImages index={slide} />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/30" />

        <div className="relative z-10 h-full min-h-screen flex flex-col justify-between p-10 xl:p-14 text-white">
          <div className="flex justify-end">
            <span className="flex items-center gap-1.5 text-sm bg-black/30 backdrop-blur-sm px-3 py-1.5 rounded-full border border-white/20">
              <MapPin className="w-4 h-4" /> {current.district}, Uttarakhand
            </span>
          </div>

          <div>
            <p key={current.place} className="animate-fadeIn">
              <span className="block font-serif text-5xl xl:text-6xl drop-shadow-lg">{current.placeHi}</span>
              <span className="block text-xl text-white/85 mt-1">{current.place}</span>
            </p>

            <div className="grid grid-cols-3 gap-3 mt-8">
              {FEATURES.map(({ icon: Icon, title, text }) => (
                <div key={title} className="bg-white/10 backdrop-blur-md rounded-xl p-4 border border-white/20">
                  <Icon className="w-5 h-5 mb-2 text-emerald-300" />
                  <p className="font-semibold text-sm">{title}</p>
                  <p className="text-xs text-white/75 mt-0.5">{text}</p>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between mt-8">
              <div className="flex gap-2">
                {SLIDES.map((s, i) => (
                  <button
                    key={s.src}
                    onClick={() => setSlide(i)}
                    className={`h-1.5 rounded-full transition-all ${i === slide ? 'w-8 bg-white' : 'w-4 bg-white/40 hover:bg-white/70'}`}
                    aria-label={`Show ${s.place}`}
                  />
                ))}
              </div>
              <PhotoCredit slide={current} className="text-[11px] text-white/60" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AuthLayout;

/** Shared input styling for the auth forms */
export const authInputClass =
  'w-full pl-12 pr-4 py-3 border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all bg-white/90 placeholder:text-stone-400';

export const authButtonClass =
  'w-full mt-2 bg-emerald-950 text-white py-3.5 rounded-full font-semibold hover:bg-emerald-800 transition-colors disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:translate-y-0 flex items-center justify-center gap-2';
