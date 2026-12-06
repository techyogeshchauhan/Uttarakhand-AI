import { Link } from 'react-router-dom';

const NotFound: React.FC = () => (
  <div className="min-h-screen flex items-center justify-center bg-[#f5f3eb] px-6">
    <div className="atlas-surface max-w-lg p-8 text-center md:p-12">
      <p className="text-7xl font-black text-emerald-800/20 mb-2">404</p>
      <h1 className="font-serif text-4xl leading-tight text-emerald-950 mb-2">This trail doesn't lead anywhere</h1>
      <p className="text-stone-600 mb-6">The page you were looking for does not exist. यह पेज मौजूद नहीं है।</p>
      <div className="flex justify-center gap-3">
        <Link to="/" className="px-5 py-2.5 rounded-lg bg-emerald-700 text-white font-semibold hover:bg-emerald-800">
          Go home
        </Link>
        <Link to="/services" className="px-5 py-2.5 rounded-lg border border-stone-300 text-stone-700 hover:bg-white">
          AI Services
        </Link>
      </div>
    </div>
  </div>
);

export default NotFound;
