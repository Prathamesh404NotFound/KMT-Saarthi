import React from 'react';
import {Link} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {ShieldCheck} from 'lucide-react';
import {
  DataSourceTag,
  PWAInstallButton,
  TrackingStateTag,
} from '../../components/common/CommonComponents';
import {PageContainer, PageHeader, SectionCard} from '../../components/layout/PageContainer';

export const AboutPage: React.FC = () => {
  const {t} = useTranslation();

  return (
    <PageContainer maxWidthClass="max-w-4xl" className="py-6 sm:py-8 space-y-5">
      <PageHeader title={t('about.title')} subtitle={t('brand.tagline')} />

      <SectionCard className="bg-[#FFFBEB] border-[#FDE68A] space-y-2">
        <h2 className="text-sm font-bold text-[#92400E]">{t('about.disclaimerTitle')}</h2>
        <p className="text-sm font-semibold text-[#92400E]">{t('brand.disclaimer')}</p>
        <p className="text-xs text-[#92400E]/90 leading-relaxed">
          All route identifiers prefixed with DEMO-, synthetic schedules, and simulated bus
          positions are provided strictly for demonstration and validation until authorised KMT
          datasets and GPS telemetry credentials are connected.
        </p>
      </SectionCard>

      <SectionCard className="space-y-2.5">
        <h2 className="text-base font-bold text-[#202124]">{t('about.missionTitle')}</h2>
        <p className="text-sm text-[#6B7280] leading-relaxed">{t('about.missionBody')}</p>
      </SectionCard>

      <SectionCard className="space-y-4">
        <h2 className="text-base font-bold text-[#202124]">{t('about.trustTitle')}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-[#6B7280]">
          <div className="space-y-1.5">
            <DataSourceTag status="verified" />
            <p>Confirmed against an authorised KMT timetable or stop registry.</p>
          </div>
          <div className="space-y-1.5">
            <DataSourceTag status="unverified" />
            <p>Imported record awaiting administrative review before passenger verification.</p>
          </div>
          <div className="space-y-1.5">
            <DataSourceTag status="demo" />
            <p>Synthetic sample data for Kolhapur demonstration; never shown as official GPS.</p>
          </div>
          <div className="space-y-1.5">
            <TrackingStateTag state="stale" />
            <p>Signal older than configured freshness threshold or disconnected offline.</p>
          </div>
        </div>
      </SectionCard>

      <SectionCard className="space-y-3">
        <h2 className="text-base font-bold text-[#202124]">{t('about.offlineTitle')}</h2>
        <p className="text-sm text-[#6B7280] leading-relaxed">{t('about.offlineBody')}</p>
        <div className="pt-1">
          <PWAInstallButton variant="primary" />
        </div>
      </SectionCard>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <Link
          to="/admin"
          className="inline-flex items-center gap-2 rounded-[12px] border border-[#E9E9EC] bg-white px-4 py-2.5 text-xs font-bold text-[#202124] hover:border-[#D92332] hover:text-[#D92332] transition-colors"
        >
          <ShieldCheck className="w-4 h-4 text-[#D92332]" aria-hidden="true" />
          {t('about.adminPortalLink')}
        </Link>
        <Link to="/" className="text-xs font-bold text-[#D92332] hover:underline">
          {t('nav.home')}
        </Link>
      </div>
    </PageContainer>
  );
};

export const NotFoundPage: React.FC = () => {
  const {t} = useTranslation();
  return (
    <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
      <h1 className="text-2xl font-bold text-[#202124]">Page not found</h1>
      <p className="text-sm text-[#6B7280]">
        The requested KMT Saarthi page does not exist or may have moved.
      </p>
      <Link
        to="/"
        className="inline-flex items-center justify-center rounded-[14px] bg-[#D92332] px-6 py-3 text-sm font-bold text-white hover:bg-[#B91F2C] transition-colors"
      >
        {t('nav.home')}
      </Link>
    </div>
  );
};
