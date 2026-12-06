import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpRight, ChevronDown, Globe, LogOut, Menu, X } from 'lucide-react';
import type { Language } from '../../types';
import { commonTranslations } from '../../utils/translations';

interface NavbarProps {
  showAuth?: boolean;
  currentLanguage?: Language;
  onLanguageChange?: (lang: Language) => void;
}

export default function Navbar({ showAuth = true, currentLanguage = 'english', onLanguageChange }: NavbarProps) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [panel, setPanel] = useState<'navigation' | 'account' | null>(null);
  const header = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const user = JSON.parse(localStorage.getItem('user') || 'null');
  const english = currentLanguage === 'english';
  const { nav } = commonTranslations[currentLanguage];
  const links = [
    ['/', nav.home], ['/services', nav.services], ['/explore', nav.explore],
    ['/languages', english ? 'Local Languages' : 'पहाड़ी बोली'],
  ];
  const accountLinks = [
    ['/profile', english ? 'My profile' : 'मेरी प्रोफ़ाइल'],
    ['/history', english ? 'Chat history' : 'चैट इतिहास'],
    ['/activity/dashboard', english ? 'Activity dashboard' : 'गतिविधि डैशबोर्ड'],
    ['/activity/history', english ? 'Activity history' : 'गतिविधि इतिहास'],
  ];

  useEffect(() => setPanel(null), [pathname]);
  useEffect(() => {
    if (!panel) return;
    const outside = (event: PointerEvent) => {
      if (!header.current?.contains(event.target as Node)) setPanel(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPanel(null);
        trigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [panel]);

  function logout() {
    for (const key of ['user', 'authToken', 'tokenTimestamp']) localStorage.removeItem(key);
    setPanel(null);
    navigate('/');
  }

  const primaryLinks = links.map(([to, label]) => (
    <NavLink key={to} to={to} end onClick={() => setPanel(null)}
      className={({ isActive }) => `atlas-nav-link ${isActive || (to === '/explore' && pathname === '/dashboard') ? 'atlas-nav-current' : ''}`}>
      {label}
    </NavLink>
  ));
  const access = user ? (
    <>
      <div className="border-b border-stone-200 px-3 py-2">
        <p className="truncate font-semibold">{user.name}</p>
        <p className="truncate text-sm text-stone-600">{user.email}</p>
      </div>
      {accountLinks.map(([to, label]) => <NavLink className="atlas-nav-link" key={to} to={to} onClick={() => setPanel(null)}>{label}</NavLink>)}
      <button className="atlas-nav-link text-red-800" onClick={logout}><LogOut size={16} />{nav.logout}</button>
    </>
  ) : (
    <>
      <Link className="atlas-nav-link" to="/login">{nav.login}</Link>
      <Link className="atlas-action" to="/login" state={{ mode: 'signup' }}>{nav.signup}</Link>
    </>
  );

  return (
    <header ref={header} className="sticky top-0 z-40 flex-none border-b border-stone-200 bg-white text-emerald-950">
      <div className="border-b border-stone-200 bg-[#f6f4ec]">
        <div className="atlas-wrap grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 py-2 sm:grid-cols-[auto_minmax(0,1fr)_auto] md:py-3 lg:grid-cols-[1fr_auto_1fr]">
          <div className="flex items-center gap-3 sm:gap-4">
            <img src="/images/uttarakhand-seal.png" width="48" height="48" alt="Government of Uttarakhand" className="h-10 w-auto sm:h-12" />
            <img src="/images/government-of-india.png" width="90" height="40" alt="Government of India" className="hidden h-9 w-auto border-l border-stone-300 pl-3 md:block lg:h-10" />
          </div>
          <div className="min-w-0 sm:text-center">
            <p lang="hi" className="text-base font-semibold leading-snug text-emerald-950 sm:text-xl lg:text-2xl">उत्तराखंड पर्यटन विकास बोर्ड</p>
            <p className="mt-0.5 text-xs leading-snug text-stone-700 sm:text-sm">Uttarakhand Tourism Development Board</p>
          </div>
          <div className="hidden items-center justify-self-end gap-2 sm:flex lg:gap-3">
            <span className="h-[60px] w-[52px] shrink-0 overflow-hidden rounded-md bg-white ring-1 ring-black/10 lg:h-[72px] lg:w-16">
              <img className="h-full w-full origin-top scale-110 object-cover object-top" src="https://upload.wikimedia.org/wikipedia/commons/1/1a/Official_Photograph_of_Prime_Minister_Narendra_Modi_Portrait_%28crop%29.png" alt="Narendra Modi" />
            </span>
            <span className="h-[60px] w-[52px] shrink-0 overflow-hidden rounded-md bg-white ring-1 ring-black/10 lg:h-[72px] lg:w-16">
              <img className="h-full w-full origin-top scale-125 object-cover object-top" src="https://cdnbbsr.s3waas.gov.in/s38208974663db80265e9bfe7b222dcb18/uploads/bfi_thumb/202503101471645722-r2n83af4sbb6aenhlv6l8285ut2p68mbj6k917qnc0.jpg" alt="Pushkar Singh Dhami" />
            </span>
            <a href="https://uttarakhandtourism.gov.in/" target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-1 border-l border-stone-300 pl-2 text-xs font-semibold text-emerald-900 hover:underline lg:pl-3">
              {english ? 'Official Tourism' : 'आधिकारिक पर्यटन'}<ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
      <div className="atlas-wrap relative flex min-h-16 items-center justify-between gap-2">
        <Link to="/" className="flex items-center gap-2" aria-label="Uttarakhand Tourism home">
          <img src="/images/uttarakhand-tourism-mark.png" alt="" width="246" height="180" className="h-8 w-auto shrink-0 sm:h-10" />
          <span className="font-serif text-lg leading-none sm:text-2xl">Uttarakhand<span className="hidden sm:inline"> Tourism</span></span>
        </Link>
        <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex">{primaryLinks}</nav>
        <div className="flex items-center gap-1 sm:gap-2">
          {onLanguageChange && <label className="inline-flex min-h-10 items-center gap-1 rounded-full border border-stone-200 px-2">
            <Globe size={15} aria-hidden="true" className="hidden sm:block" />
            <select aria-label="Language" value={currentLanguage} onChange={e => onLanguageChange(e.target.value as Language)} className="bg-transparent text-sm">
              <option value="english">English</option><option value="hindi">हिंदी</option>
              <option value="garhwali">गढ़वाली</option><option value="kumaoni">कुमाऊँनी</option>
            </select>
          </label>}
          {showAuth && <div className="hidden items-center gap-1 lg:flex">
            {user ? <button aria-expanded={panel === 'account'} aria-controls="account-links" onClick={e => { trigger.current = e.currentTarget; setPanel(panel === 'account' ? null : 'account'); }} className="atlas-nav-link">
              {user.avatar && <img src={user.avatar} alt="" className="h-7 w-7 rounded-full object-cover" />}
              <span className="max-w-24 truncate">{user.name}</span><ChevronDown size={14} />
            </button> : access}
          </div>}
          <button aria-expanded={panel === 'navigation'} aria-label="Toggle menu" aria-controls="mobile-links" className="grid h-10 w-10 place-items-center rounded-full border border-stone-200 lg:hidden"
            onClick={e => { trigger.current = e.currentTarget; setPanel(panel === 'navigation' ? null : 'navigation'); }}>
            {panel === 'navigation' ? <X size={19} /> : <Menu size={19} />}
          </button>
        </div>
        {panel === 'account' && <nav id="account-links" aria-label="Account" className="atlas-menu hidden w-64 lg:grid">{access}</nav>}
        {panel === 'navigation' && <nav id="mobile-links" aria-label="Mobile navigation" className="atlas-menu left-4 grid lg:hidden">
          {primaryLinks}
          <a href="https://uttarakhandtourism.gov.in/" target="_blank" rel="noreferrer" className="atlas-nav-link sm:hidden">{english ? 'Official Tourism' : 'आधिकारिक पर्यटन'}<ArrowUpRight size={14} /></a>
          {showAuth && <div className="mt-1 grid gap-1 border-t border-stone-200 pt-2">{access}</div>}
        </nav>}
      </div>
    </header>
  );
}
