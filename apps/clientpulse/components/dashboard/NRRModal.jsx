'use client';
import { Modal } from '../ui/Modal';
import { useTheme } from '../../hooks/useTheme';
import { DollarSign, Percent, TrendingUp, Plus, Minus, Equal, ArrowRight, ShieldCheck, Users, Ban } from 'lucide-react';

export function NRRModal({ isOpen, onClose, analytics, formulas = null }) {
  const { isDark } = useTheme();
  if (!analytics) return null;

  // 1. Core ACV Components
  const startingAcv = analytics.starting_acv ?? analytics.last_year_acv ?? analytics.total_contract_value_managed ?? 0;
  const expansionAcv = analytics.expansion_acv ?? 0;
  const newAcv = analytics.new_acv ?? 0;
  const contractionAcv = analytics.contraction_acv ?? 0;
  const churnAcv = analytics.churn_acv ?? analytics.value_lost ?? 0;

  // 2. Cohort Ending ACV (Excludes New ACV)
  const cohortEndingAcv = analytics.cohort_ending_acv ?? (startingAcv + expansionAcv - contractionAcv - churnAcv);

  // 3. Total Company Ending ACV (Includes New ACV)
  const totalEndingAcv = analytics.total_ending_acv ?? analytics.ending_acv ?? (startingAcv + expansionAcv + newAcv - contractionAcv - churnAcv);

  // 4. Retention Rates
  const nrrPct = analytics.cohort_nrr ?? analytics.net_retention_rate ?? (startingAcv > 0 ? Math.round((cohortEndingAcv / startingAcv) * 1000) / 10 : 100.0);
  const grrPct = analytics.grr ?? analytics.gross_revenue_retention ?? (startingAcv > 0 ? Math.round(((startingAcv - contractionAcv - churnAcv) / startingAcv) * 1000) / 10 : 100.0);
  const logoRetention = analytics.logo_retention ?? analytics.nrr_by_accounts ?? 100.0;
  const startingCohortCustomers = analytics.starting_cohort_customers;
  const retainedCohortCustomers = analytics.retained_cohort_customers;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Net Revenue Retention (NRR) & ACV Breakdown" maxWidth="max-w-3xl">
      <div className="space-y-6">
        
        {/* =========================================================================
            SECTION A: NET REVENUE RETENTION (EXISTING CUSTOMER COHORT)
           ========================================================================= */}
        <div className={`p-5 rounded-2xl border ${isDark ? 'bg-[#141822] border-[#222836]' : 'bg-surface-50 border-surface-200'}`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
            <div>
              <h3 className={`text-sm font-bold uppercase tracking-wider flex items-center gap-2 ${isDark ? 'text-primary-400' : 'text-primary-700'}`}>
                <TrendingUp className="w-4 h-4 text-primary-500" />
                A. Net Revenue Retention (Existing Customer Cohort)
              </h3>
              <p className={`text-xs mt-0.5 ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>
                Measures ACV retention and expansion strictly from the starting customer cohort. <strong className="text-amber-400 font-semibold">New customer ACV is entirely excluded.</strong>
              </p>
            </div>
            <span className="text-xs px-2.5 py-1 rounded-full font-mono font-bold bg-primary-500/10 text-primary-400 border border-primary-500/20 shrink-0 self-start sm:self-auto">
              Cohort NRR: {nrrPct}%
            </span>
          </div>

          {/* Formula Display Box */}
          <div className="font-mono text-xs p-3 rounded-xl bg-surface-950 text-surface-200 border border-surface-800 overflow-x-auto leading-relaxed mb-4">
            <span className="text-primary-400 font-bold">NRR (%)</span> = <span className="text-surface-300">{formulas?.cohort_nrr || '[(Starting ACV + Expansion - Contraction - Churn) / Starting ACV] × 100'}</span>
            <div className="mt-1 text-[11px] opacity-75 font-mono text-surface-400">
              = [(${Math.round(startingAcv).toLocaleString()} + ${Math.round(expansionAcv).toLocaleString()} - ${Math.round(contractionAcv).toLocaleString()} - ${Math.round(churnAcv).toLocaleString()}) / ${Math.round(startingAcv).toLocaleString()}] × 100 = <strong>${Math.round(cohortEndingAcv).toLocaleString()} / ${Math.round(startingAcv).toLocaleString()}</strong> × 100 = <strong className="text-emerald-400">{nrrPct}%</strong>
            </div>
          </div>

          {/* 4 Existing Cohort Equation Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-3.5">
            {/* Starting ACV */}
            <div className={`p-3 rounded-xl border flex flex-col justify-between ${isDark ? 'bg-surface-900/80 border-surface-750' : 'bg-white border-surface-200'}`}>
              <span className={`text-[10px] font-bold uppercase tracking-wider mb-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                Starting ACV
              </span>
              <span className={`text-base font-bold ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>
                ${Math.round(startingAcv).toLocaleString()}
              </span>
              <span className="text-[10px] opacity-60 mt-1">Starting Cohort Base</span>
            </div>

            {/* Expansion ACV */}
            <div className={`p-3 rounded-xl border flex flex-col justify-between ${isDark ? 'bg-emerald-950/20 border-emerald-800/40' : 'bg-emerald-50 border-emerald-200'}`}>
              <span className="text-[10px] font-bold uppercase tracking-wider mb-1 text-emerald-500 flex items-center gap-1">
                <Plus className="w-3 h-3" /> Expansion
              </span>
              <span className="text-base font-bold text-emerald-400">
                ${Math.round(expansionAcv).toLocaleString()}
              </span>
              <span className="text-[10px] opacity-60 mt-1 text-emerald-600 dark:text-emerald-400">Addons & Won Deals</span>
            </div>

            {/* Contraction ACV */}
            <div className={`p-3 rounded-xl border flex flex-col justify-between ${isDark ? 'bg-amber-950/20 border-amber-800/40' : 'bg-amber-50 border-amber-200'}`}>
              <span className="text-[10px] font-bold uppercase tracking-wider mb-1 text-amber-500 flex items-center gap-1">
                <Minus className="w-3 h-3" /> Contraction
              </span>
              <span className="text-base font-bold text-amber-400">
                ${Math.round(contractionAcv).toLocaleString()}
              </span>
              <span className="text-[10px] opacity-60 mt-1 text-amber-600 dark:text-amber-400">Cohort Downsells</span>
            </div>

            {/* Churn ACV */}
            <div className={`p-3 rounded-xl border flex flex-col justify-between ${isDark ? 'bg-rose-950/20 border-rose-800/40' : 'bg-rose-50 border-rose-200'}`}>
              <span className="text-[10px] font-bold uppercase tracking-wider mb-1 text-rose-500 flex items-center gap-1">
                <Minus className="w-3 h-3" /> Churn
              </span>
              <span className="text-base font-bold text-rose-400">
                ${Math.round(churnAcv).toLocaleString()}
              </span>
              <span className="text-[10px] opacity-60 mt-1 text-rose-600 dark:text-rose-400">Lost Accounts</span>
            </div>
          </div>

          {/* Section A Results: Cohort Ending ACV & Cohort NRR */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <div className={`p-3.5 rounded-xl border flex items-center justify-between ${isDark ? 'bg-surface-850 border-surface-700' : 'bg-white border-surface-200'}`}>
              <div>
                <span className={`block text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                  Cohort Ending ACV (Numerator)
                </span>
                <span className="text-[11px] font-mono opacity-75">Starting + Expansion - Contraction - Churn</span>
              </div>
              <span className={`text-xl font-extrabold ${isDark ? 'text-white' : 'text-surface-900'}`}>
                ${Math.round(cohortEndingAcv).toLocaleString()}
              </span>
            </div>

            <div className={`p-3.5 rounded-xl border flex items-center justify-between ${isDark ? 'bg-primary-950/20 border-primary-800/40' : 'bg-primary-50/80 border-primary-200'}`}>
              <div>
                <span className={`block text-[10px] font-bold uppercase tracking-wider text-primary-400`}>
                  Cohort NRR Percentage
                </span>
                <span className="text-[11px] font-mono opacity-75 text-primary-300">Cohort Ending ACV / Starting ACV</span>
              </div>
              <span className={`text-2xl font-extrabold ${nrrPct >= 100 ? 'text-emerald-400' : 'text-amber-400'}`}>
                {nrrPct}%
              </span>
            </div>
          </div>
        </div>

        {/* =========================================================================
            SECTION B: TOTAL COMPANY ACV
           ========================================================================= */}
        <div className={`p-5 rounded-2xl border ${isDark ? 'bg-[#141822] border-[#222836]' : 'bg-surface-50 border-surface-200'}`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
            <div>
              <h3 className={`text-sm font-bold uppercase tracking-wider flex items-center gap-2 ${isDark ? 'text-blue-400' : 'text-blue-700'}`}>
                <DollarSign className="w-4 h-4 text-blue-500" />
                B. Total Company ACV
              </h3>
              <p className={`text-xs mt-0.5 ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>
                Measures total portfolio ending ARR/ACV balance. Includes new customer acquisitions.
              </p>
            </div>
            <span className="text-xs px-2.5 py-1 rounded-full font-mono font-bold bg-blue-500/10 text-blue-400 border border-blue-500/20 shrink-0 self-start sm:self-auto">
              Total Ending: ${Math.round(totalEndingAcv).toLocaleString()}
            </span>
          </div>

          {/* Formula Display Box */}
          <div className="font-mono text-xs p-3 rounded-xl bg-surface-950 text-surface-200 border border-surface-800 overflow-x-auto leading-relaxed mb-4">
            <span className="text-blue-400 font-bold">Total Ending ACV</span> = <span className="text-purple-300">Starting ACV</span> + <span className="text-emerald-300">Expansion</span> + <span className="text-sky-300">New ACV (Excluded from NRR)</span> - <span className="text-amber-300">Contraction</span> - <span className="text-rose-300">Churn</span>
          </div>

          {/* 5 Total Company ACV Equation Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 mb-3.5">
            {/* Starting ACV */}
            <div className={`p-3 rounded-xl border flex flex-col justify-between ${isDark ? 'bg-surface-900/80 border-surface-750' : 'bg-white border-surface-200'}`}>
              <span className={`text-[10px] font-bold uppercase tracking-wider mb-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                Starting ACV
              </span>
              <span className={`text-base font-bold ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>
                ${Math.round(startingAcv).toLocaleString()}
              </span>
              <span className="text-[10px] opacity-60 mt-1">Starting Base</span>
            </div>

            {/* Expansion ACV */}
            <div className={`p-3 rounded-xl border flex flex-col justify-between ${isDark ? 'bg-emerald-950/20 border-emerald-800/40' : 'bg-emerald-50 border-emerald-200'}`}>
              <span className="text-[10px] font-bold uppercase tracking-wider mb-1 text-emerald-500 flex items-center gap-1">
                <Plus className="w-3 h-3" /> Expansion
              </span>
              <span className="text-base font-bold text-emerald-400">
                ${Math.round(expansionAcv).toLocaleString()}
              </span>
              <span className="text-[10px] opacity-60 mt-1">Cohort Addons</span>
            </div>

            {/* New ACV (Prominently Tagged as Excluded from NRR) */}
            <div className={`p-3 rounded-xl border-2 flex flex-col justify-between ${isDark ? 'bg-sky-950/30 border-sky-600/50' : 'bg-sky-50 border-sky-400'}`}>
              <div className="flex items-center justify-between gap-1 mb-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-sky-400 flex items-center gap-1">
                  <Plus className="w-3 h-3" /> New ACV
                </span>
                <span className="text-[9px] px-1.5 py-0.2 rounded font-bold uppercase bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  Not in NRR
                </span>
              </div>
              <span className="text-base font-bold text-sky-400">
                ${Math.round(newAcv).toLocaleString()}
              </span>
              <span className="text-[10px] font-medium text-amber-400/90 mt-1">Excluded from NRR</span>
            </div>

            {/* Contraction ACV */}
            <div className={`p-3 rounded-xl border flex flex-col justify-between ${isDark ? 'bg-amber-950/20 border-amber-800/40' : 'bg-amber-50 border-amber-200'}`}>
              <span className="text-[10px] font-bold uppercase tracking-wider mb-1 text-amber-500 flex items-center gap-1">
                <Minus className="w-3 h-3" /> Contraction
              </span>
              <span className="text-base font-bold text-amber-400">
                ${Math.round(contractionAcv).toLocaleString()}
              </span>
              <span className="text-[10px] opacity-60 mt-1">Downsells</span>
            </div>

            {/* Churn ACV */}
            <div className={`p-3 rounded-xl border flex flex-col justify-between ${isDark ? 'bg-rose-950/20 border-rose-800/40' : 'bg-rose-50 border-rose-200'}`}>
              <span className="text-[10px] font-bold uppercase tracking-wider mb-1 text-rose-500 flex items-center gap-1">
                <Minus className="w-3 h-3" /> Churn
              </span>
              <span className="text-base font-bold text-rose-400">
                ${Math.round(churnAcv).toLocaleString()}
              </span>
              <span className="text-[10px] opacity-60 mt-1">Lost Accounts</span>
            </div>
          </div>

          {/* Section B Result Banner */}
          <div className={`p-3.5 rounded-xl border flex items-center justify-between ${isDark ? 'bg-surface-850 border-surface-700' : 'bg-surface-100 border-surface-300'}`}>
            <div>
              <span className={`block text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>
                Total Company Ending ACV
              </span>
              <span className="text-[11px] font-mono opacity-75">
                ${Math.round(startingAcv).toLocaleString()} + ${Math.round(expansionAcv).toLocaleString()} + ${Math.round(newAcv).toLocaleString()} - ${Math.round(contractionAcv).toLocaleString()} - ${Math.round(churnAcv).toLocaleString()}
              </span>
            </div>
            <span className={`text-2xl font-extrabold ${isDark ? 'text-white' : 'text-surface-900'}`}>
              ${Math.round(totalEndingAcv).toLocaleString()}
            </span>
          </div>
        </div>

        {/* =========================================================================
            SECTION C: COMPANION COHORT RETENTION METRICS (GRR & LOGO RETENTION)
           ========================================================================= */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Gross Revenue Retention (GRR) */}
          <div className={`p-4 rounded-xl border ${isDark ? 'bg-surface-850 border-surface-750' : 'bg-white border-surface-200'}`}>
            <div className="flex items-center justify-between mb-1.5">
              <span className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                Gross Revenue Retention (GRR)
              </span>
              <span className={`text-lg font-bold ${grrPct >= 90 ? 'text-emerald-400' : 'text-amber-400'}`}>
                {grrPct}%
              </span>
            </div>
            <p className={`text-[11px] leading-relaxed mb-1.5 ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>
              Measures percentage of starting recurring revenue retained, <strong>excluding expansion</strong>:
            </p>
            <div className="font-mono text-[10px] p-2 rounded-lg bg-surface-950 text-surface-300 border border-surface-800">
              [(Starting ACV - Contraction - Churn) / Starting ACV] × 100 = <strong>{grrPct}%</strong>
            </div>
          </div>

          {/* Logo Retention Rate */}
          <div className={`p-4 rounded-xl border ${isDark ? 'bg-surface-850 border-surface-750' : 'bg-white border-surface-200'}`}>
            <div className="flex items-center justify-between mb-1.5">
              <span className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
                <Users className="w-4 h-4 text-primary-400" />
                Logo Retention (Cohort)
              </span>
              <span className={`text-lg font-bold ${logoRetention >= 90 ? 'text-emerald-400' : 'text-amber-400'}`}>
                {logoRetention}%
              </span>
            </div>
            <p className={`text-[11px] leading-relaxed mb-1.5 ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>
              Retained customer count from starting cohort. <strong>New logos are excluded</strong>:
            </p>
            <div className="font-mono text-[10px] p-2 rounded-lg bg-surface-950 text-surface-300 border border-surface-800">
              {startingCohortCustomers && retainedCohortCustomers 
                ? `(${retainedCohortCustomers} Retained / ${startingCohortCustomers} Starting Logos) × 100 = ${logoRetention}%`
                : `(Starting Cohort Retained / Starting Cohort Total) × 100 = ${logoRetention}%`}
            </div>
          </div>
        </div>

      </div>
    </Modal>
  );
}
