'use client';
import { Target } from 'lucide-react';

export const generateVirtualAnniversaries = (client, selectedYear) => {
  const contractStart = client?.contract_start ? new Date(client.contract_start) : null;
  const virtualAnniversaries = [];
  
  if (contractStart) {
    const startYear = contractStart.getFullYear();
    const endYear = client?.renewal_date ? new Date(client.renewal_date).getFullYear() : new Date().getFullYear() + 1;
    
    for (let y = startYear + 1; y <= endYear; y++) {
      if (selectedYear === 'All' || y === Number(selectedYear)) {
        const anniversaryDate = new Date(y, contractStart.getMonth(), contractStart.getDate());
        const isFuture = anniversaryDate > new Date();
        const isCancelled = client.renewal_status === 'Cancelled' || client.status === 'Churned';
        
        let name = isFuture ? 'Upcoming Renewal' : 'License Renewed';
        let status = isFuture ? 'Scheduled' : 'Completed';
        
        if (isCancelled && isFuture) {
          name = 'Contract End (Cancelled)';
          status = 'Churned';
        }

        virtualAnniversaries.push({
          id: `anniversary-${y}`,
          is_virtual: true,
          type: 'SYSTEM',
          name,
          status,
          date: anniversaryDate.toISOString(),
          is_major_milestone: true,
          icon: Target
        });
      }
    }
  }
  return virtualAnniversaries;
};

export const filterCheckpoints = (checkpoints, client, selectedYear) => {
  const isClientCancelled = client?.status === 'Churned' || client?.renewal_status === 'Cancelled';

  return checkpoints.filter(cp => {
    if (isClientCancelled && cp.status === 'Scheduled') {
      if (cp.date) {
        const now = new Date();
        const deadline = new Date(cp.date);
        if (cp.type === 'QBR') {
          deadline.setDate(deadline.getDate() + 15);
        }
        if (now <= deadline) {
          return false;
        }
      } else {
        return false;
      }
    }

    if (selectedYear !== 'All') {
      if (cp.date && new Date(cp.date).getFullYear() !== Number(selectedYear)) return false;
    }
    return true;
  });
};

export const CALENDAR_QBR_QUARTERS = [
  { quarter: 1, name: 'QBR 1 (Jan–Mar)', startMonth: 0, endMonth: 2, endDay: 31 },
  { quarter: 2, name: 'QBR 2 (Apr–Jun)', startMonth: 3, endMonth: 5, endDay: 30 },
  { quarter: 3, name: 'QBR 3 (Jul–Sep)', startMonth: 6, endMonth: 8, endDay: 30 },
  { quarter: 4, name: 'QBR 4 (Oct–Dec)', startMonth: 9, endMonth: 11, endDay: 31 },
];

/**
 * Generates standard calendar-year QBR1..QBR4 slots (Jan-Mar, Apr-Jun, Jul-Sep, Oct-Dec)
 * irrespective of client license expiry, filling any quarter that lacks a saved QBR checkpoint.
 */
export const generateCalendarQbrSlots = (client, existingCheckpoints = [], selectedYear = 'All') => {
  if (!client || client.status === 'Churned' || client.status === 'Inactive' || client.renewal_status === 'Churned') {
    return [];
  }
  const now = new Date();
  const targetYear = selectedYear !== 'All' ? Number(selectedYear) : now.getFullYear();
  const existingQbrs = (existingCheckpoints || []).filter(
    cp => cp.type === 'QBR' || (cp.name || '').toLowerCase().includes('qbr')
  );

  const slots = [];
  for (const q of CALENDAR_QBR_QUARTERS) {
    const hasMatch = existingQbrs.some(cp => {
      const n = (cp.name || '').toLowerCase();
      if (n.includes(`qbr ${q.quarter}`) || n.includes(`qbr${q.quarter}`)) {
        if (!cp.date) return true;
        return new Date(cp.date).getFullYear() === targetYear;
      }
      if (!cp.date) return false;
      const d = new Date(cp.date);
      return d.getFullYear() === targetYear && d.getMonth() >= q.startMonth && d.getMonth() <= q.endMonth;
    });
    if (hasMatch) continue;

    const qEnd = new Date(targetYear, q.endMonth, q.endDay);
    const qStart = new Date(targetYear, q.startMonth, 1);
    const jan2027 = new Date(2027, 0, 1);
    const isPastFrom2027 = qEnd >= jan2027 && now > qEnd;

    slots.push({
      id: `calendar-qbr-${targetYear}-q${q.quarter}`,
      is_virtual: true,
      is_editable_slot: true,
      type: 'QBR',
      name: q.name,
      status: isPastFrom2027 ? 'Missed' : 'Scheduled',
      description: `Standard Calendar QBR (${q.name.replace(/^QBR \d+\s*/, '').replace(/[()]/g, '')} ${targetYear})`,
      date: qEnd.toISOString().split('T')[0],
      is_major_milestone: true,
    });
  }
  return slots;
};

export const getDisplayStatus = (checkpoint, client) => {
  if (checkpoint.is_virtual) return checkpoint.status;
  if (checkpoint.status === 'Completed' || checkpoint.status === 'Missed') return checkpoint.status;
  
  const isClientCancelled = client.status === 'Churned' || client.renewal_status === 'Cancelled';
  
  if (checkpoint.status === 'Scheduled') {
    if (checkpoint.date) {
      const now = new Date();
      const deadline = new Date(checkpoint.date);
      const jan2027 = new Date(2027, 0, 1);
      if (checkpoint.type === 'QBR') {
        deadline.setDate(deadline.getDate() + 15);
      }
      if (deadline >= jan2027 && now > deadline) {
        return 'Missed';
      }
    }
    if (isClientCancelled) {
      return 'Churned';
    }
  }
  return checkpoint.status;
};

export const validateQBR = (formData) => {
  if (formData.type === 'QBR' && formData.status === 'Completed' && !formData.deck_shared) {
    if (!formData.date) {
      return "A valid date is required for a QBR.";
    }
    const qbrDate = new Date(formData.date);
    const now = new Date();
    const deadline = new Date(qbrDate);
    deadline.setDate(deadline.getDate() + 15);
    
    if (now > deadline) {
      return "Missed window! A QBR cannot be marked as Completed past its 15-day grace period.";
    }
  }
  return null;
};
