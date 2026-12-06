import React from 'react';
import { ExternalLink, Globe, Info, Mail } from 'lucide-react';

// Details as published on https://vedtrust.org/ (the site lists no phone, email,
// address or social media accounts, so the footer links to its pages instead)
const VTRUST = {
  name: 'VTRUST Foundation',
  fullName: 'Ved Transformative Research and Universal Science and Technology Foundation',
  tagline: 'AI & computer science. Research for public benefit.',
  website: 'https://vedtrust.org/',
  about: 'https://vedtrust.org/about',
  contact: 'https://vedtrust.org/contact',
};

const QUICK_LINKS = [
  { label: 'Official Tourism Portal', href: 'https://uttarakhandtourism.gov.in/' },
  { label: 'Explore Destinations', href: 'https://uttarakhandtourism.gov.in/destination' },
  { label: 'Activities & Adventures', href: 'https://uttarakhandtourism.gov.in/activities' },
  { label: 'Accommodation', href: 'https://uttarakhandtourism.gov.in/accommodation' },
];

const FOUNDATION_LINKS = [
  { label: 'Website', value: 'vedtrust.org', href: VTRUST.website, icon: Globe },
  { label: 'About the Foundation', value: 'Mission & work', href: VTRUST.about, icon: Info },
  { label: 'Get in touch', value: 'Contact form', href: VTRUST.contact, icon: Mail },
];

const linkClass =
  'text-sm text-stone-400 hover:text-emerald-400 hover:translate-x-1 transition-all duration-200 flex items-center gap-2';

const Footer: React.FC = () => {
  return (
    <footer className="bg-[#102923] text-stone-300 mt-auto relative overflow-hidden">
      <div className="atlas-wrap py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 mb-10">
          {/* About - VTRUST Foundation */}
          <div className="lg:col-span-2 lg:pr-8">
            <a
              href={VTRUST.website}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
              aria-label={`${VTRUST.name} website`}
            >
              <img src="/images/vtrust-foundation.svg" alt="VTRUST Foundation" width="196" height="56" className="block h-auto max-w-full rounded-md" />
            </a>
            <p className="text-xs text-stone-300 mt-1 mb-3">{VTRUST.fullName}</p>
            <p className="text-sm text-emerald-400 font-medium mb-1">{VTRUST.tagline}</p>
            <p className="text-sm text-stone-400 font-medium mb-4">देवभूमि • Land of Gods</p>
            <p className="text-sm text-stone-400 leading-relaxed max-w-xl">
              An AI-powered companion for Uttarakhand developed with {VTRUST.name}, a non-profit research
              institution advancing artificial intelligence and computer science research for public
              benefit, blending data science with the spiritual-cultural ethos of the Land of Gods.
            </p>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="font-serif text-2xl text-white mb-5 border-b border-stone-700 pb-2">Quick Links</h4>
            <ul className="space-y-3">
              {QUICK_LINKS.map((link) => (
                <li key={link.href}>
                  <a href={link.href} target="_blank" rel="noopener noreferrer" className={linkClass}>
                    <ExternalLink className="w-3.5 h-3.5 text-emerald-500" />
                    <span>{link.label}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Foundation contact */}
          <div>
            <h4 className="font-serif text-2xl text-white mb-5 border-b border-stone-700 pb-2">Contact Us</h4>
            <ul className="space-y-4">
              {FOUNDATION_LINKS.map(({ label, value, href, icon: Icon }) => (
                <li key={href}>
                  <a href={href} target="_blank" rel="noopener noreferrer" className="flex items-start gap-3 group">
                    <span className="w-9 h-9 bg-emerald-900/30 rounded-lg flex items-center justify-center flex-shrink-0 group-hover:bg-emerald-800/40 transition-colors">
                      <Icon className="w-4 h-4 text-emerald-400" />
                    </span>
                    <span>
                      <span className="block text-xs text-stone-300 mb-0.5">{label}</span>
                      <span className="block text-sm font-medium text-stone-200 group-hover:text-emerald-400 transition-colors">
                        {value}
                      </span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Bottom Bar - Credits */}
        <div className="border-t border-stone-700/50 pt-8">
          <div className="text-center">
            <p className="text-sm text-stone-400 font-medium">
              Designed & Developed by{' '}
              <a
                href={VTRUST.website}
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-400 font-semibold hover:text-emerald-300"
              >
                {VTRUST.name}
              </a>
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
