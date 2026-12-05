import React from 'react';
import {Link} from 'react-router-dom';
import {motion, useReducedMotion} from 'motion/react';
import {ArrowLeft} from 'lucide-react';

export const PageContainer: React.FC<{
  children: React.ReactNode;
  maxWidthClass?: string;
  className?: string;
}> = ({children, maxWidthClass = 'max-w-7xl', className = ''}) => {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={prefersReducedMotion ? false : {opacity: 0, y: 8}}
      animate={{opacity: 1, y: 0}}
      transition={{duration: 0.18, ease: 'easeOut'}}
      className={`${maxWidthClass} mx-auto px-4 sm:px-6 lg:px-7 py-5 sm:py-7 space-y-5 sm:space-y-6 ${className}`}
    >
      {children}
    </motion.div>
  );
};

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  backTo?: string;
  backLabel?: string;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  backTo,
  backLabel,
  badge,
  actions,
}) => (
  <header className="space-y-2">
    {backTo && (
      <Link
        to={backTo}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B7280] hover:text-[#D92332] transition-colors duration-150 min-h-[32px]"
      >
        <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{backLabel || 'Back'}</span>
      </Link>
    )}
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="space-y-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="kmt-page-title">{title}</h1>
          {badge}
        </div>
        {subtitle && (
          <p className="text-xs sm:text-sm text-[#6B7280] max-w-2xl leading-relaxed">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
    </div>
  </header>
);

export const SectionHeader: React.FC<{
  id?: string;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}> = ({id, title, subtitle, icon, action}) => (
  <div className="flex flex-wrap items-center justify-between gap-2">
    <div className="min-w-0">
      <h2
        id={id}
        className="text-[17px] sm:text-[19px] font-bold text-[#202124] leading-snug flex items-center gap-2"
      >
        {icon && <span className="text-[#D92332] shrink-0">{icon}</span>}
        <span>{title}</span>
      </h2>
      {subtitle && <p className="text-xs text-[#6B7280] mt-0.5">{subtitle}</p>}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);

export const SectionCard: React.FC<{
  children: React.ReactNode;
  className?: string;
  highlighted?: boolean;
}> = ({children, className = '', highlighted = false}) => (
  <section
    className={`rounded-[18px] border p-4 sm:p-5 transition-colors duration-150 ${
      highlighted
        ? 'bg-[#FFF0F1] border-[#FECDD3]'
        : 'bg-white border-[#E9E9EC] shadow-[0_1px_3px_rgba(32,33,36,0.04)]'
    } ${className}`}
  >
    {children}
  </section>
);
