import React, {useMemo, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {Search, X} from 'lucide-react';
import {useTransit} from '../../context/TransitContext';
import {EmptyState, SkeletonLoader} from '../../components/common/CommonComponents';
import {RouteCard} from '../../components/transit/TransitCards';
import {PageContainer, PageHeader} from '../../components/layout/PageContainer';
import {filterRoutes, getLocalizedStopName} from '../../lib/localized';
import type {LanguageCode} from '../../models/types';

export const RoutesPage: React.FC = () => {
  const {t, i18n} = useTranslation();
  const lang = ((i18n.language || 'en').slice(0, 2) as LanguageCode) || 'en';
  const {routes, stopsById, isLoading} = useTransit();

  const [query, setQuery] = useState('');
  const [activeOnly, setActiveOnly] = useState(false);

  const visibleRoutes = useMemo(
    () =>
      filterRoutes(
        routes.filter((r) => r.operatingStatus !== 'archived'),
        stopsById,
        query,
        activeOnly
      ),
    [routes, stopsById, query, activeOnly]
  );

  return (
    <PageContainer className="py-5 sm:py-7 space-y-5">
      <PageHeader title={t('routes.title')} subtitle={t('routes.subtitle')} />

      <div className="rounded-[18px] border border-[#E9E9EC] bg-white p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shadow-[0_1px_3px_rgba(32,33,36,0.04)]">
        <div className="relative flex-1">
          <label htmlFor="route-search-input" className="sr-only">
            {t('routes.searchPlaceholder')}
          </label>
          <Search
            className="w-4 h-4 text-[#9298A2] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="route-search-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('routes.searchPlaceholder')}
            className="w-full min-h-[46px] rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white pl-10 pr-9 py-2 text-sm text-[#202124] placeholder:text-[#9298A2] focus:border-[#D92332] focus:ring-2 focus:ring-[#FFF0F1]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={t('common.clear')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-[#9298A2] hover:text-[#202124]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#202124] cursor-pointer px-2 min-h-[44px]">
          <input
            type="checkbox"
            checked={activeOnly}
            onChange={(e) => setActiveOnly(e.target.checked)}
            className="w-4 h-4 rounded border-[#E9E9EC] accent-[#D92332]"
          />
          <span>{t('routes.activeOnly')}</span>
        </label>
      </div>

      {isLoading && routes.length === 0 ? (
        <SkeletonLoader variant="routes" />
      ) : visibleRoutes.length === 0 ? (
        <EmptyState
          title={t('common.noResults')}
          description="Clear the search filter or toggle inactive/partial routes to view all entries."
        />
      ) : (
        <div className="space-y-3">
          {visibleRoutes.map((route) => {
            const origin = stopsById.get(route.originStopId);
            const dest = stopsById.get(route.destinationStopId);
            return (
              <RouteCard
                key={route.id}
                route={route}
                originName={origin ? getLocalizedStopName(origin, lang) : route.originStopId}
                destName={dest ? getLocalizedStopName(dest, lang) : route.destinationStopId}
                language={lang}
              />
            );
          })}
        </div>
      )}
    </PageContainer>
  );
};
