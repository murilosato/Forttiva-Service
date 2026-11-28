import React from 'react';

interface ForttivaLogoProps {
  variant?: 'light' | 'dark' | 'card';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showSlogan?: boolean;
  showIconOnly?: boolean;
  className?: string;
}

export const ForttivaLogo: React.FC<ForttivaLogoProps> = ({
  variant = 'light',
  size = 'md',
  showIconOnly = false,
  className = ''
}) => {
  // Height mappings for the official logo
  const heightMap = {
    sm: 'h-7 sm:h-8',
    md: 'h-9 sm:h-10',
    lg: 'h-12 sm:h-14',
    xl: 'h-16 sm:h-20'
  };

  const iconContainerMap = {
    sm: 'w-7 h-7',
    md: 'w-9 h-9',
    lg: 'w-12 h-12',
    xl: 'w-16 h-16'
  };

  // If icon-only is requested (e.g. collapsed sidebar or compact avatar)
  if (showIconOnly) {
    return (
      <div className={`overflow-hidden relative rounded-xl bg-[#2d1106] border border-[#e9c79b]/25 inline-flex items-center justify-center shadow-sm shrink-0 ${iconContainerMap[size]} ${className}`}>
        <img 
          src="/assets/aistudio/forttiva-icon-dark.png" 
          alt="Forttiva" 
          className="w-full h-full object-cover select-none" 
        />
      </div>
    );
  }

  const cardPaddingMap = {
    sm: 'px-3 py-1.5 rounded-xl',
    md: 'px-4 py-2.5 rounded-2xl',
    lg: 'px-6 py-3.5 rounded-3xl',
    xl: 'px-8 py-4 rounded-3xl'
  };

  // When on a dark surface (variant='light'), display the official dark-background Forttiva logo natively
  if (variant === 'light') {
    return (
      <div className={`inline-flex items-center justify-center select-none transition-transform ${className}`}>
        <img 
          src="/assets/aistudio/forttiva-logo-dark-bg.png" 
          alt="Forttiva Serviços" 
          className={`${heightMap[size]} w-auto object-contain`} 
        />
      </div>
    );
  }

  // Highlight card variant (e.g. Login hero)
  if (variant === 'card') {
    return (
      <div className={`inline-flex items-center justify-center bg-[#f4eddf] shadow-xl border border-[#e9c79b]/60 select-none transition-transform ${cardPaddingMap[size]} ${className}`}>
        <img 
          src="/assets/aistudio/forttiva-logo-light-bg.png" 
          alt="Forttiva Serviços" 
          className={`${heightMap[size]} w-auto object-contain`} 
        />
      </div>
    );
  }

  // On light surfaces (e.g. reports, white modals)
  return (
    <div className={`inline-flex items-center select-none ${className}`}>
      <img 
        src="/assets/aistudio/forttiva-logo-light-bg.png" 
        alt="Forttiva Serviços" 
        className={`${heightMap[size]} w-auto object-contain`} 
      />
    </div>
  );
};

export default ForttivaLogo;
