import { useEffect, useState } from 'react';
import { Coffee, Croissant, CupSoda, Leaf } from 'lucide-react';
import { getSafeImageUrl } from '../lib/supabase';

interface MenuItemThumbnailProps {
  imageUrl: string | null | undefined;
  name: string;
  category: string;
  size?: 'sm' | 'md' | 'lg';
}

export function MenuItemThumbnail({
  imageUrl,
  name,
  category,
  size = 'md',
}: MenuItemThumbnailProps) {
  const safeUrl = getSafeImageUrl(imageUrl);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [safeUrl]);

  const sizeClasses =
    size === 'sm'
      ? 'w-10 h-10 rounded-md'
      : size === 'lg'
        ? 'w-20 h-20 rounded-lg'
        : 'w-12 h-12 rounded-lg';

  const iconSize = size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-7 h-7' : 'w-5 h-5';

  if (safeUrl && !hasError) {
    return (
      <img
        src={safeUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setHasError(true)}
        className={`${sizeClasses} object-cover border border-neutral-200 bg-neutral-100 shrink-0`}
      />
    );
  }

  const renderCategoryIcon = () => {
    switch (category) {
      case 'Cold Drinks':
        return <CupSoda className={iconSize} />;
      case 'Tea & Matcha':
        return <Leaf className={iconSize} />;
      case 'Pastry':
        return <Croissant className={iconSize} />;
      default:
        return <Coffee className={iconSize} />;
    }
  };

  return (
    <div
      aria-label={name}
      className={`${sizeClasses} border border-neutral-200 bg-neutral-100 text-amber-800 flex items-center justify-center shrink-0`}
    >
      {renderCategoryIcon()}
    </div>
  );
}
