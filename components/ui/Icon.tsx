import type { ReactNode, SVGProps } from 'react';

export type IconName =
  | 'sparkles'
  | 'import'
  | 'tabs'
  | 'youtube'
  | 'library'
  | 'prompts'
  | 'settings'
  | 'plus'
  | 'play'
  | 'pause'
  | 'stop'
  | 'retry'
  | 'refresh'
  | 'copy'
  | 'check'
  | 'star'
  | 'trash'
  | 'edit'
  | 'search'
  | 'x'
  | 'download'
  | 'upload'
  | 'folder'
  | 'tag'
  | 'link'
  | 'alert'
  | 'chevron'
  | 'trash-can'
  | 'clock';

interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  name: IconName;
  size?: number;
}

/** Icônes SVG inline : la couleur est toujours héritée (`currentColor`). */
export default function Icon({ name, size = 18, ...props }: IconProps) {
  const chemins: Record<IconName, ReactNode> = {
    sparkles: (
      <>
        <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" />
        <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" />
      </>
    ),
    import: (
      <>
        <path d="M12 3v12" />
        <path d="m7 10 5 5 5-5" />
        <path d="M4 19h16" />
      </>
    ),
    tabs: (
      <>
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M3 9h18" />
        <path d="M8 4v5" />
      </>
    ),
    youtube: (
      <>
        <rect x="2" y="5" width="20" height="14" rx="4" />
        <path d="m10 9 5 3-5 3V9Z" />
      </>
    ),
    library: (
      <>
        <path d="M4 5h6v14H4z" />
        <path d="M12 5h5v14h-5z" />
        <path d="m19 6 2 1-3 12-2-1z" />
      </>
    ),
    prompts: (
      <>
        <path d="M8 18h8" />
        <path d="M6 14h12" />
        <path d="M7 10h10a3 3 0 0 0 0-6H7a3 3 0 0 0 0 6Z" />
        <path d="M12 18v3" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06-2 2-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.56V21h-2.8v-.1a1.7 1.7 0 0 0-1.1-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06-2-2 .06-.06A1.7 1.7 0 0 0 6.9 15a1.7 1.7 0 0 0-1.56-1H5v-2.8h.1a1.7 1.7 0 0 0 1.55-1.1 1.7 1.7 0 0 0-.34-1.87l-.06-.06 2-2 .06.06A1.7 1.7 0 0 0 10.1 6.9a1.7 1.7 0 0 0 1-1.56V5h2.8v.1a1.7 1.7 0 0 0 1 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06 2 2-.06.06a1.7 1.7 0 0 0-.34 1.87 1.7 1.7 0 0 0 1.56 1H21v2.8h-.1a1.7 1.7 0 0 0-1.5 1Z" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    play: <path d="m8 5 11 7-11 7V5Z" />,
    pause: (
      <>
        <path d="M8 5v14" />
        <path d="M16 5v14" />
      </>
    ),
    stop: <rect x="6" y="6" width="12" height="12" rx="2" />,
    retry: (
      <>
        <path d="M3 12a9 9 0 1 0 3-6.7" />
        <path d="M3 4v5h5" />
      </>
    ),
    refresh: (
      <>
        <path d="M20 11a8 8 0 1 0-2.3 6.2" />
        <path d="M20 4v7h-7" />
      </>
    ),
    copy: (
      <>
        <rect x="8" y="8" width="12" height="12" rx="2" />
        <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
      </>
    ),
    check: <path d="m5 12 5 5L20 7" />,
    star: <path d="m12 3 2.8 5.8 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.7l6.2-.9L12 3Z" />,
    trash: (
      <>
        <path d="M4 7h16" />
        <path d="M10 7V5h4v2" />
        <path d="M6 7l1 13h10l1-13" />
      </>
    ),
    edit: (
      <>
        <path d="M4 20h4l10-10-4-4L4 16v4Z" />
        <path d="m14 6 4 4" />
      </>
    ),
    search: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-4-4" />
      </>
    ),
    x: (
      <>
        <path d="M6 6l12 12" />
        <path d="M18 6 6 18" />
      </>
    ),
    download: (
      <>
        <path d="M12 3v12" />
        <path d="m7 10 5 5 5-5" />
        <path d="M4 19h16" />
      </>
    ),
    upload: (
      <>
        <path d="M12 16V4" />
        <path d="m7 9 5-5 5 5" />
        <path d="M4 19h16" />
      </>
    ),
    folder: <path d="M3 6h6l2 2h10v11H3V6Z" />,
    tag: (
      <>
        <path d="M3 12V4h8l10 10-8 8L3 12Z" />
        <circle cx="7.5" cy="7.5" r="1.2" />
      </>
    ),
    link: (
      <>
        <path d="M10 13a5 5 0 0 0 7.5.5l2-2A5 5 0 0 0 12.5 4l-1 1" />
        <path d="M14 11a5 5 0 0 0-7.5-.5l-2 2A5 5 0 0 0 11.5 20l1-1" />
      </>
    ),
    alert: (
      <>
        <path d="M12 4 2.5 20h19L12 4Z" />
        <path d="M12 10v4" />
        <path d="M12 17h.01" />
      </>
    ),
    chevron: <path d="m9 6 6 6-6 6" />,
    'trash-can': (
      <>
        <path d="M4 7h16" />
        <path d="M9 7V4h6v3" />
        <path d="M6 7l1 13h10l1-13" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {chemins[name]}
    </svg>
  );
}
