import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 14, children, ...rest }: P & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.25}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden
      {...rest}
    >
      {children}
    </svg>
  );
}

export const IconPlay = (p: P) => (
  <Svg {...p}>
    <path d="M4.5 3v10l8-5-8-5Z" fill="currentColor" stroke="none" />
  </Svg>
);
export const IconCheck = (p: P) => (
  <Svg {...p}>
    <path d="m3.5 8.5 3 3 6-7" />
  </Svg>
);
export const IconX = (p: P) => (
  <Svg {...p}>
    <path d="m4 4 8 8M12 4l-8 8" />
  </Svg>
);
export const IconCode = (p: P) => (
  <Svg {...p}>
    <path d="M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5" />
  </Svg>
);
export const IconSave = (p: P) => (
  <Svg {...p}>
    <path d="M3 2.5h8l2.5 2.5v8.5h-11v-11Z" />
    <path d="M5 2.5v3h5v-3M5 13.5v-4h6v4" />
  </Svg>
);
export const IconRetry = (p: P) => (
  <Svg {...p}>
    <path d="M12.5 7.5A4.5 4.5 0 1 1 11 4.2" />
    <path d="M11.5 1.5v3h-3" />
  </Svg>
);
export const IconDownload = (p: P) => (
  <Svg {...p}>
    <path d="M8 2.5v8M4.5 7 8 10.5 11.5 7M2.5 13.5h11" />
  </Svg>
);
export const IconCopy = (p: P) => (
  <Svg {...p}>
    <path d="M5.5 5.5h8v8h-8z" />
    <path d="M10.5 5.5v-3h-8v8h3" />
  </Svg>
);
export const IconChevron = (p: P) => (
  <Svg {...p}>
    <path d="m4 6 4 4 4-4" />
  </Svg>
);
export const IconPlus = (p: P) => (
  <Svg {...p}>
    <path d="M8 3v10M3 8h10" />
  </Svg>
);
export const IconImage = (p: P) => (
  <Svg {...p}>
    <path d="M2.5 3.5h11v9h-11z" />
    <path d="m2.5 11 3.5-3.5 3 3 2-2 2.5 2.5" />
  </Svg>
);
export const IconFilm = (p: P) => (
  <Svg {...p}>
    <path d="M2.5 3.5h11v9h-11zM5 3.5v9M11 3.5v9M2.5 6h2.5M2.5 10h2.5M11 6h2.5M11 10h2.5" />
  </Svg>
);
export const IconWave = (p: P) => (
  <Svg {...p}>
    <path d="M2.5 8h1M5 5.5v5M7.5 3.5v9M10 6v4M12.5 7.5v1" />
  </Svg>
);
export const IconCaptions = (p: P) => (
  <Svg {...p}>
    <path d="M2.5 3.5h11v9h-11z" />
    <path d="M5 9.5h3M9.5 9.5H11M5 7h6" />
  </Svg>
);
export const IconGlobe = (p: P) => (
  <Svg {...p}>
    <circle cx="8" cy="8" r="5.5" />
    <path d="M2.5 8h11M8 2.5c-2 2-2 9 0 11M8 2.5c2 2 2 9 0 11" />
  </Svg>
);
export const IconLayers = (p: P) => (
  <Svg {...p}>
    <path d="M2.5 4h4v8h-4zM8 5.5h5.5v5H8z" />
  </Svg>
);
export const IconUpload = (p: P) => (
  <Svg {...p}>
    <path d="M8 10.5v-8M4.5 6 8 2.5 11.5 6M2.5 13.5h11" />
  </Svg>
);
export const IconTrash = (p: P) => (
  <Svg {...p}>
    <path d="M3 4.5h10M6 4.5v-2h4v2M4.5 4.5l.5 9h6l.5-9" />
  </Svg>
);
export const IconPanel = (p: P) => (
  <Svg {...p}>
    <path d="M2.5 3.5h11v9h-11zM6 3.5v9" />
  </Svg>
);
export const IconBolt = (p: P) => (
  <Svg {...p}>
    <path d="M9 1.5 3.5 9H8l-1 5.5L12.5 7H8l1-5.5Z" />
  </Svg>
);

export const stepIcon = (type: string) => {
  switch (type) {
    case "image.generate":
      return IconImage;
    case "video.talking":
      return IconWave;
    case "video.subtitles":
      return IconCaptions;
    case "video.translate":
      return IconGlobe;
    case "video.export":
      return IconLayers;
    default:
      return IconFilm;
  }
};

export function StepIcon({ type, ...rest }: P & { type: string }) {
  switch (type) {
    case "image.generate":
      return <IconImage {...rest} />;
    case "video.talking":
      return <IconWave {...rest} />;
    case "video.subtitles":
      return <IconCaptions {...rest} />;
    case "video.translate":
      return <IconGlobe {...rest} />;
    case "video.export":
      return <IconLayers {...rest} />;
    default:
      return <IconFilm {...rest} />;
  }
}
