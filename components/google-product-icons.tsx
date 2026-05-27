interface IconProps {
  className?: string;
}

export function GoogleCalendarIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/icons/google-calendar.svg" alt="" aria-hidden="true" className={className} />
  );
}

export function GmailIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2" fill="#fff" stroke="#DADCE0" />
      <path d="M4 7.5 12 13l8-5.5" fill="none" stroke="#EA4335" strokeWidth="2" />
      <path d="M4 18V8l4 3v7H4Z" fill="#34A853" />
      <path d="M20 18V8l-4 3v7h4Z" fill="#4285F4" />
      <path d="M8 18v-7l4 3 4-3v7H8Z" fill="#FBBC05" />
    </svg>
  );
}

export function GoogleDriveIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/icons/google-drive.svg" alt="" aria-hidden="true" className={className} />
  );
}

export function GoogleDocsIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M7 3h8l4 4v14H7z" fill="#4285F4" />
      <path d="M15 3v4h4" fill="#AECBFA" />
      <rect x="9" y="11" width="8" height="1.5" rx="0.75" fill="#E8F0FE" />
      <rect x="9" y="14" width="8" height="1.5" rx="0.75" fill="#E8F0FE" />
      <rect x="9" y="17" width="6" height="1.5" rx="0.75" fill="#E8F0FE" />
    </svg>
  );
}

export function GoogleSheetsIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M7 3h8l4 4v14H7z" fill="#34A853" />
      <path d="M15 3v4h4" fill="#81C995" />
      <rect x="9" y="11" width="8" height="7" rx="1" fill="#E6F4EA" />
      <path d="M11.7 11v7M14.3 11v7M9 13.4h8M9 15.8h8" stroke="#34A853" strokeWidth="0.9" />
    </svg>
  );
}

export function GoogleMeetIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/icons/google-meet.svg" alt="" aria-hidden="true" className={className} />
  );
}

export function GoogleContactsIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <rect x="4" y="3" width="16" height="18" rx="3" fill="#4285F4" />
      <circle cx="12" cy="10" r="3" fill="#E8F0FE" />
      <rect x="7.5" y="14.5" width="9" height="4.5" rx="2.25" fill="#E8F0FE" />
      <rect x="5" y="6" width="1.8" height="2.8" rx="0.9" fill="#FBBC05" />
      <rect x="5" y="10" width="1.8" height="2.8" rx="0.9" fill="#34A853" />
      <rect x="5" y="14" width="1.8" height="2.8" rx="0.9" fill="#EA4335" />
    </svg>
  );
}

export function WhatsAppIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="12" fill="#25D366" />
      <path
        d="M12 4.75a7.2 7.2 0 0 0-6.22 10.82l-.9 3.22 3.3-.86A7.2 7.2 0 1 0 12 4.75Z"
        fill="none"
        stroke="#fff"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M9.55 8.95c.18-.4.37-.41.55-.41.15 0 .33 0 .5.01.15 0 .35-.06.54.4.2.48.67 1.64.73 1.76.06.12.1.26.02.41-.07.15-.12.25-.25.38-.13.14-.27.31-.38.41-.13.12-.27.25-.12.48.15.23.66 1.1 1.42 1.78.98.87 1.8 1.14 2.05 1.27.25.13.39.11.53-.06.14-.18.6-.7.75-.95.15-.24.31-.2.52-.12.21.08 1.33.63 1.56.74.23.11.38.16.44.25.06.09.06.53-.12 1.03-.18.5-1.02.95-1.42 1.01-.38.06-.87.09-1.4-.08a8.1 8.1 0 0 1-1.27-.47c-2.23-.96-3.68-3.28-3.8-3.43-.11-.15-.9-1.2-.9-2.29 0-1.08.57-1.61.78-1.83Z"
        fill="#fff"
      />
    </svg>
  );
}
