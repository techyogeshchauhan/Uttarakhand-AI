import { useState } from 'react';
import { Minus, Plus, MapPin } from 'lucide-react';
import type { Language } from '../../types';
import TravelPhoto from './TravelPhoto';

const regions = [
  { en: ['Garhwal', 'Pilgrimage towns and Himalayan valleys', 'Badrinath', 'Kedarnath', 'Gangotri', 'Yamunotri'],
    hi: ['गढ़वाल', 'तीर्थस्थल और हिमालयी घाटियाँ', 'बद्रीनाथ', 'केदारनाथ', 'गंगोत्री', 'यमुनोत्री'] },
  { en: ['Kumaon', 'Lakes and hill stations', 'Nainital', 'Ranikhet', 'Almora', 'Munsiyari'],
    hi: ['कुमाऊँ', 'झीलें और पहाड़ी नगर', 'नैनीताल', 'रानीखेत', 'अल्मोड़ा', 'मुनस्यारी'] },
  { en: ['Terai', 'Forests and wildlife sanctuaries', 'Jim Corbett', 'Rajaji National Park'],
    hi: ['तराई', 'वन और वन्यजीव अभयारण्य', 'जिम कॉर्बेट', 'राजाजी राष्ट्रीय उद्यान'] },
];

export default function UttarakhandMap({ language }: { language: Language }) {
  const [open, setOpen] = useState<number | null>(0);
  const english = language === 'english';

  return (
    <section aria-labelledby="region-heading" className="border-y border-stone-200 bg-[#f5f3eb]">
      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-12 sm:px-8 md:py-20 lg:grid-cols-[1.12fr_1fr] lg:gap-16">
        <div className="lg:col-start-2 lg:row-start-1">
          <h2 id="region-heading" className="mb-7 font-serif text-4xl leading-tight text-emerald-950 sm:text-5xl">
            {english ? 'Explore by region' : 'क्षेत्र के अनुसार घूमें'}
          </h2>
          <div className="border-t border-stone-300">
            {regions.map((region, index) => {
              const [name, description, ...attractions] = english ? region.en : region.hi;
              const expanded = open === index;
              return (
                <div key={region.en[0]} className="border-b border-stone-300">
                  <h3>
                    <button type="button" aria-expanded={expanded} aria-controls={`region-${index}`}
                      onClick={() => setOpen(expanded ? null : index)}
                      className="flex w-full items-center justify-between gap-4 py-5 text-left text-2xl font-semibold text-emerald-950 hover:text-emerald-700">
                      {name}
                      {expanded ? <Minus size={20} aria-hidden="true" /> : <Plus size={20} aria-hidden="true" />}
                    </button>
                  </h3>
                  <div id={`region-${index}`} hidden={!expanded} className="pb-5">
                    <p className="mb-4 text-stone-600">{description}</p>
                    <ul className="flex flex-wrap gap-x-5 gap-y-2">
                      {attractions.map(place => <li key={place} className="flex items-center gap-1.5 text-sm font-medium text-emerald-900">
                        <MapPin size={15} aria-hidden="true" />{place}
                      </li>)}
                    </ul>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <div className="grid lg:col-start-1 lg:row-start-1">
          <TravelPhoto photo="valley" tall title={english ? 'Valley of Flowers' : 'फूलों की घाटी'} detail={english ? 'Chamoli, Garhwal' : 'चमोली, गढ़वाल'} />
        </div>
      </div>
    </section>
  );
}
