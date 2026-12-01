const RESEAUX = [
  {
    label: "YouTube",
    href: "https://youtube.com",
    trace:
      "M21.6 7.2a3 3 0 0 0-2.1-2.1C17.7 4.6 12 4.6 12 4.6s-5.7 0-7.5.5A3 3 0 0 0 2.4 7.2 31.5 31.5 0 0 0 2 12a31.5 31.5 0 0 0 .4 4.8 3 3 0 0 0 2.1 2.1c1.8.5 7.5.5 7.5.5s5.7 0 7.5-.5a3 3 0 0 0 2.1-2.1A31.5 31.5 0 0 0 22 12a31.5 31.5 0 0 0-.4-4.8ZM10 15.5v-7l6 3.5-6 3.5Z",
  },
  {
    label: "Facebook",
    href: "https://facebook.com",
    trace:
      "M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.9.2-1.5 1.5-1.5h1.7V5c-.3 0-1.4-.1-2.6-.1-2.6 0-4.3 1.6-4.3 4.5V11H7v3h2.1v8h4.4Z",
  },
  {
    label: "Twitter / X",
    href: "https://x.com",
    trace:
      "M18.9 2H22l-6.8 7.8L23 22h-6.2l-4.8-6.2L6.5 22H2l7.4-8.5L1 2h6.4l4.3 5.7L18.9 2Zm-1.1 18h1.7L7.1 3.9H5.3L17.8 20Z",
  },
  {
    label: "Instagram",
    href: "https://instagram.com",
    trace:
      "M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5Zm10 2H7a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V7a3 3 0 0 0-3-3Zm-5 4.5A3.5 3.5 0 1 1 8.5 12 3.5 3.5 0 0 1 12 8.5Zm0 2A1.5 1.5 0 1 0 13.5 12 1.5 1.5 0 0 0 12 10.5ZM18 6.6a.9.9 0 1 1-.9.9.9.9 0 0 1 .9-.9Z",
  },
  {
    label: "LinkedIn",
    href: "https://linkedin.com",
    trace:
      "M6.9 6.8a2.1 2.1 0 1 1 0-4.2 2.1 2.1 0 0 1 0 4.2ZM5.2 21.4V9h3.4v12.4H5.2Zm5.5 0V9h3.2v1.7h.1c.4-.8 1.6-2 3.6-2 3.9 0 4.6 2.3 4.6 5.5v7.2h-3.4v-6.4c0-1.5 0-3.4-2.2-3.4-2.2 0-2.5 1.6-2.5 3.3v6.5h-3.4Z",
  },
];

const SocialLinks = () => (
  <div className="flex items-center gap-3">
    {RESEAUX.map(({ label, href, trace }) => (
      <a
        key={label}
        href={href}
        aria-label={label}
        title={label}
        target="_blank"
        rel="noreferrer"
        className="touch-target inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-soft transition hover:bg-surface-hover hover:text-ink"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="currentColor" d={trace} />
        </svg>
      </a>
    ))}
  </div>
);

export default SocialLinks;
