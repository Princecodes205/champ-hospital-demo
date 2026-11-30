import { useState, useEffect } from 'react';
import { LoginPage } from './features/auth/LoginPage';
import { AppShell } from './components/layout/AppShell';
import { StaffPage } from './features/staff/StaffPage';
import { OverviewPage, HomePage } from './features/common/Placeholders';
import {
  PharmacyQueuePage,
  DispensePage,
  StockListPage,
  DrugDetailPage,
  ReceiveStockPage,
  AddDrugPage,
} from './features/pharmacy';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { SessionProvider } from './app/SessionProvider';
import { PatientsList, RegisterPatientDialog, PatientProfile } from './features/patients';
import { QueuePage, VisitPage } from './features/visits';
import { InvoicesList, InvoicePage, ServicesPage, HospitalSettingsPage, ReceiptPage } from './features/billing';
import { supabase } from './lib/supabase';
import { ToastProvider } from './components/ui/Feedback';
import { RealtimeProvider } from './lib/realtime.tsx';
import './styles/tokens.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const queryClient = new QueryClient();

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [currentPath, setCurrentPath] = useState(window.location.pathname);
  const [selectedPatient, setSelectedPatient] = useState<string | null>(null);
  const [selectedVisit, setSelectedVisit] = useState<string | null>(null);
  const [selectedPharmacyVisit, setSelectedPharmacyVisit] = useState<any>(null);
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);

  useEffect(() => {
    const initAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        const user = session.user;

        // Dynamic Profile Sync: Check if profile exists
        let { data: profile } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', user.id)
          .single();

        if (!profile) {
          const metadata = user.user_metadata || {};
          const { data: newProfile, error } = await supabase.from('profiles').insert({
            id: user.id,
            username: metadata.username || `user_${user.id.slice(0, 8)}`,
            full_name: metadata.full_name || 'Staff Member',
            role: metadata.role || 'nurse',
          }).select().single();

          if (!error) profile = newProfile;
        }

        if (profile) {
          setUser(profile);
          // CRITICAL FIX: Set userId on window for legacy components to access
          (window as any).userId = user.id;
        }
      }
      setIsLoading(false);
    };
    initAuth();

    const handlePopState = () => setCurrentPath(window.location.pathname);
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Role-based route guards: redirect users who type a path they are not
  // allowed to open, to a safe destination for their role.
  useEffect(() => {
    if (!user) return;
    const isPharmacyPath = currentPath === '/pharmacy' || currentPath.startsWith('/pharmacy/');
    let redirectTo: string | null = null;

    if (user.role === 'pharmacist') {
      // Pharmacist may only open /pharmacy and its sub-routes.
      const blocked = [
        '/queue', '/patients', '/invoices', '/staff', '/services',
        '/settings', '/overview',
      ];
      if (blocked.includes(currentPath) || currentPath.startsWith('/patient-profile')
        || currentPath.startsWith('/invoice/') || currentPath.startsWith('/receipt/')
        || currentPath === '/home') {
        redirectTo = '/pharmacy';
      }
    } else if (user.role === 'nurse' || user.role === 'doctor') {
      // Nurses and doctors cannot open pharmacy/stock routes.
      if (isPharmacyPath) {
        redirectTo = user.role === 'nurse' ? '/queue' : '/home';
      }
    }

    if (redirectTo && redirectTo !== currentPath) {
      window.history.pushState({}, '', redirectTo);
      setCurrentPath(redirectTo);
    }
  }, [user, currentPath]);

  const [isSigningOut, setIsSigningOut] = useState(false);

  const handleSignOut = async () => {
    setIsSigningOut(true);
    await supabase.auth.signOut();
    window.location.href = '/';
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <LoginPage onAuthSuccess={(profile) => setUser(profile)} />;
  }

  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <SessionProvider queryClient={queryClient}>
          <ErrorBoundary>
            <RealtimeProvider queryClient={queryClient}>
              <AppShell user={user} onSignOut={handleSignOut} isSigningOut={isSigningOut}>
            {currentPath === '/overview' && <OverviewPage />}
            {currentPath === '/staff' && (user.role === 'owner' ? <StaffPage /> : <div className="p-4 text-red-500">Unauthorized</div>)}
            {currentPath === '/patients' && (
              <PatientsList
                onRegisterClick={() => setIsRegisterOpen(true)}
                onPatientClick={(id) => { setSelectedPatient(id); setCurrentPath('/patient-profile'); }}
              />
            )}
            {currentPath === '/patient-profile' && (
              <PatientProfile
                patientId={selectedPatient || ''}
                userRole={user.role}
                onStartVisit={(visitId) => { setSelectedVisit(visitId); setCurrentPath('/visit'); }}
              />
            )}
            {currentPath === '/queue' && <QueuePage onVisitClick={(id) => { setSelectedVisit(id); setCurrentPath('/visit'); }} />}
            {currentPath === '/pharmacy' && (user.role === 'pharmacist' || user.role === 'owner' ? (
              <PharmacyQueuePage onVisitClick={(visit) => { setSelectedPharmacyVisit(visit); setCurrentPath('/pharmacy/dispense'); }} />
            ) : <div className="p-4 text-red-500">Unauthorized</div>)}
            {currentPath === '/pharmacy/dispense' && (user.role === 'pharmacist' || user.role === 'owner' ? <DispensePage visit={selectedPharmacyVisit} /> : <div className="p-4 text-red-500">Unauthorized</div>)}
            {currentPath === '/pharmacy/stock' && (user.role === 'pharmacist' || user.role === 'owner' ? <StockListPage /> : <div className="p-4 text-red-500">Unauthorized</div>)}
            {currentPath.startsWith('/pharmacy/drug/') && (user.role === 'pharmacist' || user.role === 'owner' ? <DrugDetailPage drugId={currentPath.slice('/pharmacy/drug/'.length)} drug={null as any} /> : <div className="p-4 text-red-500">Unauthorized</div>)}
            {currentPath === '/pharmacy/receive' && (user.role === 'pharmacist' || user.role === 'owner' ? <ReceiveStockPage /> : <div className="p-4 text-red-500">Unauthorized</div>)}
            {currentPath === '/pharmacy/add-drug' && (user.role === 'owner' ? <AddDrugPage /> : <div className="p-4 text-red-500">Unauthorized</div>)}
            {currentPath === '/invoices' && <InvoicesList />}
            {currentPath.startsWith('/invoice/') && (
              <InvoicePage invoiceId={currentPath.slice('/invoice/'.length)} />
            )}
            {currentPath.startsWith('/receipt/') && (
              <ReceiptPage invoiceId={currentPath.slice('/receipt/'.length)} />
            )}
            {currentPath === '/services' && (user.role === 'owner' ? <ServicesPage /> : <div className="p-4 text-red-500">Unauthorized</div>)}
            {currentPath === '/settings' && (user.role === 'owner' ? <HospitalSettingsPage /> : <div className="p-4 text-red-500">Unauthorized</div>)}
            {currentPath === '/visit' && <VisitPage visitId={selectedVisit || ''} userRole={user.role} />}
            {currentPath === '/home' && (user.role !== 'owner' ? <HomePage /> : <div className="p-4 text-red-500">Unauthorized</div>)}
            {!['/overview', '/staff', '/patients', '/patient-profile', '/queue', '/visit', '/invoices', '/services', '/settings', '/home'].includes(currentPath) && !currentPath.startsWith('/invoice/') && !currentPath.startsWith('/receipt/') && !currentPath.startsWith('/pharmacy') ? (
              user.role === 'owner' ? <OverviewPage /> : <HomePage />
            ) : null}

            {isRegisterOpen && (
              <RegisterPatientDialog
                isOpen={isRegisterOpen}
                onClose={() => setIsRegisterOpen(false)}
                onSuccess={() => {}}
              />
            )}
          </AppShell>
          </RealtimeProvider>
        </ErrorBoundary>
      </SessionProvider>
    </ToastProvider>
  </QueryClientProvider>
  );
}
