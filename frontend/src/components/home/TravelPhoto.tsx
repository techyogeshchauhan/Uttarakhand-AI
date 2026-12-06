import { Camera } from 'lucide-react';

import { destinationPhotos } from '../../utils/destinationPhotos';

const photos = {
  kedarnath: destinationPhotos[0],
  valley: destinationPhotos[1],
  nainital: destinationPhotos[2],
};

interface TravelPhotoProps {
  photo: keyof typeof photos;
  title: string;
  detail: string;
  tall?: boolean;
}

export default function TravelPhoto({ photo, title, detail, tall }: TravelPhotoProps) {
  const { src, credit, license, source } = photos[photo];
  return (
    <figure className={`relative isolate flex items-end overflow-hidden rounded-2xl bg-emerald-950 text-white ${tall ? 'min-h-80 lg:min-h-[29rem]' : 'min-h-72'}`}>
      <img src={src} alt="" loading="lazy"
        className="absolute inset-0 -z-20 h-full w-full object-cover" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/90 via-transparent to-transparent" />
      <figcaption className="w-full p-6 sm:p-8">
        <p className="mb-1 text-sm font-medium text-white">{detail}</p>
        <h3 className="font-serif text-3xl leading-tight sm:text-4xl">{title}</h3>
        <a href={source} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-2 text-xs text-stone-200 underline decoration-white/50 underline-offset-4 hover:text-white">
          <Camera size={13} aria-hidden="true" />{credit} · {license}
        </a>
      </figcaption>
    </figure>
  );
}
