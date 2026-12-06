import { useState } from 'react';
import { ArrowLeft, Camera, Map, MessagesSquare, ShieldAlert, type LucideIcon } from 'lucide-react';
import PageIntro from './common/PageIntro';
import Navbar from './common/Navbar';
import Footer from './common/Footer';
import ChatInterface from './chat/ChatInterface';
import ImageUpload from './vision/ImageUpload';
import ItineraryForm from './itinerary/ItineraryForm';
import EmergencyAlert from './emergency/EmergencyAlert';
import WeatherWidget from './emergency/WeatherWidget';
import type { Language } from '../types';

type ServiceType = 'chat' | 'vision' | 'itinerary' | 'emergency';

interface ServiceCard {
  id: ServiceType;
  title: string;
  subtitle: string;
  description: string;
  features: string[];
  Icon: LucideIcon;
  gradient: string;
  bgPattern: string;
}

const services: ServiceCard[] = [
  {
    id: 'chat',
    title: 'AI Travel Guide',
    subtitle: 'Intelligent Conversation Assistant',
    description: 'Chat with our AI-powered guide to get instant answers about destinations, culture, temples, and travel tips in your preferred language.',
    features: ['Multi-language support', 'Real-time responses', 'Cultural insights', 'Travel recommendations'],
    Icon: MessagesSquare,
    gradient: 'from-emerald-700 to-teal-800',
    bgPattern: 'from-emerald-50 to-teal-50'
  },
  {
    id: 'vision',
    title: 'Place Recognition',
    subtitle: 'Visual Landmark Identification',
    description: 'Upload photos to instantly identify landmarks, temples, and natural wonders with detailed historical and cultural information.',
    features: ['Image recognition', 'Landmark details', 'Historical context', 'Location information'],
    Icon: Camera,
    gradient: 'from-sky-700 to-blue-800',
    bgPattern: 'from-sky-50 to-blue-50'
  },
  {
    id: 'itinerary',
    title: 'Trip Planning',
    subtitle: 'Personalized Journey Creator',
    description: 'Generate customized itineraries based on your interests, budget, travel duration, and preferred activities for the perfect Uttarakhand experience.',
    features: ['Custom itineraries', 'Budget planning', 'Activity suggestions', 'Route optimization'],
    Icon: Map,
    gradient: 'from-amber-700 to-orange-800',
    bgPattern: 'from-amber-50 to-orange-50'
  },
  {
    id: 'emergency',
    title: 'Emergency Services',
    subtitle: 'Safety & Weather Information',
    description: 'Access emergency contacts, real-time weather alerts, and critical safety information to ensure a secure journey through the mountains.',
    features: ['Emergency contacts', 'Weather alerts', 'Safety tips', 'Helpline numbers'],
    Icon: ShieldAlert,
    gradient: 'from-stone-700 to-slate-800',
    bgPattern: 'from-stone-50 to-slate-50'
  }
];

interface ServicesPageProps {
  language?: Language;
  onLanguageChange?: (lang: Language) => void;
}

