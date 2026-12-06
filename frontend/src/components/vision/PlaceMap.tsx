import React from 'react';
import MapView from '../common/MapView';

interface PlaceMapProps {
  placeName: string;
  locality?: string;
  latitude?: number;
  longitude?: number;
  nearbyPlaces?: string[];
}

const PlaceMap: React.FC<PlaceMapProps> = ({ placeName, locality, latitude, longitude, nearbyPlaces = [] }) => {
  return (
    <div className="space-y-4">
      <MapView key={placeName} location={placeName} locality={locality} latitude={latitude} longitude={longitude} zoom={16} />

      {nearbyPlaces && nearbyPlaces.length > 0 && (
        <div className="bg-green-50 border border-green-200 rounded-lg p-4">
          <h4 className="font-semibold text-green-900 mb-3 flex items-center gap-2">
            <span>🧭</span>
            Nearby Places to Visit:
          </h4>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
            {nearbyPlaces.map((place, index) => (
              <button
                key={index}
                onClick={() => {
                  window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place + ', Uttarakhand')}`, '_blank');
                }}
                className="px-3 py-2 bg-white text-green-700 rounded-lg text-sm border border-green-300 hover:bg-green-100 transition-colors text-left"
              >
                📍 {place}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <h4 className="font-semibold text-blue-900 mb-2">🚗 How to Reach:</h4>
        <div className="space-y-2 text-sm text-gray-700">
          <p>• <strong>By Air:</strong> Nearest airport - Jolly Grant Airport, Dehradun</p>
          <p>• <strong>By Train:</strong> Major railway stations - Haridwar, Dehradun, Kathgodam</p>
          <p>• <strong>By Road:</strong> Well connected by state and private buses</p>
        </div>
      </div>
    </div>
  );
};

export default PlaceMap;
