import React from 'react';
import {
  MapPin,
  Clock,
  Users,
  CheckCircle,
  XCircle,
  Info,
  Mountain
} from 'lucide-react';
import PlaceMap from './PlaceMap';
import type { Language } from '../../types';
import type { VisionAnalysisResponse } from '../../types/place';

interface PlaceInfoProps {
  result: VisionAnalysisResponse;
  imageUrl?: string;
  language: Language;
  onChoosePhoto: () => void;
}

const PlaceInfo: React.FC<PlaceInfoProps> = ({ result, imageUrl, language, onChoosePhoto }) => {
  if (!result.success) {
    return (
      <div className="bg-yellow-50 border border-yellow-200 text-yellow-700 px-4 py-3 rounded-lg">
        <p>{result.message || 'Failed to analyze image'}</p>
      </div>
    );
  }

  if (!result.identified || !result.data?.name || result.data.name === 'Unknown Place') {
    const english = language === 'english';
    return (
      <div role="status" className="rounded-xl border border-stone-200 bg-stone-50 p-5">
        <h3 className="text-lg font-semibold text-emerald-950">
          {english ? 'No clear landmark found' : 'जगह की पहचान नहीं हो पाई'}
        </h3>
        <p className="mt-1 text-stone-700">
          {english
            ? 'Try a wider photo showing a distinctive landmark or a sign with the place name clearly visible.'
            : 'ऐसी फ़ोटो चुनें जिसमें कोई विशिष्ट स्थल या जगह के नाम वाला बोर्ड साफ़ दिखाई दे।'}
        </p>
        <button type="button" onClick={onChoosePhoto} className="atlas-action mt-4">
          {english ? 'Choose another photo' : 'दूसरी फ़ोटो चुनें'}
        </button>
      </div>
    );
  }

  const data = result.data;

  const getCrowdLevelColor = (level: string) => {
    switch (level.toLowerCase()) {
      case 'low':
        return 'bg-green-100 text-green-700';
      case 'medium':
        return 'bg-yellow-100 text-yellow-700';
      case 'high':
        return 'bg-red-100 text-red-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };

  return (
    <div className="bg-white rounded-lg shadow-lg overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-600 to-green-600 text-white p-6">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-2">
              <Mountain className="w-6 h-6" />
              <h2 className="text-2xl font-bold">{data.name}</h2>
            </div>
            <span className="inline-block px-3 py-1 bg-emerald-800 rounded-full text-sm font-medium">
              ✓ Identified
            </span>
          </div>
          {imageUrl && (
            <img
              src={imageUrl}
              alt={data.name}
              className="w-24 h-24 rounded-lg object-cover shadow-md"
            />
          )}
        </div>
      </div>

      <div className="p-6 space-y-6">
        {/* Description */}
        {data.description && (
          <div>
            <h3 className="text-lg font-semibold text-gray-800 mb-2 flex items-center gap-2">
              <Info className="w-5 h-5 text-blue-600" />
              Description
            </h3>
            <p className="text-gray-600 leading-relaxed">{data.description}</p>
          </div>
        )}

        {/* History */}
        {data.history && (
          <div>
            <h3 className="text-lg font-semibold text-gray-800 mb-2 flex items-center gap-2">
              <Info className="w-5 h-5 text-blue-600" />
              History
            </h3>
            <p className="text-gray-600 leading-relaxed">{data.history}</p>
          </div>
        )}

        {/* Best Time to Visit */}
        {data.best_time_to_visit && (
          <div className="flex items-center gap-3 p-4 bg-blue-50 rounded-lg">
            <Clock className="w-5 h-5 text-blue-600" />
            <div>
              <p className="font-medium text-gray-800">Best Time to Visit</p>
              <p className="text-gray-600">{data.best_time_to_visit}</p>
            </div>
          </div>
        )}

        {/* Crowd Level */}
        {data.crowd_level && (
          <div className="flex items-center gap-3 p-4 bg-gray-50 rounded-lg">
            <Users className="w-5 h-5 text-gray-600" />
            <div className="flex-1">
              <p className="font-medium text-gray-800">Crowd Level</p>
              <span
                className={`inline-block px-3 py-1 rounded-full text-sm font-medium mt-1 ${getCrowdLevelColor(
                  data.crowd_level
                )}`}
              >
                {data.crowd_level}
              </span>
            </div>
          </div>
        )}

        {/* Nearby Places */}
        {data.nearby_places && data.nearby_places.length > 0 && (
          <div>
            <h3 className="text-lg font-semibold text-gray-800 mb-3 flex items-center gap-2">
              <MapPin className="w-5 h-5 text-green-600" />
              Nearby Places
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {data.nearby_places.map((place, index) => (
                <div
                  key={index}
                  className="p-3 bg-green-50 rounded-lg border border-green-200"
                >
                  <p className="text-gray-700">{place}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Do's and Don'ts */}
        {data.dos_and_donts && data.dos_and_donts.length > 0 && (
          <div>
            <h3 className="text-lg font-semibold text-gray-800 mb-3">
              Do's & Don'ts
            </h3>
            <div className="space-y-2">
              {data.dos_and_donts.map((item, index) => {
                const isDo = item.toLowerCase().startsWith('do') || item.toLowerCase().includes('should');
                return (
                  <div
                    key={index}
                    className={`flex items-start gap-3 p-3 rounded-lg ${
                      isDo
                        ? 'bg-green-50 border border-green-200'
                        : 'bg-red-50 border border-red-200'
                    }`}
                  >
                    {isDo ? (
                      <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                    )}
                    <p className="text-gray-700">{item}</p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Map */}
        {data.name && (
          <div>
            <PlaceMap
              placeName={data.name}
              locality={data.location || data.district}
              nearbyPlaces={data.nearby_places}
            />
          </div>
        )}
      </div>
    </div>
  );
};

export default PlaceInfo;

