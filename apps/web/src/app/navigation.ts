import type { IconName } from '../components/ui/Icon';

export interface NavItem {
  label: string;
  to: string;
  icon: IconName;
  anyOf?: readonly string[];
  end?: boolean;
}

export interface NavSection {
  label: string;
  items: NavItem[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    label: 'Operations',
    items: [
      { label: 'Overview', to: '/', icon: 'dashboard', end: true },
      {
        label: 'Requests',
        to: '/requests',
        icon: 'requests',
        anyOf: ['request.read', 'request.self.create'],
      },
      { label: 'Inventory', to: '/inventory', icon: 'inventory', anyOf: ['inventory.read'] },
      { label: 'Donations', to: '/donations', icon: 'donations', anyOf: ['donation.read'] },
      {
        label: 'Donors',
        to: '/donors',
        icon: 'donors',
        anyOf: ['donor.search', 'donor.read'],
      },
      { label: 'Transfers', to: '/transfers', icon: 'transfers', anyOf: ['transfer.read'] },
    ],
  },
  {
    label: 'Engagement',
    items: [
      { label: 'Campaigns', to: '/campaigns', icon: 'campaigns', anyOf: ['campaign.read'] },
      {
        label: 'Notifications',
        to: '/notifications',
        icon: 'notifications',
        anyOf: ['notification.read'],
      },
    ],
  },
  {
    label: 'Insight',
    items: [{ label: 'Reports', to: '/reports', icon: 'reports', anyOf: ['report.read'] }],
  },
  {
    label: 'Administration',
    items: [
      {
        label: 'Organizations',
        to: '/admin/organizations',
        icon: 'organizations',
        anyOf: ['organization.read'],
      },
      {
        label: 'Facilities',
        to: '/admin/facilities',
        icon: 'facilities',
        anyOf: ['facility.read'],
      },
      { label: 'Users', to: '/admin/users', icon: 'users', anyOf: ['user.read'] },
    ],
  },
  {
    label: 'Account',
    items: [
      { label: 'My profile', to: '/profile', icon: 'profile' },
      {
        label: 'My donations',
        to: '/my-donations',
        icon: 'donations',
        anyOf: ['donor.self.read'],
      },
    ],
  },
];
