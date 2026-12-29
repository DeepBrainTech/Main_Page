import type { ComponentType } from "react";
import type { CognitiveDimensionKey } from "@/types/cognitive";
import FlankerTask from "./focus/FlankerTask";
import SchulteGrid from "./focus/SchulteGrid";
import StroopColor from "./focus/StroopColor";
import AnalogicalReasoning from "./logic/AnalogicalReasoning";
import SyllogisticReasoning from "./logic/SyllogisticReasoning";
import TransitiveInference from "./logic/Transitive_Inference";
import ChangeDetection from "./memory/ChangeDetection";
import MemoryNBack from "./memory/MemoryNBack";
import SternbergMemoryScanning from "./memory/SternbergMemoryScanning";
import ReactionArrowKey from "./reaction/ReactionArrowKey";
import ReactionClick from "./reaction/ReactionClick";
import PaperFold from "./spatial/PaperFold";
import SpatialConstruction from "./spatial/SpatialConstruction";
import SpatialOrientation from "./spatial/SpatialOrientation";
import MentalRotation from "./spatial/MentalRotation";
import HanoiPlanning from "./strategy/HanoiPlanning";
import LondonPlanning from "./strategy/LondonPlanning";
import RoutePlanning from "./strategy/RoutePlanning";

export type TestLevel = 1 | 2 | 3;

export interface TestGame {
  title: string;
  description: string;
  fullScreen?: boolean;
  singleLevel?: boolean;
  Component: ComponentType<{
    onComplete: () => void;
    directPlay?: boolean;
    level?: TestLevel;
    dateOfBirth?: string | null;
  }>;
}

export const TEST_GAMES: Record<CognitiveDimensionKey, TestGame[]> = {
  memory: [
    { title: "memory.sternbergTitle", description: "memory.sternbergIntro", fullScreen: true, Component: SternbergMemoryScanning },
    { title: "memory.cdTitle", description: "memory.cdIntro", fullScreen: true, Component: ChangeDetection },
    { title: "memory.nBackTitle", description: "memory.nBackIntro1", fullScreen: true, Component: MemoryNBack },
  ],
  spatial: [
    { title: "gameHub.mentalRotation", description: "spatial.desc", fullScreen: true, Component: MentalRotation },
    { title: "gameHub.paperFolding", description: "gameHub.paperFoldingDescription", fullScreen: true, Component: PaperFold },
    { title: "gameHub.construction", description: "construction.desc", fullScreen: true, Component: SpatialConstruction },
    { title: "gameHub.spatialOrientation", description: "orientation.desc", fullScreen: true, Component: SpatialOrientation },
  ],
  strategy: [
    { title: "strategy.hanoiTitle", description: "strategy.hanoiDesc", fullScreen: true, Component: HanoiPlanning },
    { title: "strategy.londonTitle", description: "strategy.londonDesc", fullScreen: true, Component: LondonPlanning },
    { title: "strategy.routeTitle", description: "strategy.routeDesc", fullScreen: true, Component: RoutePlanning },
  ],
  logic: [
    { title: "logic.patternTitle", description: "logic.patternDesc", fullScreen: true, Component: TransitiveInference },
    { title: "logic.syllogismTitle", description: "logic.syllogismDesc", fullScreen: true, Component: SyllogisticReasoning },
    { title: "logic.analogyTitle", description: "logic.analogyDesc", fullScreen: true, Component: AnalogicalReasoning },
  ],
  focus: [
    { title: "focus.flankerTitle", description: "focus.flankerDesc", fullScreen: true, Component: FlankerTask },
    { title: "focus.stroopTitle", description: "focus.stroopDesc", fullScreen: true, Component: StroopColor },
    { title: "focus.schulteTitle", description: "focus.schulteDesc", fullScreen: true, Component: SchulteGrid },
  ],
  reaction: [
    { title: "gameHub.reactionClick", description: "reaction.desc", fullScreen: true, singleLevel: true, Component: ReactionClick },
    { title: "reaction.choiceTitle", description: "reaction.choiceDescription", fullScreen: true, Component: ReactionArrowKey },
  ],
};
