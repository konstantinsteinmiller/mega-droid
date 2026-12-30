import { hud } from '@/game/state/hud'
import { leanOn } from '@/game/engine/leanTier'
import { MASTER_COLOR } from '@/game/data/signature'

/** The level track shows (`LevelProgress.vue`): a map with a boss room and a
 *  Master at its end, before the fight (the boss bar takes its place) and
 *  before the objective is done. The target frame steps down under it. */
export const levelTrackShown = (): boolean =>
  (hud.phase === 'play' || hud.introCine) && (hud.compass.length > 0 || leanOn('compass')) && hud.levelProgress >= 0 &&
  !!hud.missionBoss && hud.missionBoss in MASTER_COLOR && !hud.bossName && !hud.objectiveDone
