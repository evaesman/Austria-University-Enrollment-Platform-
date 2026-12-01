import type { FormKind } from "@prisma/client";

/** Step-by-step submission guides; step texts live in i18n under forms.guides.<KIND>.<step>. Links are official sites. */
export const GUIDES: Record<FormKind, { steps: string[]; links: { label: string; url: string }[] }> = {
  UNI_APPLICATION: {
    steps: ["s1", "s2", "s3", "s4"],
    links: [
      { label: "studieren.univie.ac.at", url: "https://studieren.univie.ac.at/en/" },
      { label: "studyinaustria.at", url: "https://studyinaustria.at/en/" },
    ],
  },
  RESIDENCE_PERMIT: {
    steps: ["s1", "s2", "s3", "s4"],
    links: [
      { label: "oead.at: entry and residence", url: "https://oead.at/en/to-austria/entry-and-residence" },
      { label: "migration.gv.at", url: "https://www.migration.gv.at/en/" },
      { label: "bmeia.gv.at", url: "https://www.bmeia.gv.at/en/" },
    ],
  },
  ERASMUS_HOME_APPLICATION: {
    steps: ["s1", "s2", "s3"],
    links: [{ label: "international.univie.ac.at", url: "https://international.univie.ac.at/en/" }],
  },
  HOST_APPLICATION: {
    steps: ["s1", "s2", "s3"],
    links: [{ label: "international.univie.ac.at", url: "https://international.univie.ac.at/en/" }],
  },
  LEARNING_AGREEMENT: {
    steps: ["s1", "s2", "s3"],
    links: [{ label: "international.univie.ac.at", url: "https://international.univie.ac.at/en/" }],
  },
};