function ServicesPage({ language = 'english', onLanguageChange }: ServicesPageProps) {
  const [activeService, setActiveService] = useState<ServiceType | null>(null);

  const activeServiceData = services.find(s => s.id === activeService);

  return (
    <div className="atlas-page">
      <Navbar 
        currentLanguage={language}
        onLanguageChange={onLanguageChange}
      />
      
      <PageIntro title="Intelligent Travel Services">
        <p>Explore Uttarakhand with cutting-edge AI technology</p>
        <p>स्मार्ट यात्रा सेवाओं के साथ उत्तराखंड का अन्वेषण करें</p>
      </PageIntro>

      {/* Services Grid or Active Service */}
      <div className="flex-1 py-8 md:py-12">
        <div className="atlas-wrap">
          {!activeService ? (
            <>
              {/* Services Grid */}
              <div className="grid gap-5 md:grid-cols-2 mb-10">
                {services.map((service) => (
                  <button
                    key={service.id}
                    onClick={() => setActiveService(service.id)}
                    className="atlas-surface group flex flex-col overflow-hidden text-left hover:border-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-700"
                  >
                    {/* Card Header with Gradient */}
                    <div className={`bg-gradient-to-br ${service.bgPattern} w-full p-5 sm:p-6 border-b border-stone-200`}>
                      <div className={`w-11 h-11 bg-gradient-to-br ${service.gradient} rounded-xl flex items-center justify-center text-white mb-3 group-hover:scale-110 transition-transform duration-300`}>
                        <service.Icon size={23} aria-hidden="true" />
                      </div>
                      <h3 className="font-serif text-3xl text-emerald-950 mb-2">
                        {service.title}
                      </h3>
                      <p className="text-sm font-medium text-stone-600">
                        {service.subtitle}
                      </p>
                    </div>

                    {/* Card Body */}
                    <div className="p-4 sm:p-7">
                      <p className="text-stone-600 leading-relaxed mb-6">
                        {service.description}
                      </p>

                      {/* Features List */}
                      <div className="grid grid-cols-2 gap-3 mb-6">
                        {service.features.map((feature, idx) => (
                          <div key={idx} className="flex items-center gap-2 text-sm text-stone-600">
                            <div className="w-1.5 h-1.5 bg-emerald-600 rounded-full"></div>
                            <span>{feature}</span>
                          </div>
                        ))}
                      </div>

                      {/* CTA */}
                      <div className="flex items-center text-emerald-700 font-semibold group-hover:gap-2 transition-all">
                        <span>Launch Service</span>
                        <span className="ml-1 group-hover:ml-2 transition-all text-lg">→</span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>

              {/* Info Section */}
              <div className="rounded-2xl bg-[#eeefe5] px-5 py-8">
                <div className="max-w-3xl mx-auto text-center">
                  <h3 className="font-serif text-3xl text-emerald-950 mb-3">
                    Why Choose Our AI Services?
                  </h3>
                  <p className="text-stone-600 leading-relaxed mb-6">
                    Our intelligent tools are specifically designed for Uttarakhand tourism, combining local expertise with advanced AI technology to provide accurate, helpful, and culturally relevant information.
                  </p>
                  <div className="grid md:grid-cols-3 gap-6">
                    <div className="bg-white rounded-xl p-6 shadow-sm">
                      <div className="text-3xl mb-3">⚡</div>
                      <h4 className="font-semibold text-stone-800 mb-2">Instant Responses</h4>
                      <p className="text-sm text-stone-600">Get answers in seconds, not hours</p>
                    </div>
                    <div className="bg-white rounded-xl p-6 shadow-sm">
                      <div className="text-3xl mb-3">🌐</div>
                      <h4 className="font-semibold text-stone-800 mb-2">Multi-Language</h4>
                      <p className="text-sm text-stone-600">Available in 4+ languages</p>
                    </div>
                    <div className="bg-white rounded-xl p-6 shadow-sm">
                      <div className="text-3xl mb-3">🎯</div>
                      <h4 className="font-semibold text-stone-800 mb-2">Personalized</h4>
                      <p className="text-sm text-stone-600">Tailored to your preferences</p>
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-6">
              {/* Back Button with Service Info */}
              <div className="flex items-center justify-between">
                <button
                  onClick={() => setActiveService(null)}
                  className="flex items-center gap-2 text-stone-600 hover:text-emerald-700 font-medium transition-colors group"
                >
                  <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
                  <span>Back to All Services</span>
                </button>
                {activeServiceData && (
                  <div className="hidden md:flex items-center gap-3">
                    <div className={`w-10 h-10 bg-gradient-to-br ${activeServiceData.gradient} rounded-lg flex items-center justify-center text-xl`}>
                      <activeServiceData.Icon size={20} aria-hidden="true" className="text-white" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-stone-800">{activeServiceData.title}</h3>
                      <p className="text-sm text-stone-600">{activeServiceData.subtitle}</p>
                    </div>
                  </div>
                )}
              </div>

              {/* Service Content */}
              <div className="atlas-surface overflow-hidden">
                {activeService === 'chat' && (
                  <ChatInterface language={language} />
                )}
                {activeService === 'vision' && (
                  <div className="p-4 sm:p-7">
                    <ImageUpload language={language} />
                  </div>
                )}
                {activeService === 'itinerary' && (
                  <div className="p-4 sm:p-7">
                    <ItineraryForm language={language} />
                  </div>
                )}
                {activeService === 'emergency' && (
                  <div className="bg-stone-50 p-4 sm:p-7">
                    <div className="mb-6">
                      <h2 className="font-serif text-3xl text-emerald-950 mb-2">Emergency Services</h2>
                      <p className="text-stone-600 text-lg">Access critical safety information and weather updates</p>
                    </div>
                    
                    {/* Vertical Sections Layout */}
                    <div className="max-w-5xl mx-auto space-y-6">
                      {/* Weather Forecast Section */}
                      <WeatherWidget />
                      
                      {/* Emergency Alert with all sections */}
                      <EmergencyAlert />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <Footer />
    </div>
  );
}

export default ServicesPage;
