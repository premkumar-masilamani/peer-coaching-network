import React, { useState } from 'react';
import { UserManagement } from './UserManagement';
import { SystemLogs } from './SystemLogs';
import { SupportDesk } from './SupportDesk';
import { ADMIN_SECTIONS, type AdminSection, type UserStatus, type UserRole } from '../config';

interface AdminDashboardProps {
  initialFilter: 'all' | UserStatus | UserRole;
  setInitialFilter: (filter: 'all' | UserStatus | UserRole) => void;
  activeSection?: AdminSection;
  onSectionChange?: (section: AdminSection) => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  initialFilter,
  setInitialFilter,
  activeSection,
  onSectionChange,
}) => {
  const [internalTab, setInternalTab] = useState<AdminSection>(ADMIN_SECTIONS.USERS);
  const adminTab = activeSection ?? internalTab;
  const setAdminTab = (section: AdminSection) => {
    setInternalTab(section);
    onSectionChange?.(section);
  };

  return (
    <div style={{ padding: '24px' }}>
      <div
        className="admin-subtabs-bar"
        style={{
          display: 'flex',
          gap: '8px',
          marginBottom: '24px',
          borderBottom: '1px solid var(--glass-border)',
          paddingBottom: '16px'
        }}
      >
        <button
          type="button"
          onClick={() => setAdminTab(ADMIN_SECTIONS.USERS)}
          className={`btn ${adminTab === ADMIN_SECTIONS.USERS ? 'btn-primary' : 'btn-secondary'}`}
          style={{ padding: '8px 16px', fontSize: '0.85rem', height: '36px', borderRadius: '20px' }}
        >
          Users & Roles
        </button>
        <button
          type="button"
          onClick={() => setAdminTab(ADMIN_SECTIONS.LOGS)}
          className={`btn ${adminTab === ADMIN_SECTIONS.LOGS ? 'btn-primary' : 'btn-secondary'}`}
          style={{ padding: '8px 16px', fontSize: '0.85rem', height: '36px', borderRadius: '20px' }}
        >
          System Logs
        </button>
        <button
          type="button"
          onClick={() => setAdminTab(ADMIN_SECTIONS.SUPPORT)}
          className={`btn ${adminTab === ADMIN_SECTIONS.SUPPORT ? 'btn-primary' : 'btn-secondary'}`}
          style={{ padding: '8px 16px', fontSize: '0.85rem', height: '36px', borderRadius: '20px' }}
        >
          Support Desk
        </button>
      </div>

      <div>
        {adminTab === ADMIN_SECTIONS.USERS && (
          <UserManagement
            initialFilter={initialFilter}
            setInitialFilter={setInitialFilter}
          />
        )}
        {adminTab === ADMIN_SECTIONS.LOGS && <SystemLogs />}
        {adminTab === ADMIN_SECTIONS.SUPPORT && <SupportDesk />}
      </div>
    </div>
  );
};
