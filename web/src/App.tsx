import React, { useState, useEffect, Suspense } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Header } from './components/Header';
import { Login } from './components/Login';
import { VerificationNotice } from './components/VerificationNotice';
import { UpcomingSessions } from './components/UpcomingSessions';
import { ProfileEdit } from './components/ProfileEdit';
import { AvailabilityEdit } from './components/AvailabilityEdit';
// Admin dashboard (and its heavy children: UserManagement, SystemLogs) is
// code-split so non-admin users never download it on first paint.
const AdminDashboard = React.lazy(() =>
  import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
import { OnboardingWizard } from './components/OnboardingWizard';
import { LeftNav } from './components/LeftNav';
import { MySessions } from './components/MySessions';
import { PublicProfile } from './components/PublicProfile';
import { SupportFeedback } from './components/SupportFeedback';
import { GoogleCalendarBanner } from './components/GoogleCalendarBanner';
import { isApproved, logAnalyticsEvent, firebaseConfigError } from './services/firebaseService';
import { ConfigErrorScreen } from './components/ConfigErrorScreen';
import { LogoIcon } from './components/Logo';
import { AlertTriangle, X } from 'lucide-react';
import { TABS, type TabKey, ADMIN_SECTIONS, type AdminSection, type UserRole, type UserStatus, USER_ROLE } from './config';
import { clearProfileFromUrl } from './utils/url';
import { BottomNav } from './components/BottomNav';
import { MoreMenuSheet } from './components/modals/MoreMenuSheet';
import { UnsavedChangesProvider, useUnsavedChanges } from './context/UnsavedChangesContext';
import { ToastProvider } from './context/ToastContext';


// Fields that matter for the non-blocking profile-complete banner.
// Returns a list of human-readable missing field names.
const getMissingProfileFields = (profile: ReturnType<typeof useAuth>['profile']): string[] => {
  const missing: string[] = [];
  if (!profile?.country) missing.push('Country');
  if (!profile?.bio) missing.push('Professional Bio');
  if (!profile?.gender) missing.push('Gender');
  return missing;
};

const AppContent: React.FC = () => {
  const { user, role, loading, profile } = useAuth();
  const { navigateWithConfirmation } = useUnsavedChanges();
  const [currentTab, setCurrentTab] = useState<TabKey>(() => {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    if (tabParam && Object.values(TABS).includes(tabParam as TabKey)) {
      return tabParam as TabKey;
    }
    return TABS.DASHBOARD;
  });
  const [adminTabFilter, setAdminTabFilter] = useState<'all' | UserStatus | UserRole>(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('adminFilter') as 'all' | UserStatus | UserRole) || 'all';
  });
  const [adminSection, setAdminSection] = useState<AdminSection>(() => {
    const params = new URLSearchParams(window.location.search);
    const sectionParam = params.get('adminSection');
    if (sectionParam && Object.values(ADMIN_SECTIONS).includes(sectionParam as AdminSection)) {
      return sectionParam as AdminSection;
    }
    return ADMIN_SECTIONS.USERS;
  });
  const [publicProfileUid, setPublicProfileUid] = useState<string | null>(null);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);

  // Bumped when the Support tab is re-clicked while already active. Passed to
  // SupportFeedback as a prop so it can reset its view — replaces a former
  // window-level 'tab-reclick' CustomEvent (untyped, unmockable, invisible in the
  // component tree).
  const [supportReclickNonce, setSupportReclickNonce] = useState(0);
  const handleTabReclick = (tab: TabKey) => {
    if (tab === TABS.SUPPORT) {
      setSupportReclickNonce(n => n + 1);
    }
  };

  const handleTabChange = (
    tab: TabKey,
    adminFilter?: 'all' | UserStatus | UserRole,
    nextSection?: AdminSection
  ) => {
    navigateWithConfirmation(tab, () => {
      const url = new URL(window.location.href);
      const currentTabInUrl = url.searchParams.get('tab');
      const currentAdminFilterInUrl = url.searchParams.get('adminFilter');
      const currentAdminSectionInUrl = url.searchParams.get('adminSection');
      const hasProfile = url.searchParams.has('profile');

      const nextAdminFilter = tab === TABS.ADMIN ? (adminFilter || 'all') : null;
      const resolvedAdminSection = tab === TABS.ADMIN ? (nextSection || ADMIN_SECTIONS.USERS) : null;
      
      const isTabChanging = currentTabInUrl !== tab;
      const isFilterChanging = tab === TABS.ADMIN && currentAdminFilterInUrl !== nextAdminFilter;
      const isSectionChanging = tab === TABS.ADMIN && currentAdminSectionInUrl !== resolvedAdminSection;
      const isProfileClearing = hasProfile;

      if (isTabChanging || isFilterChanging || isSectionChanging || isProfileClearing) {
        url.searchParams.set('tab', tab);
        if (tab === TABS.ADMIN) {
          url.searchParams.set('adminFilter', nextAdminFilter!);
          url.searchParams.set('adminSection', resolvedAdminSection!);
        } else {
          url.searchParams.delete('adminFilter');
          url.searchParams.delete('adminSection');
        }
        url.searchParams.delete('profile');
        
        window.history.pushState({}, '', url.toString());
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    });
  };

  const handleAdminSectionChange = (section: AdminSection) => {
    const url = new URL(window.location.href);
    url.searchParams.set('adminSection', section);
    if (url.search !== window.location.search) {
      window.history.replaceState({}, '', url.toString());
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const handleAdminFilterChange = (filter: 'all' | UserStatus | UserRole) => {
    const url = new URL(window.location.href);
    url.searchParams.set('adminFilter', filter);
    if (url.search !== window.location.search) {
      window.history.replaceState({}, '', url.toString());
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  // Sync profile, tab, and admin filter from URL search parameters on popstate / mount.
  useEffect(() => {
    const handleUrlChange = () => {
      const params = new URLSearchParams(window.location.search);
      
      const profileId = params.get('profile');
      setPublicProfileUid(profileId);

      const tabParam = params.get('tab') as TabKey | null;
      if (tabParam && Object.values(TABS).includes(tabParam)) {
        setCurrentTab(tabParam);
      } else {
        setCurrentTab(TABS.DASHBOARD);
      }

      const filterParam = params.get('adminFilter') as 'all' | UserStatus | UserRole | null;
      if (filterParam) {
        setAdminTabFilter(filterParam);
      } else {
        setAdminTabFilter('all');
      }

      const sectionParam = params.get('adminSection') as AdminSection | null;
      if (sectionParam && Object.values(ADMIN_SECTIONS).includes(sectionParam)) {
        setAdminSection(sectionParam);
      } else {
        setAdminSection(ADMIN_SECTIONS.USERS);
      }
    };

    handleUrlChange();
    window.addEventListener('popstate', handleUrlChange);
    return () => window.removeEventListener('popstate', handleUrlChange);
  }, []);

  const [navCollapsed, setNavCollapsed] = useState<boolean>(() => {
    const saved = localStorage.getItem('peer-coaching-nav-collapsed');
    return saved ? JSON.parse(saved) : true;
  });
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [prevProfileFields, setPrevProfileFields] = useState({
    country: profile?.country,
    bio: profile?.bio,
    gender: profile?.gender,
  });

  const approved = isApproved(profile) && (role === USER_ROLE.ADMIN || role === USER_ROLE.USER);



  // Track page/screen views on transitions
  useEffect(() => {
    if (!user) {
      logAnalyticsEvent('screen_view', { screen_name: 'login' });
    } else if (!approved) {
      logAnalyticsEvent('screen_view', { screen_name: 'verification_notice' });
    } else {
      logAnalyticsEvent('screen_view', { screen_name: currentTab });
    }
  }, [user, approved, currentTab]);

  // Re-show the banner whenever the profile changes (e.g. after partial save)
  if (
    profile?.country !== prevProfileFields.country ||
    profile?.bio !== prevProfileFields.bio ||
    profile?.gender !== prevProfileFields.gender
  ) {
    setPrevProfileFields({
      country: profile?.country,
      bio: profile?.bio,
      gender: profile?.gender,
    });
    setBannerDismissed(false);
  }

  // Route to the default panel when approval state transitions, using React's
  // recommended "adjust state during render" pattern rather than an effect (no
  // setTimeout hack, no cascading-render lint violation).
  const [prevApproved, setPrevApproved] = useState(approved);
  if (approved !== prevApproved) {
    setPrevApproved(approved);
    if (approved) {
      setCurrentTab(TABS.DASHBOARD);
      const url = new URL(window.location.href);
      url.searchParams.set('tab', TABS.DASHBOARD);
      url.searchParams.delete('profile');
      url.searchParams.delete('adminFilter');
      window.history.replaceState({}, '', url.toString());
    }
  }

  // Loading Screen
  if (loading) {
    return (
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100vh',
        width: '100vw',
        gap: '16px'
      }}>
        <div className="bg-gradient-radial" />
        <LogoIcon size={52} className="animate-pulse" />
        <p style={{
          fontSize: '0.9rem',
          color: 'var(--text-secondary)',
          fontWeight: 600,
          letterSpacing: '0.05em',
          textTransform: 'uppercase'
        }}>
          Loading Peer Coaching Network...
        </p>
      </div>
    );
  }

  // Unauthenticated: Land on Login Page
  if (!user) {
    return (
      <div className="app-container" style={{ height: 'auto', minHeight: '100vh', overflow: 'visible' }}>
        <div className="bg-gradient-radial" />
        <main className="content-wrapper" style={{ overflowY: 'visible', padding: '24px 16px' }}>
          <Login />
        </main>
      </div>
    );
  }

  // Authenticated but unapproved (No Role Assigned) or Inactive
  if (!approved) {
    if (!profile?.onboardingComplete) {
      return <OnboardingWizard />;
    }

    return (
      <div className="app-container">
        <div className="bg-gradient-radial" />
        <Header
          currentTab={currentTab}
          setCurrentTab={handleTabChange}
        />
        <main className="content-wrapper" style={{ overflowY: 'auto', padding: '0 16px 16px 16px' }}>
          <VerificationNotice />
        </main>
      </div>
    );
  }



  // Redirect to Dashboard if they are on Admin tab but not an admin
  if (currentTab === TABS.ADMIN && role !== USER_ROLE.ADMIN) {
    setCurrentTab(TABS.DASHBOARD);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', TABS.DASHBOARD);
    url.searchParams.delete('adminFilter');
    window.history.replaceState({}, '', url.toString());
  }

  // Compute missing profile fields for the non-blocking banner
  const missingFields = getMissingProfileFields(profile);
  const showBanner = missingFields.length > 0 && !bannerDismissed && currentTab !== TABS.PROFILE;

  // Approved User or Admin Panel router
  return (
    <div className="app-container">
      <div className="bg-gradient-radial" />
      <Header
        currentTab={currentTab}
        setCurrentTab={handleTabChange}
      />

      <div className="content-wrapper" style={{ overflow: 'hidden' }}>
        <div className="app-main-layout">
          <LeftNav
            currentTab={currentTab}
            setCurrentTab={handleTabChange}
            collapsed={navCollapsed}
            setCollapsed={setNavCollapsed}
            onTabReclick={handleTabReclick}
          />

          <main style={{ flex: 1, minWidth: 0, height: '100%', overflowY: 'auto', paddingRight: '16px', paddingBottom: '16px' }}>

            <GoogleCalendarBanner />

            {/* ── Non-blocking profile completion banner ───────────────────── */}
            {showBanner && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                background: 'linear-gradient(135deg, hsl(var(--warning) / 0.1), hsl(var(--warning) / 0.05))',
                border: '1px solid hsl(var(--warning) / 0.35)',
                borderLeft: '4px solid hsl(var(--warning))',
                borderRadius: '12px',
                padding: '14px 18px',
                marginBottom: '20px',
                marginTop: '16px',
                flexWrap: 'wrap',
              }}>
                <AlertTriangle size={18} color="hsl(var(--warning))" style={{ flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    Unlock the full experience!.{' '}
                  </span>
                  <span style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
                    Complete your profile so other coaches can discover you and you can start collaborating.
                  </span>
                </div>
                <button
                  onClick={() => handleTabChange(TABS.PROFILE)}
                  style={{
                    background: 'hsl(var(--warning))',
                    color: '#000',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '7px 16px',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    flexShrink: 0,
                    transition: 'opacity 0.15s ease',
                  }}
                  onMouseEnter={e => (e.currentTarget.style.opacity = '0.85')}
                  onMouseLeave={e => (e.currentTarget.style.opacity = '1')}
                >
                  My Profile →
                </button>
                <button
                  onClick={() => setBannerDismissed(true)}
                  aria-label="Dismiss"
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    padding: '4px',
                    flexShrink: 0,
                    borderRadius: '6px',
                    transition: 'color 0.15s ease',
                  }}
                  onMouseEnter={e => (e.currentTarget.style.color = 'var(--text-primary)')}
                  onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-muted)')}
                >
                  <X size={16} />
                </button>
              </div>
            )}

            {publicProfileUid ? (
              <PublicProfile uid={publicProfileUid} onClose={clearProfileFromUrl} />
            ) : (
              <>
                {currentTab === TABS.DASHBOARD && <UpcomingSessions />}
                {currentTab === TABS.PROFILE && <ProfileEdit />}
                {currentTab === TABS.AVAILABILITY && <AvailabilityEdit />}
                {currentTab === TABS.BOOKINGS && <MySessions />}
                {currentTab === TABS.SUPPORT && <SupportFeedback reclickNonce={supportReclickNonce} />}
                {currentTab === TABS.ADMIN && role === USER_ROLE.ADMIN && (
                  <Suspense fallback={<div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>Loading…</div>}>
                    <AdminDashboard
                      initialFilter={adminTabFilter}
                      setInitialFilter={handleAdminFilterChange}
                      activeSection={adminSection}
                      onSectionChange={handleAdminSectionChange}
                    />
                  </Suspense>
                )}
              </>
            )}
          </main>
        </div>
      </div>

      <BottomNav
        currentTab={currentTab}
        setCurrentTab={handleTabChange}
        onOpenMore={() => setIsMoreMenuOpen(true)}
      />

      <MoreMenuSheet
        isOpen={isMoreMenuOpen}
        onClose={() => setIsMoreMenuOpen(false)}
        currentTab={currentTab}
        setCurrentTab={handleTabChange}
        adminSection={adminSection}
        onSelectAdminSection={(section) => handleTabChange(TABS.ADMIN, 'all', section)}
      />
    </div>

  );
};

function App() {
  // A misconfigured deployment (missing Firebase credentials) must not mount the
  // provider tree, which would fire broken network calls. Show an explanation.
  if (firebaseConfigError) {
    return <ConfigErrorScreen message={firebaseConfigError} />;
  }

  return (
    <AuthProvider>
      <ToastProvider>
        <UnsavedChangesProvider>
          <AppContent />
        </UnsavedChangesProvider>
      </ToastProvider>
    </AuthProvider>
  );
}

export default App;
