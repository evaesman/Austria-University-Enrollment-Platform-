import type { CaseStage, Track } from "@prisma/client";

export const TRACK_STAGES: Record<Track, CaseStage[]> = {
  A: ["DOCUMENTS", "APPLIED", "ADMITTED", "PERMIT", "ARRIVED", "CLOSED"],
  B: ["DOCUMENTS", "NOMINATED", "ACCEPTED", "LEARNING_AGREEMENT", "DEPARTED", "CLOSED"],
};

/** Stage at which Part 2 of the package fee becomes due. */
export const PART2_TRIGGER_STAGE: Record<Track, CaseStage> = { A: "ADMITTED", B: "NOMINATED" };

export function stageIndex(track: Track, stage: CaseStage) {
  return TRACK_STAGES[track].indexOf(stage);
}

export function isValidStage(track: Track, stage: CaseStage) {
  return stageIndex(track, stage) >= 0;
}

export function nextStage(track: Track, stage: CaseStage): CaseStage | null {
  const list = TRACK_STAGES[track];
  const i = list.indexOf(stage);
  return i >= 0 && i < list.length - 1 ? list[i + 1]! : null;
}
