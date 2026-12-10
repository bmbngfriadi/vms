import React from 'react';
import { useI18n } from '../lib/i18n.jsx';

const STATUS_CONFIG = {
  WAITING_VALIDATION: {
    key: 'status.WAITING_VALIDATION',
    label: 'Menunggu Validasi',
    cls: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900/50'
  },
  APPROVED: {
    key: 'status.APPROVED',
    label: 'Terjadwal',
    cls: 'bg-brand-100 text-brand-700 border-brand-200 dark:bg-brand-950/60 dark:text-brand-300 dark:border-brand-900/50'
  },
  CHECKED_IN: {
    key: 'status.CHECKED_IN',
    label: 'Di Dalam Pabrik',
    cls: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900/50'
  },
  WAITING_INDUCTION: {
    key: 'status.WAITING_INDUCTION',
    label: 'Menunggu Induction',
    cls: 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-900/50'
  },
  CHECKED_OUT: {
    key: 'status.CHECKED_OUT',
    label: 'Selesai',
    cls: 'bg-slate-200 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
  },
  REJECTED: {
    key: 'status.REJECTED',
    label: 'Ditolak',
    cls: 'bg-red-100 text-red-800 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-900/50'
  },
  CANCELLED: {
    key: 'status.CANCELLED',
    label: 'Dibatalkan',
    cls: 'bg-slate-200 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
  }
};

export default function StatusBadge({ status, visit, requiresInduction, inductionStatus }) {
  const { t } = useI18n();
  const reqInd = visit?.requiresInduction ?? requiresInduction;
  const indStatus = visit?.inductionStatus ?? inductionStatus;
  const displayStatus =
    status === 'CHECKED_IN' && reqInd && indStatus !== 'COMPLETED'
      ? 'WAITING_INDUCTION'
      : status;

  const cfg = STATUS_CONFIG[displayStatus] || {
    key: displayStatus,
    label: displayStatus,
    cls: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
  };

  return (
    <span className={`badge border ${cfg.cls} transition-all`}>
      {displayStatus === 'CHECKED_IN' && (
        <span className="relative flex h-2 w-2 mr-0.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
        </span>
      )}
      {displayStatus === 'WAITING_INDUCTION' && (
        <span className="relative flex h-2 w-2 mr-0.5">
          <span className="relative inline-flex rounded-full h-2 w-2 bg-orange-500 animate-pulse" />
        </span>
      )}
      {displayStatus === 'WAITING_VALIDATION' && (
        <span className="relative flex h-2 w-2 mr-0.5">
          <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500 animate-pulse" />
        </span>
      )}
      <span>{t(cfg.key, cfg.label)}</span>
    </span>
  );
}

export const TYPE_LABEL = {
  WALK_IN: 'Walk-In',
  PRE_REGISTERED: 'Janji Temu'
};
