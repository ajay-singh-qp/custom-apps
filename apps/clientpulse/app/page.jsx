'use client';

import { useAuth } from '@/context/AuthContext';
import { HomeDashboard } from '@/components/dashboard/HomeDashboard';
import { ManagerDashboard } from '@/components/dashboard/ManagerDashboard';
import { AdminPortal } from '@/components/admin/AdminPortal';

export default function HomePage() {
  const { user } = useAuth();

  if (user?.role === 'Admin') {
    return <AdminPortal />;
  }

  if (user?.role === 'Manager' || user?.role === 'Team Lead') {
    return <ManagerDashboard />;
  }

  return <HomeDashboard />;
}
