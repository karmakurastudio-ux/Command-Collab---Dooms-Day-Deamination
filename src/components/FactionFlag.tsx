import React from 'react';
import type { FactionId } from '../geo/factions';

interface FactionFlagProps {
  faction: FactionId;
  className?: string;
}

export const FactionFlag: React.FC<FactionFlagProps> = ({ faction, className = 'w-6 h-4' }) => {
  switch (faction) {
    case 'usa':
      return (
        <svg viewBox="0 0 36 24" className={`${className} rounded-[2px] shrink-0`} aria-label="USA Flag">
          <rect width="36" height="24" fill="#B91C1C" />
          <rect y="2" width="36" height="2" fill="#F8FAFC" />
          <rect y="6" width="36" height="2" fill="#F8FAFC" />
          <rect y="10" width="36" height="2" fill="#F8FAFC" />
          <rect y="14" width="36" height="2" fill="#F8FAFC" />
          <rect y="18" width="36" height="2" fill="#F8FAFC" />
          <rect y="22" width="36" height="2" fill="#F8FAFC" />
          <rect width="16" height="13" fill="#1E3A8A" />
          <circle cx="3.5" cy="3" r="0.9" fill="#F8FAFC" />
          <circle cx="8" cy="3" r="0.9" fill="#F8FAFC" />
          <circle cx="12.5" cy="3" r="0.9" fill="#F8FAFC" />
          <circle cx="5.75" cy="6.5" r="0.9" fill="#F8FAFC" />
          <circle cx="10.25" cy="6.5" r="0.9" fill="#F8FAFC" />
          <circle cx="3.5" cy="10" r="0.9" fill="#F8FAFC" />
          <circle cx="8" cy="10" r="0.9" fill="#F8FAFC" />
          <circle cx="12.5" cy="10" r="0.9" fill="#F8FAFC" />
        </svg>
      );

    case 'eu':
      return (
        <svg viewBox="0 0 36 24" className={`${className} rounded-[2px] shrink-0`} aria-label="EU Flag">
          <rect width="36" height="24" fill="#1D4ED8" />
          {Array.from({ length: 12 }).map((_, i) => {
            const a = (i * Math.PI * 2) / 12;
            const cx = 18 + Math.cos(a) * 7;
            const cy = 12 + Math.sin(a) * 7;
            return <circle key={i} cx={cx} cy={cy} r="1.1" fill="#FACC15" />;
          })}
        </svg>
      );

    case 'china':
      return (
        <svg viewBox="0 0 36 24" className={`${className} rounded-[2px] shrink-0`} aria-label="China Flag">
          <rect width="36" height="24" fill="#DC2626" />
          <polygon points="7,3.2 8.1,6.5 11.5,6.5 8.8,8.5 9.8,11.8 7,9.8 4.2,11.8 5.2,8.5 2.5,6.5 5.9,6.5" fill="#FACC15" />
          <circle cx="13.5" cy="3.5" r="1" fill="#FACC15" />
          <circle cx="15.5" cy="6" r="1" fill="#FACC15" />
          <circle cx="15.5" cy="9.2" r="1" fill="#FACC15" />
          <circle cx="13.5" cy="11.5" r="1" fill="#FACC15" />
        </svg>
      );

    case 'japan':
      return (
        <svg viewBox="0 0 36 24" className={`${className} rounded-[2px] shrink-0`} aria-label="Japan Flag">
          <rect width="36" height="24" fill="#F8FAFC" />
          <circle cx="18" cy="12" r="6.2" fill="#DC2626" />
        </svg>
      );

    case 'russia':
      return (
        <svg viewBox="0 0 36 24" className={`${className} rounded-[2px] shrink-0`} aria-label="Russia Flag">
          <rect width="36" height="8" fill="#F8FAFC" />
          <rect y="8" width="36" height="8" fill="#1D4ED8" />
          <rect y="16" width="36" height="8" fill="#DC2626" />
        </svg>
      );

    case 'dprk':
      return (
        <svg viewBox="0 0 36 24" className={`${className} rounded-[2px] shrink-0`} aria-label="North Korea Flag">
          <rect width="36" height="24" fill="#1D4ED8" />
          <rect y="4" width="36" height="16" fill="#F8FAFC" />
          <rect y="5" width="36" height="14" fill="#DC2626" />
          <circle cx="12" cy="12" r="5" fill="#F8FAFC" />
          <polygon
            points="12,7.6 13.1,10.7 16.4,10.7 13.7,12.6 14.7,15.8 12,13.9 9.3,15.8 10.3,12.6 7.6,10.7 10.9,10.7"
            fill="#DC2626"
          />
        </svg>
      );
  }
};
