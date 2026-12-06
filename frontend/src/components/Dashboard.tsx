import { useNavigate } from 'react-router-dom';
import Navbar from './common/Navbar';
import PremiumHeroSlider from './explore/PremiumHeroSlider';
import NaturalCategoryCards from './explore/NaturalCategoryCards';
import DestinationShowcaseNew from './explore/DestinationShowcaseNew';
import Footer from './common/Footer';
import type { Language } from '../types';


interface DashboardProps {
  language?: Language;
  onLanguageChange?: (lang: Language) => void;
}

function Dashboard({ language = 'english', onLanguageChange }: DashboardProps) {
  const navigate = useNavigate();

  return (
    <div className="atlas-page">
      {/* Fixed Navbar */}
      <Navbar 
        currentLanguage={language}
        onLanguageChange={onLanguageChange}
      />
      
      {/* Premium Hero Slider */}
      <div>
        <PremiumHeroSlider />
      </div>
      
      {/* Natural Category Cards */}
      <NaturalCategoryCards />

      {/* Destination Showcase */}
      <div className="bg-white py-12 md:py-16">
        <div className="atlas-wrap">
          <DestinationShowcaseNew />
        </div>
      </div>
      
      {/* Call to Action Section */}
      <div className="bg-[#eeefe5] py-12">
        <div className="container mx-auto px-6 max-w-4xl text-center">
          <h2 className="atlas-heading mb-4">
            Need Travel Assistance?
          </h2>
          <p className="text-lg text-stone-600 mb-8">
            Access our AI-powered services for personalized travel planning, place recognition, and emergency support
          </p>
          <button
            onClick={() => navigate('/services')}
            className="atlas-action"
          >
            Explore AI Services
          </button>
        </div>
      </div>

      {/* Footer */}
      <Footer />
    </div>
  );
}

export default Dashboard;
