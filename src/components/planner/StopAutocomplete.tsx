import React, {useEffect, useId, useMemo, useRef, useState} from 'react';
import {MapPin, X} from 'lucide-react';
import type {LanguageCode, Stop} from '../../models/types';
import {getLocalizedStopName, searchStops} from '../../lib/localized';

interface StopAutocompleteProps {
  label: string;
  placeholder: string;
  stops: Stop[];
  selectedStopId: string;
  onSelectStop: (stopId: string) => void;
  language: LanguageCode;
  excludeStopId?: string;
  variant?: 'origin' | 'destination';
  hideLabel?: boolean;
}

export const StopAutocomplete: React.FC<StopAutocompleteProps> = ({
  label,
  placeholder,
  stops,
  selectedStopId,
  onSelectStop,
  language,
  excludeStopId,
  variant = 'destination',
  hideLabel = false,
}) => {
  const inputId = useId();
  const listId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);

  const selectedStop = useMemo(
    () => stops.find((s) => s.id === selectedStopId) ?? null,
    [stops, selectedStopId]
  );

  const [query, setQuery] = useState(
    selectedStop ? getLocalizedStopName(selectedStop, language) : ''
  );
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (selectedStop) {
      setQuery(getLocalizedStopName(selectedStop, language));
    } else {
      setQuery('');
    }
  }, [selectedStop, language]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        if (selectedStop) {
          setQuery(getLocalizedStopName(selectedStop, language));
        }
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [selectedStop, language]);

  const matches = useMemo(() => {
    const found = searchStops(stops, query, true);
    return found.filter((s) => s.id !== excludeStopId).slice(0, 8);
  }, [stops, query, excludeStopId]);

  const handleChoose = (stop: Stop) => {
    onSelectStop(stop.id);
    setQuery(getLocalizedStopName(stop, language));
    setOpen(false);
  };

  const handleClear = () => {
    onSelectStop('');
    setQuery('');
    setOpen(true);
  };

  return (
    <div ref={containerRef} className="relative">
      <label
        htmlFor={inputId}
        className={
          hideLabel
            ? 'sr-only'
            : 'block text-xs font-semibold text-[#6B7280] mb-1.5'
        }
      >
        {label}
      </label>
      <div className="relative flex items-center">
        {variant === 'origin' ? (
          <span
            aria-hidden="true"
            className="w-3.5 h-3.5 rounded-full border-[2.5px] border-[#202124] bg-white absolute left-3.5 pointer-events-none"
          />
        ) : (
          <MapPin
            className="w-4 h-4 text-[#D92332] absolute left-3.5 pointer-events-none"
            aria-hidden="true"
          />
        )}
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            if (selectedStopId) {
              onSelectStop('');
            }
            setOpen(true);
          }}
          placeholder={placeholder}
          autoComplete="off"
          className="w-full min-h-[48px] rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white pl-10 pr-9 py-2.5 text-sm font-medium text-[#202124] placeholder:text-[#9298A2] placeholder:font-normal focus:border-[#D92332] focus:ring-2 focus:ring-[#FFF0F1] transition-colors"
        />
        {query && (
          <button
            type="button"
            onClick={handleClear}
            aria-label={`Clear ${label}`}
            className="absolute right-2 p-1.5 rounded-lg text-[#9298A2] hover:text-[#202124] hover:bg-[#E9E9EC]/60"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 mt-1.5 z-30 max-h-64 overflow-y-auto rounded-[14px] border border-[#E9E9EC] bg-white shadow-xl divide-y divide-[#E9E9EC]"
        >
          {matches.length === 0 ? (
            <li className="px-4 py-3 text-xs text-[#6B7280]">
              No matching KMT stops found. Try English, Marathi, or Hindi spelling.
            </li>
          ) : (
            matches.map((stop) => (
              <li key={stop.id} role="option" aria-selected={stop.id === selectedStopId}>
                <button
                  type="button"
                  onClick={() => handleChoose(stop)}
                  className="w-full text-left px-4 py-2.5 hover:bg-[#FFF0F1]/70 transition-colors flex flex-col gap-0.5"
                >
                  <span className="text-sm font-semibold text-[#202124]">
                    {getLocalizedStopName(stop, language)}
                  </span>
                  <span className="text-xs text-[#6B7280]">
                    {language !== 'en' ? `${stop.name} · ` : `${stop.nameMr} · `}
                    <span className="font-mono-tabular text-[#9298A2]">{stop.id}</span>
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
};
