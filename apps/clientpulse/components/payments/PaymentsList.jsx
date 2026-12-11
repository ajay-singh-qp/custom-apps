'use client';
import { useState, useEffect } from 'react';
import { api } from '../../api/client';
import { useTheme } from '../../hooks/useTheme';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { DollarSign, Calendar, RefreshCw } from 'lucide-react';
import { relativeTime, formatDate, formatDateShort } from '@/utils/formatters';

export function PaymentsList({ clientId, onUpdate }) {
  const { isDark } = useTheme();
  const [payments, setPayments] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  const isBilling = (t) => {
    if (t.ticket_type === 'Billing') return true;
    const text = `${t.title || ''} ${t.description || ''}`.toLowerCase();
    const billingKeywords = ['invoice', 'quote to invoice', 'billing', 'subscription', 'payment', 'refund', 'contract id', 'credit card', 'purchase order', 'cancellation', 'pricing', 'cpq', 'ar extension'];
    return billingKeywords.some(k => text.includes(k));
  };

  const fetchPayments = () => {
    setIsLoading(true);
    api.get(`/clients/${clientId}/tickets`)
      .then(data => {
        // Only show Billing/Payment tickets on this tab
        const list = Array.isArray(data) ? data : [];
        const filtered = list.filter(isBilling);
        const sorted = filtered.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
        setPayments(sorted);
      })
      .catch(() => {})
      .finally(() => setIsLoading(false));
  };

  useEffect(() => {
    fetchPayments();
  }, [clientId]);

  const cleanTicketId = (id) => {
    if (!id) return '';
    return String(id).replace(/^(qp_|hs_)/i, '').trim();
  };

  const getDisplayDescription = (payment) => {
    const rawId = cleanTicketId(payment.external_id);
    let desc = (payment.description || '').trim();

    // Clean any 'qp_' or 'hs_' from description text
    desc = desc.replace(/(?:qp_|hs_)(\d+)/gi, '$1');
    desc = desc.replace(/Ticket ID:\s*(?:qp_|hs_)/gi, 'Ticket ID: ');

    // If description is identical to title, do not repeat the title! Just show Ticket ID
    if (desc.toLowerCase() === (payment.title || '').trim().toLowerCase()) {
      return rawId ? `Ticket ID: ${rawId}` : '';
    }

    if (rawId) {
      const lower = desc.toLowerCase();
      const hasId = lower.includes(`ticket id: ${rawId.toLowerCase()}`) || 
                    lower.includes(`ticket #${rawId.toLowerCase()}`) || 
                    lower.includes(`ticket id ${rawId.toLowerCase()}`) ||
                    desc === `Ticket ID: ${rawId}`;
      if (!hasId) {
        if (!lower.includes('ticket id')) {
          desc = desc ? `Ticket ID: ${rawId} | ${desc}` : `Ticket ID: ${rawId}`;
        }
      }
    }
    return desc || (rawId ? `Ticket ID: ${rawId}` : 'No description provided.');
  };

  return (
    <div className="p-6 space-y-6 payments_list_container">
      {/* Top Header with Refresh Action */}
      <div className="flex items-center justify-between pb-3 border-b border-surface-200 dark:border-surface-800">
        <div>
          <h2 className={`text-base font-semibold flex items-center gap-2 ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>
            <DollarSign className="w-5 h-5 text-emerald-500" />
            Invoices & Payments
          </h2>
          <p className={`text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
            {payments.length} billing & invoice record{payments.length === 1 ? '' : 's'}
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          icon={RefreshCw}
          loading={isLoading}
          onClick={fetchPayments}
          className="text-xs"
        >
          Refresh Payments
        </Button>
      </div>

      <div className="space-y-3 payments_container">
        {isLoading ? (
          <div className={`p-5 rounded-2xl border animate-pulse ${isDark ? 'bg-surface-900/40 border-surface-800' : 'bg-surface-100 border-surface-200'}`}>
            <div className="w-56 h-4 rounded bg-surface-700/30 mb-2" />
            <div className="w-32 h-3 rounded bg-surface-700/20" />
          </div>
        ) : payments.length === 0 ? (
          <div className={`text-center py-8 border-2 border-dashed rounded-xl ${isDark ? 'border-surface-800 text-surface-500' : 'border-surface-200 text-surface-400'}`}>
            <p className="text-sm">No payment records or invoices found.</p>
          </div>
        ) : (
          payments.map(payment => {
            const isHubSpot = payment.external_id?.startsWith('hs_') || 
                              payment.title?.toLowerCase().includes('hubspot') || 
                              payment.description?.includes('HubSpot');

            return (
              <div
                key={payment.id}
                className={`p-4 rounded-xl flex items-start gap-4 transition-colors payment_item ${
                  isDark ? 'bg-surface-800/50 hover:bg-surface-800' : 'bg-surface-50 hover:bg-surface-100'
                }`}
              >
                <div className={`p-2 rounded-lg ${isDark ? 'bg-surface-700' : 'bg-white'}`}>
                  <DollarSign className="w-5 h-5 text-emerald-500" />
                </div>
                
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className={`font-medium ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>
                          {payment.title}
                        </h3>
                        {isHubSpot ? (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-orange-500/10 text-orange-500 border border-orange-500/20">
                            HubSpot
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-500/10 text-blue-500 border border-blue-500/20">
                            QuestionPro
                          </span>
                        )}
                      </div>
                      <p className={`text-sm mt-1 line-clamp-2 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                        {getDisplayDescription(payment)}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-2 flex-shrink-0">
                      <span className={`
                        px-2.5 py-0.5 text-xs font-medium rounded-md border
                        ${payment.status === 'Open' ? 'bg-rose-500/20 text-rose-500 border-rose-500/30' : 
                          payment.status === 'Resolved' || payment.status === 'Closed' ? 'bg-emerald-500/20 text-emerald-500 border-emerald-500/30' : 
                          'bg-amber-500/20 text-amber-500 border-amber-500/30'}
                      `}>
                        {payment.status}
                      </span>
                      <span className={`text-xs font-medium ${isDark ? 'text-surface-400' : 'text-surface-500'}`} title={relativeTime(payment.created_at)}>
                        {formatDate(payment.created_at)}
                      </span>
                      {payment.eta && (
                        <span className={`text-[10px] font-medium flex items-center gap-1 ${isDark ? 'text-amber-400' : 'text-amber-600'}`}>
                          <Calendar className="w-3 h-3" /> Due: {formatDateShort(payment.eta)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
