import type { SVGProps } from 'react';

export type IconName =
  | 'dashboard'
  | 'requests'
  | 'inventory'
  | 'donations'
  | 'donors'
  | 'transfers'
  | 'campaigns'
  | 'notifications'
  | 'reports'
  | 'organizations'
  | 'facilities'
  | 'users'
  | 'profile'
  | 'system'
  | 'menu'
  | 'close'
  | 'chevron-down'
  | 'chevron-right'
  | 'check'
  | 'alert'
  | 'info'
  | 'search'
  | 'plus'
  | 'arrow-left'
  | 'logout'
  | 'spinner';

const PATHS: Record<IconName, string> = {
  dashboard: 'M3 12h7V3H3v9Zm0 9h7v-6H3v6Zm11 0h7V12h-7v9Zm0-18v6h7V3h-7Z',
  requests:
    'M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm2 5h6M9 12h6M9 16h4',
  inventory: 'M4 7.5 12 3l8 4.5v9L12 21l-8-4.5v-9Zm8 4.5 8-4.5M12 12 4 7.5M12 12v9',
  donations: 'M12 20s-7-4.35-7-9a4 4 0 0 1 7-2.65A4 4 0 0 1 19 11c0 4.65-7 9-7 9Z',
  donors:
    'M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1m13.5-8a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM13 14a4 4 0 0 1 4 4v1M9.5 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
  transfers: 'M4 7h13l-3-3m3 3-3 3M20 17H7l3-3m-3 3 3 3',
  campaigns: 'M4 10v4a2 2 0 0 0 2 2h2l6 4V4L8 8H6a2 2 0 0 0-2 2Zm13-3a7 7 0 0 1 0 10',
  notifications: 'M18 8a6 6 0 1 0-12 0c0 6-3 7-3 7h18s-3-1-3-7M10.3 20a2 2 0 0 0 3.4 0',
  reports: 'M4 20V10m5 10V4m5 16v-7m5 7V8',
  organizations:
    'M4 21V6l8-3 8 3v15M4 21h16M9 9h.01M15 9h.01M9 13h.01M15 13h.01M9 17h.01M15 17h.01',
  facilities: 'M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6',
  users:
    'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm13 10v-2a4 4 0 0 0-3-3.87M16 3.13A4 4 0 0 1 16 11',
  profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm7 9a7 7 0 0 0-14 0',
  system:
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.5-2-3.4-2.3 1a7.5 7.5 0 0 0-2-1.2L14.6 3h-4l-.4 2.7a7.5 7.5 0 0 0-2 1.2l-2.3-1-2 3.4 2 1.5a7.4 7.4 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-1a7.5 7.5 0 0 0 2 1.2l.4 2.7h4l.4-2.7a7.5 7.5 0 0 0 2-1.2l2.3 1 2-3.4-2-1.5c.07-.4.1-.8.1-1.2Z',
  menu: 'M4 6h16M4 12h16M4 18h16',
  close: 'M6 6l12 12M18 6 6 18',
  'chevron-down': 'm6 9 6 6 6-6',
  'chevron-right': 'm9 6 6 6-6 6',
  check: 'm5 13 4 4L19 7',
  alert:
    'M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z',
  info: 'M12 16v-4m0-4h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  search: 'M21 21l-4.3-4.3M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z',
  plus: 'M12 5v14M5 12h14',
  'arrow-left': 'M19 12H5m6-6-6 6 6 6',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4m7 14 5-5-5-5m5 5H9',
  spinner: 'M12 3a9 9 0 1 0 9 9',
};

interface IconProps extends SVGProps<SVGSVGElement> {
  name: IconName;
  size?: number;
}

export function Icon({ name, size = 20, className, ...rest }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...rest}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
