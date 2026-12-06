import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Camera, ChevronLeft, ChevronRight, CloudSun, Compass, Languages, Map, MessagesSquare, ShieldAlert } from 'lucide-react';
import Navbar from './common/Navbar';
import Footer from './common/Footer';
import { destinationPhotos } from '../utils/destinationPhotos';
import TravelPhoto from './home/TravelPhoto';
import UttarakhandMap from './home/UttarakhandMap';
import { translations, Language } from '../utils/translations';
import type { Language as LangType } from '../types';

interface LandingPageProps {
  language?: LangType;
  onLanguageChange?: (lang: LangType) => void;
}

const serviceIcons = [
  { Icon: MessagesSquare, color: 'bg-emerald-100 text-emerald-800' },
  { Icon: Camera, color: 'bg-sky-100 text-sky-800' },
  { Icon: Map, color: 'bg-amber-100 text-amber-800' },
  { Icon: ShieldAlert, color: 'bg-rose-100 text-rose-800' },
];

const LandingPageRedesigned: React.FC<LandingPageProps> = ({ 
  language: propLanguage = 'english',
  onLanguageChange 
}) => {
  const navigate = useNavigate();
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState(true);
  const language = propLanguage;

  const t = translations[language as Language];

  const heroSlides = t.hero.slides.map((slide, index) => ({
    ...slide,
    imageUrl: destinationPhotos[index]?.src ?? 'https://images.unsplash.com/photo-1669021820358-317111184ede?w=1400&q=80',
    photo: destinationPhotos[index],
  }));

  useEffect(() => {
    if (!isAutoPlaying) return;

    const interval = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % heroSlides.length);
    }, 5000);
    return () => clearInterval(interval);
  }, [isAutoPlaying, currentSlide]);

  const handleNext = () => {
    setCurrentSlide((prev) => (prev + 1) % heroSlides.length);
    setIsAutoPlaying(false);
  };

  const handlePrevious = () => {
    setCurrentSlide((prev) => (prev - 1 + heroSlides.length) % heroSlides.length);
    setIsAutoPlaying(false);
  };

  const goToSlide = (index: number) => {
    setCurrentSlide(index);
    setIsAutoPlaying(false);
  };

  return (
    <div className="min-h-screen bg-stone-50">
      <Navbar 
        currentLanguage={language}
        onLanguageChange={onLanguageChange}
      />
      
      {/* Premium Hero Section with Slider */}
      <div className="relative min-h-[32rem] overflow-hidden bg-stone-900 group md:min-h-[36rem]">
        {/* Background Image */}
        <div className="absolute inset-0">
          <img 
            src={heroSlides[currentSlide].imageUrl} 
            alt={heroSlides[currentSlide].title}
            className="w-full h-full object-cover transition-all duration-1000"
            loading="eager"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/55 to-black/20" />
        </div>

        {/* Content */}
        <div className="relative flex min-h-[32rem] items-center py-16 md:min-h-[36rem]">
          <div className="atlas-wrap lg:pl-16">
            <div className="max-w-3xl">
              {/* Main Heading */}
              <div className="mb-8 animate-fade-in-up">
                <h1 className="font-serif text-4xl sm:text-6xl lg:text-7xl text-white mb-4 leading-tight" style={{ textShadow: '0 4px 20px rgba(0,0,0,0.4)' }}>
                  {heroSlides[currentSlide].title}
                </h1>
                <p className="text-2xl md:text-3xl text-white/90 mb-4 font-light" style={{ textShadow: '0 2px 10px rgba(0,0,0,0.3)' }}>
                  {heroSlides[currentSlide].subtitle}
                </p>
                <p className="text-lg text-white/80 mb-8">
                  {heroSlides[currentSlide].description}
                </p>
              </div>

              {/* CTA Buttons */}
              <div className="flex flex-col sm:flex-row gap-3 mb-5">
                <button
                  onClick={() => navigate('/services')}
                  className="px-8 py-4 bg-white/10 backdrop-blur-md text-white font-semibold rounded-lg border border-white/20 hover:bg-white/20 hover:border-white/30 transition-all shadow-lg"
                >
                  {t.hero.exploreServices}
                </button>
                <button
                  onClick={() => navigate('/explore')}
                  className="px-8 py-4 bg-white text-emerald-800 font-semibold rounded-lg hover:bg-stone-100 transition-all shadow-lg"
                >
                  {t.hero.discoverDestinations}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Arrows */}
        <button
          onClick={handlePrevious}
          className="absolute left-2 top-1/2 hidden lg:flex -translate-y-1/2 w-14 h-14 bg-white/10 backdrop-blur-md hover:bg-white/20 rounded-full items-center justify-center transition-all opacity-0 group-hover:opacity-100 border border-white/20"
          aria-label="Previous slide"
        >
          <ChevronLeft className="w-6 h-6 text-white" />
        </button>
        <button
          onClick={handleNext}
          className="absolute right-2 top-1/2 hidden lg:flex -translate-y-1/2 w-14 h-14 bg-white/10 backdrop-blur-md hover:bg-white/20 rounded-full items-center justify-center transition-all opacity-0 group-hover:opacity-100 border border-white/20"
          aria-label="Next slide"
        >
          <ChevronRight className="w-6 h-6 text-white" />
        </button>

        {/* Slide Indicators */}
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex gap-3">
          {heroSlides.map((_, index) => (
            <button
              key={index}
              onClick={() => goToSlide(index)}
              className={`transition-all ${
                index === currentSlide
                  ? 'w-12 h-1.5 bg-white'
                  : 'w-8 h-1.5 bg-white/40 hover:bg-white/60'
              } rounded-full`}
              aria-label={`Go to slide ${index + 1}`}
            />
          ))}
        </div>

        {heroSlides[currentSlide].photo && (
          <a href={heroSlides[currentSlide].photo.source} target="_blank" rel="noreferrer"
            className="absolute bottom-1 right-2 rounded bg-black/60 px-2 py-1 text-[11px] text-white hover:underline">
            {heroSlides[currentSlide].photo.credit} · {heroSlides[currentSlide].photo.license}
          </a>
        )}
        {/* Slide Counter */}
        <div className="absolute top-8 right-8 bg-white/10 backdrop-blur-md px-4 py-2 rounded-full text-white font-medium border border-white/20">
          {String(currentSlide + 1).padStart(2, '0')} / {String(heroSlides.length).padStart(2, '0')}
        </div>
      </div>

      <section aria-labelledby="travel-assistance" className="bg-white">
        <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8 md:py-16">
          <div className="grid overflow-hidden rounded-2xl border border-stone-200 lg:grid-cols-[0.85fr_1.35fr]">
            <div className="flex flex-col items-start justify-center bg-emerald-950 p-6 text-white sm:p-9 lg:p-10">
              <h2 id="travel-assistance" className="scroll-mt-28 text-balance font-serif text-4xl leading-tight sm:text-5xl">
                {t.services.heading}
              </h2>
              <p className="mt-4 max-w-sm leading-relaxed text-emerald-100">{t.services.subheading}</p>
              <Link to="/services" className="mt-7 inline-flex items-center gap-3 rounded-full bg-white px-5 py-3 text-sm font-semibold text-emerald-950 hover:bg-emerald-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
                {t.services.viewAll}<ArrowRight size={17} aria-hidden="true" />
              </Link>
            </div>
            <ul className="grid gap-px bg-stone-200 sm:grid-cols-2">
              {t.services.cards.map(({ title, description }, index) => {
                const { Icon, color } = serviceIcons[index];
                return (
                  <li key={title} className="flex items-center gap-4 bg-stone-50 p-5 sm:flex-col sm:items-start sm:gap-3 sm:p-7">
                    <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${color}`}>
                      <Icon size={23} strokeWidth={1.7} aria-hidden="true" />
                    </span>
                    <div>
                      <h3 className="text-lg font-semibold text-emerald-950">{title}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-stone-600">{description}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </section>

      <UttarakhandMap language={language} />

      <section aria-labelledby="destination-heading" className="bg-white">
        <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8 md:py-20">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
            <h2 id="destination-heading" className="font-serif text-4xl leading-tight text-emerald-950 sm:text-5xl">
              {t.destinations.heading}
            </h2>
            <p className="text-stone-600">{t.destinations.subheading}</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <TravelPhoto photo="kedarnath" title={t.destinations.categories[0].title} detail={t.destinations.categories[0].subtitle} />
            <TravelPhoto photo="nainital" title={t.destinations.categories[3].title} detail={t.destinations.categories[3].subtitle} />
          </div>
          <ul className="mt-6 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
            {t.destinations.categories.filter((_, index) => index !== 0 && index !== 3).map(category => (
              <li key={category.title} className="border-b border-stone-200 py-4">
                <h3 className="font-semibold text-emerald-950">{category.title}</h3>
                <p className="mt-1 text-sm text-stone-600">{category.subtitle}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="trust-heading" className="bg-[#f5f3eb]">
        <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8 md:py-16">
          <div className="grid gap-8 lg:grid-cols-[1fr_1.4fr] lg:gap-16">
            <div>
              <h2 id="trust-heading" className="max-w-md font-serif text-4xl leading-tight text-emerald-950 sm:text-5xl">
                {t.whyChoose.heading}
              </h2>
              <p className="mt-4 text-stone-600">{t.whyChoose.subheading}</p>
            </div>
            <ul className="divide-y divide-stone-300 border-y border-stone-300">
              {t.whyChoose.features.map((feature, index) => {
                const Icon = [Languages, CloudSun, Compass][index];
                return (
                  <li key={feature.title} className="flex items-start gap-4 py-5">
                    <Icon className="mt-1 shrink-0 text-emerald-800" size={24} aria-hidden="true" />
                    <div>
                      <h3 className="text-lg font-semibold text-emerald-950">{feature.title}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-stone-600">{feature.description}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
          <dl className="mt-10 grid grid-cols-2 gap-x-5 gap-y-7 border-t border-stone-300 pt-8 sm:grid-cols-4">
            {[
              ['50K+', 'Happy Travelers', 'संतुष्ट यात्री'],
              ['100+', 'Destinations', 'गंतव्य'],
              ['4.8★', 'Average Rating', 'औसत रेटिंग'],
              ['24/7', 'Support Available', 'सहायता उपलब्ध'],
            ].map(([value, en, hi]) => (
              <div key={en} className="flex flex-col-reverse gap-1">
                <dt className="text-sm text-stone-600">{language === 'english' ? en : hi}</dt>
                <dd className="font-serif text-4xl text-emerald-950">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section aria-labelledby="journey-heading" className="bg-emerald-950 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-8 px-5 py-14 sm:px-8 md:py-20">
          <div className="max-w-xl">
            <h2 id="journey-heading" className="font-serif text-4xl leading-tight sm:text-5xl">{t.cta.heading}</h2>
            <p className="mt-3 text-lg text-emerald-100">{t.cta.subheading}</p>
            <p className="mt-2 text-sm text-emerald-100">{t.cta.description}</p>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <Link to="/login" className="inline-flex items-center gap-3 rounded-full bg-white px-6 py-3 font-semibold text-emerald-950 hover:bg-emerald-100">
              {t.cta.getStarted}<ArrowRight size={18} aria-hidden="true" />
            </Link>
            <Link to="/explore" className="py-3 font-semibold underline decoration-emerald-400 underline-offset-4 hover:text-emerald-200">
              {t.cta.exploreNow}
            </Link>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
};

export default LandingPageRedesigned;
