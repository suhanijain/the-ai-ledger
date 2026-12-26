import { BookOpen } from 'lucide-react';
import { useState } from 'react';
import type { ImageKey } from '../../shared/types';
import { GENERATED_IMAGES } from '../lib/safeUrl';

interface EditorialImageProps {
  imageKey: ImageKey;
  aspectClass?: string;
  showCaption?: boolean;
  className?: string;
}

export function EditorialImage({
  imageKey,
  aspectClass = 'aspect-[16/9]',
  showCaption = false,
  className = '',
}: EditorialImageProps) {
  const [failed, setFailed] = useState(false);
  const meta = GENERATED_IMAGES[imageKey];

  return (
    <figure className={`m-0 ${className}`}>
      <div
        className={`relative w-full overflow-hidden rounded-sm bg-[#F2EFE9] dark:bg-[#1B1D24] border border-[#DEDAD0] dark:border-[#2A2D36] ${aspectClass}`}
      >
        {!failed ? (
          <img
            src={meta.src}
            alt={meta.alt}
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#F2EFE9] to-[#DEDAD0] dark:from-[#1B1D24] dark:to-[#242731] p-6 text-center text-[#52525B] dark:text-[#A1A1AA]">
            <BookOpen className="h-6 w-6 opacity-70" />
            <span className="text-xs">{meta.caption}</span>
          </div>
        )}
      </div>
      {showCaption && (
        <figcaption className="mt-2 font-display text-xs italic text-[#71717A] dark:text-[#A1A1AA]">
          {meta.caption}
        </figcaption>
      )}
    </figure>
  );
}
