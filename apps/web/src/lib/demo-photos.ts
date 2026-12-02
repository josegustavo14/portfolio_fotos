import type { ExifData, HistogramData } from "@portfolio/shared";

export interface DemoPhoto {
  id: string;
  title: string;
  album: string;
  dateLabel: string;
  caption: string;
  tags: string[];
  luminance: number;
  dominantHue: number;
  dominantHex: string;
  gradient: [string, string, string];
  aspect: "portrait" | "landscape" | "square";
  exif: ExifData;
  palette: string[];
  histogram: HistogramData;
}

const sampleHistogramLow: HistogramData = {
  bins: 16,
  r: [0.1, 0.25, 0.42, 0.55, 0.48, 0.44, 0.52, 0.6, 0.48, 0.35, 0.22, 0.14, 0.09, 0.05, 0.03, 0.01],
  g: [0.14, 0.35, 0.58, 0.7, 0.62, 0.48, 0.4, 0.32, 0.24, 0.18, 0.12, 0.08, 0.05, 0.03, 0.02, 0.01],
  b: [0.22, 0.58, 0.88, 0.95, 0.78, 0.56, 0.38, 0.26, 0.18, 0.12, 0.08, 0.05, 0.03, 0.02, 0.01, 0.01],
  luma: [0.16, 0.4, 0.62, 0.72, 0.64, 0.5, 0.42, 0.34, 0.25, 0.18, 0.12, 0.08, 0.05, 0.03, 0.02, 0.01],
};

const sampleHistogramHigh: HistogramData = {
  bins: 16,
  r: [0.02, 0.03, 0.05, 0.08, 0.12, 0.18, 0.28, 0.4, 0.58, 0.72, 0.85, 0.92, 0.88, 0.68, 0.42, 0.18],
  g: [0.02, 0.04, 0.06, 0.09, 0.14, 0.22, 0.32, 0.46, 0.62, 0.78, 0.88, 0.94, 0.86, 0.65, 0.38, 0.16],
  b: [0.03, 0.05, 0.08, 0.12, 0.18, 0.26, 0.38, 0.54, 0.7, 0.84, 0.92, 0.96, 0.84, 0.6, 0.35, 0.14],
  luma: [0.02, 0.04, 0.06, 0.09, 0.14, 0.22, 0.32, 0.46, 0.62, 0.78, 0.88, 0.94, 0.86, 0.65, 0.38, 0.16],
};

