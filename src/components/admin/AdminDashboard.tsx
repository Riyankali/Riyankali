'use client';

import { useState } from 'react';
import { AdminShell } from './AdminShell';
import { OverviewTab } from './OverviewTab';
import { BookingsTab } from './BookingsTab';
import { SlotsTab } from './SlotsTab';
import { WhatsAppTab } from './WhatsAppTab';
import { PaymentsTab } from './PaymentsTab';
import { ReportsTab } from './ReportsTab';
import { CustomersTab } from './CustomersTab';
import { SettingsTab } from './SettingsTab';
import { ActivityTab } from './ActivityTab';

export function AdminDashboard({
  user,
}: {
  user: { username: string; name: string | null; role: string };
}) {
  const [tab, setTab] = useState('overview');

  return (
    <AdminShell user={user} active={tab} onNavigate={setTab}>
      {tab === 'overview' && <OverviewTab onNavigate={setTab} />}
      {tab === 'bookings' && <BookingsTab />}
      {tab === 'slots' && <SlotsTab />}
      {tab === 'whatsapp' && <WhatsAppTab />}
      {tab === 'payments' && <PaymentsTab />}
      {tab === 'reports' && <ReportsTab />}
      {tab === 'customers' && <CustomersTab />}
      {tab === 'settings' && <SettingsTab />}
      {tab === 'activity' && <ActivityTab />}
    </AdminShell>
  );
}
