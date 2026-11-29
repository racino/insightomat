function Icon({ className, children }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      {children}
    </svg>
  );
}

const glyph = {
  fill: "currentColor",
  stroke: "none",
  fontFamily: "ui-sans-serif, system-ui, sans-serif",
  textAnchor: "middle",
  dominantBaseline: "central",
};

function ChoiceIcon({ className, marks }) {
  return (
    <Icon className={className}>
      {marks.map((on, row) => {
        const y = 3.1 + row * 6.5;
        return (
          <g key={row}>
            <rect x="3" y={y} width="12.2" height="4.7" rx="1.4" />
            {on ? <path d={`M16.35 ${y + 2.45}l1.25 1.25 2.45-2.55`} /> : null}
          </g>
        );
      })}
    </Icon>
  );
}

function SingleIcon(props) {
  return <ChoiceIcon {...props} marks={[true, false, false]} />;
}

function MultiIcon(props) {
  return <ChoiceIcon {...props} marks={[true, false, true]} />;
}

function DropdownIcon({ className }) {
  return (
    <Icon className={className}>
      <rect x="3" y="3.5" width="18" height="17" rx="2" />
      <path d="M3 9.5h18" />
      <path d="M10.2 5.7h3.6L12 8.2z" fill="currentColor" stroke="none" />
      <path d="M6.5 13h8M6.5 16.4h5.5" />
    </Icon>
  );
}

function BranchIcon({ className }) {
  return (
    <Icon className={className}>
      <path d="M3.5 10.2 12 4l8.5 6.2" />
      <path d="M6 9.8V20h12V9.8" />
      <path d="M10.2 20v-4.4h3.6V20" />
      <path d="M8.2 13h1.6M14.2 13h1.6" />
    </Icon>
  );
}

function ShortTextIcon({ className }) {
  return (
    <Icon className={className}>
      <text x="12" y="12" fontSize="13" fontWeight="600" {...glyph}>
        Aa
      </text>
    </Icon>
  );
}

function LongTextIcon({ className }) {
  return (
    <Icon className={className}>
      <path d="M5 4.2h14M12 4.2v4.4" />
      <path d="M5 12h14M5 15.6h14M5 19.2h9" />
    </Icon>
  );
}

function RatingIcon({ className }) {
  return (
    <Icon className={className}>
      <text x="12" y="12.4" fontSize="8.5" fontWeight="700" {...glyph}>
        ★★★
      </text>
    </Icon>
  );
}

function NpsIcon({ className }) {
  return (
    <Icon className={className}>
      <path d="M4 16.6a8 8 0 0 1 16 0" />
      <path d="M12 16.6 17.4 9.6" />
      <circle cx="12" cy="16.6" r="1.45" fill="currentColor" stroke="none" />
    </Icon>
  );
}

function MatrixIcon({ className }) {
  return (
    <Icon className={className}>
      <rect x="3" y="3" width="8" height="8" rx="1.6" />
      <rect x="13" y="3" width="8" height="8" rx="1.6" />
      <rect x="3" y="13" width="8" height="8" rx="1.6" />
      <rect x="13" y="13" width="8" height="8" rx="1.6" />
      <path d="M5 7.1 6.4 8.5 8.7 6" />
      <path d="M15 17.1 16.4 18.5 18.7 16" />
    </Icon>
  );
}

function RankingIcon({ className }) {
  const rows = [
    { n: "1", y: 5.5, x2: 20 },
    { n: "3", y: 12, x2: 20 },
    { n: "2", y: 18.5, x2: 15.5 },
  ];
  return (
    <Icon className={className}>
      {rows.map((row) => (
        <g key={row.n}>
          <text x="4.3" y={row.y} fontSize="7.5" fontWeight="700" {...glyph}>
            {row.n}
          </text>
          <line x1="8.2" y1={row.y} x2={row.x2} y2={row.y} />
        </g>
      ))}
    </Icon>
  );
}

