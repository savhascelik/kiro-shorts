// The back layer of an animated shot: the set named by `shot.set`.
import type { SetId } from "@kiro-shorts/scene-script";
import { BellTowerSet } from "./BellTowerSet";
import { CryptSet } from "./CryptSet";
import { GraveyardSet } from "./GraveyardSet";
import { HauntedHallSet } from "./HauntedHallSet";
import { LabSet } from "./LabSet";
import { LibrarySet } from "./LibrarySet";
import { PumpkinPatchSet } from "./PumpkinPatchSet";
import { ServerRoomSet } from "./ServerRoomSet";
import type { SetProps } from "./set-props";
export interface SetLayerProps extends SetProps {
  set: SetId;
}
export function SetLayer({ set, ...props }: SetLayerProps) {
  switch (set) {
    case "lab":
      return <LabSet {...props} />;
    case "crypt":
      return <CryptSet {...props} />;
    case "graveyard":
      return <GraveyardSet {...props} />;
    case "library":
      return <LibrarySet {...props} />;
    case "server-room":
      return <ServerRoomSet {...props} />;
    case "pumpkin-patch":
      return <PumpkinPatchSet {...props} />;
    case "haunted-hall":
      return <HauntedHallSet {...props} />;
    case "bell-tower":
      return <BellTowerSet {...props} />;
  }
}