export const DEMO_PHOTOS: DemoPhoto[] = [
  {
    id: "chuva-na-paulista",
    title: "Chuva na Paulista",
    album: "Noturnos em São Paulo",
    dateLabel: "14 NOV 2026",
    caption: "Reflexos de faróis e semáforos no asfalto molhado sob neblina leve no fim da noite.",
    tags: ["noturno", "chuva", "reflexos", "urbano"],
    luminance: 0.21,
    dominantHue: 242,
    dominantHex: "#1A3459",
    gradient: ["#09111F", "#1A3459", "#61342B"],
    aspect: "portrait",
    exif: {
      camera: "Sony A7 IV",
      lens: "FE 35mm f/1.4 GM",
      focalLengthMm: 35,
      aperture: "f/1.8",
      shutterSpeed: "1/125s",
      iso: 800,
      takenAt: "2026-11-14T23:40:00Z",
      colorSpace: "Display P3",
    },
    palette: ["#09111F", "#1A3459", "#2C4A7A", "#61342B", "#C8A26A"],
    histogram: sampleHistogramLow,
  },
  {
    id: "nevoa-em-ubatuba",
    title: "Névoa em Ubatuba",
    album: "Névoa & Litoral",
    dateLabel: "08 NOV 2026",
    caption: "Horizonte difuso ao amanhecer com maresia alta e tons frios de azul prateado.",
    tags: ["litoral", "nevoa", "manha", "minimalista"],
    luminance: 0.84,
    dominantHue: 205,
    dominantHex: "#C5D1D8",
    gradient: ["#F2F6F8", "#CBDCE6", "#7D9AB0"],
    aspect: "landscape",
    exif: {
      camera: "Sony A7 IV",
      lens: "FE 85mm f/1.8",
      focalLengthMm: 85,
      aperture: "f/4.0",
      shutterSpeed: "1/1000s",
      iso: 100,
      takenAt: "2026-11-08T06:15:00Z",
      colorSpace: "sRGB",
    },
    palette: ["#F2F6F8", "#CBDCE6", "#9BB5C4", "#6B8799", "#465D6E"],
    histogram: sampleHistogramHigh,
  },
  {
    id: "silencio-da-serra",
    title: "Silêncio da Serra",
    album: "Noturnos em São Paulo",
    dateLabel: "02 NOV 2026",
    caption: "Mata densa sob neblina fechada logo antes do pôr do sol na serra.",
    tags: ["floresta", "serra", "verde", "sombra"],
    luminance: 0.24,
    dominantHue: 158,
    dominantHex: "#1F4238",
    gradient: ["#081411", "#15332A", "#2B5445"],
    aspect: "portrait",
    exif: {
      camera: "Sony A7 IV",
      lens: "FE 24mm f/1.4 GM",
      focalLengthMm: 24,
      aperture: "f/2.8",
      shutterSpeed: "1/250s",
      iso: 400,
      takenAt: "2026-11-02T17:50:00Z",
      colorSpace: "sRGB",
    },
    palette: ["#081411", "#15332A", "#2B5445", "#4D7364", "#8FA89C"],
    histogram: sampleHistogramLow,
  },
  {
    id: "dunas-da-manha",
    title: "Dunas da Manhã",
    album: "Névoa & Litoral",
    dateLabel: "27 OUT 2026",
    caption: "Areia clara esculpida pelo vento com luz rasante dourada.",
    tags: ["dunas", "areia", "sol", "minimalista"],
    luminance: 0.89,
    dominantHue: 55,
    dominantHex: "#E8DFD1",
    gradient: ["#FAF7F2", "#E8DAC6", "#C9B59C"],
    aspect: "portrait",
    exif: {
      camera: "Sony A7 IV",
      lens: "FE 50mm f/1.4 GM",
      focalLengthMm: 50,
      aperture: "f/5.6",
      shutterSpeed: "1/2000s",
      iso: 100,
      takenAt: "2026-10-27T07:10:00Z",
      colorSpace: "sRGB",
    },
    palette: ["#FAF7F2", "#E8DAC6", "#D4BFA3", "#B59C7D", "#8A745A"],
    histogram: sampleHistogramHigh,
  },
  {
    id: "retrato-em-contraluz",
    title: "Retrato em Contraluz",
    album: "Retratos de Luz Natural",
    dateLabel: "19 OUT 2026",
    caption: "Luz quente de fim de tarde recortando a silhueta em estúdio natural.",
    tags: ["retrato", "contraluz", "ambar", "quente"],
    luminance: 0.31,
    dominantHue: 38,
    dominantHex: "#7A421D",
    gradient: ["#140B07", "#4D2612", "#A86336"],
    aspect: "portrait",
    exif: {
      camera: "Sony A7 IV",
      lens: "FE 50mm f/1.4 GM",
      focalLengthMm: 50,
      aperture: "f/1.4",
      shutterSpeed: "1/500s",
      iso: 200,
      takenAt: "2026-10-19T17:20:00Z",
      colorSpace: "Display P3",
    },
    palette: ["#140B07", "#4D2612", "#7A421D", "#B87A4B", "#E0B289"],
    histogram: sampleHistogramLow,
  },
  {
    id: "fachada-branca",
    title: "Fachada Branca",
    album: "Arquitetura Silenciosa",
    dateLabel: "11 OUT 2026",
    caption: "Linhas geométricas puras sob luz difusa de meio-dia.",
    tags: ["arquitetura", "branco", "geometria", "concreto"],
    luminance: 0.91,
    dominantHue: 45,
    dominantHex: "#ECEAE4",
    gradient: ["#FFFFFF", "#EBE8E0", "#CFCBC0"],
    aspect: "landscape",
    exif: {
      camera: "Sony A7 IV",
      lens: "FE 35mm f/1.4 GM",
      focalLengthMm: 35,
      aperture: "f/8.0",
      shutterSpeed: "1/800s",
      iso: 100,
      takenAt: "2026-10-11T12:15:00Z",
      colorSpace: "sRGB",
    },
    palette: ["#FFFFFF", "#F2F0EB", "#DFDDD5", "#BFBCB2", "#8E8B82"],
    histogram: sampleHistogramHigh,
  },
];