function MaxDiffIcon({ className }) {
  return (
    <Icon className={className}>
      <rect x="3" y="3.4" width="18" height="7" rx="1.6" />
      <rect x="3" y="13.6" width="18" height="7" rx="1.6" />
      <path d="M6.3 6.9h2.6M7.6 5.6v2.6" />
      <path d="M6.3 17.1h2.6" />
      <path d="M11.6 6.9h6.2M11.6 17.1h6.2" />
    </Icon>
  );
}

function DateIcon({ className }) {
  return (
    <Icon className={className}>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
      <path d="M3.5 9.5h17" />
      <path d="M8 3.2v3.4M16 3.2v3.4" />
      <rect x="14.3" y="13.1" width="3.3" height="3.3" rx="0.6" fill="currentColor" stroke="none" />
    </Icon>
  );
}

function EmailIcon({ className }) {
  return (
    <Icon className={className}>
      <circle cx="12" cy="12" r="8" />
      <text x="12" y="12.2" fontSize="11" fontWeight="600" {...glyph}>
        @
      </text>
    </Icon>
  );
}

function NumberIcon({ className }) {
  return (
    <Icon className={className}>
      <rect x="3" y="7.25" width="18" height="9.5" rx="4.75" />
      <text x="12" y="12" fontSize="8" fontWeight="700" {...glyph}>
        20
      </text>
    </Icon>
  );
}

function TextBlockIcon({ className }) {
  return (
    <Icon className={className}>
      <path d="M4 6.2h9.5" strokeWidth="2.2" />
      <path d="M4 11.2h16M4 15.2h16M4 19.2h9" />
    </Icon>
  );
}

function ProbeIcon({ className }) {
  return (
    <Icon className={className}>
      <path d="M5 4.5h14a2 2 0 0 1 2 2v7.2a2 2 0 0 1-2 2H10.2L6.2 19.5v-3.6H5a2 2 0 0 1-2-2V6.5a2 2 0 0 1 2-2z" />
      <circle cx="8" cy="10.2" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="12" cy="10.2" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="16" cy="10.2" r="0.9" fill="currentColor" stroke="none" />
    </Icon>
  );
}

function AudioIcon({ className }) {
  return (
    <Icon className={className}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M6.5 11a5.5 5.5 0 0 0 11 0" />
      <path d="M12 16.5V20M8.5 20h7" />
    </Icon>
  );
}

function VideoIcon({ className }) {
  return (
    <Icon className={className}>
      <rect x="3" y="6.5" width="12" height="11" rx="2" />
      <path d="M15 10.2 20.5 7.4v9.2L15 13.8" />
    </Icon>
  );
}

function FileIcon({ className }) {
  return (
    <Icon className={className}>
      <path d="M7 3.5h6l5 5V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1z" />
      <path d="M13 3.5V8.5h5.5" />
      <path d="M9 13h6" />
      <path d="M9 16.5h4" />
    </Icon>
  );
}

function HtmlIcon({ className }) {
  return (
    <Icon className={className}>
      <path d="M8.2 8.2 4.5 12l3.7 3.8" />
      <path d="M15.8 8.2 19.5 12l-3.7 3.8" />
      <path d="M13.2 5.5 10.8 18.5" />
    </Icon>
  );
}

const ICONS = {
  single: SingleIcon,
  multi: MultiIcon,
  dropdown: DropdownIcon,
  branch: BranchIcon,
  short_text: ShortTextIcon,
  long_text: LongTextIcon,
  probe: ProbeIcon,
  rating: RatingIcon,
  nps: NpsIcon,
  matrix: MatrixIcon,
  ranking: RankingIcon,
  maxdiff: MaxDiffIcon,
  date: DateIcon,
  email: EmailIcon,
  number: NumberIcon,
  audio: AudioIcon,
  video: VideoIcon,
  file: FileIcon,
  html: HtmlIcon,
  text: TextBlockIcon,
};

export function QuestionTypeIcon({ type, className }) {
  const Draw = ICONS[type] || ShortTextIcon;
  return <Draw className={className} />;
}
