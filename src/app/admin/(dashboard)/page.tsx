import { getSessionUser } from '@/lib/auth';
import { AdminDashboard } from '@/components/admin/AdminDashboard';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export const metadata = { title: 'Admin Dashboard' };

export default async function AdminPage() {
  const user = await getSessionUser();
  if (!user) redirect('/admin/login');
  return (
    <AdminDashboard
      user={{ username: user.username, name: user.name, role: user.role }}
    />
  );
}
