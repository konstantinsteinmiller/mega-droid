import type { Enemy } from '../sim/world'
import type { Foresight } from '../sim/foresight'
import type { PlayerStats } from '../sim/stats'
import { possibleDps } from '../sim/stats'
import { HARMLESS } from '../sim/rush'
import { closer } from '../sim/foresight'
import { pauseMul } from '../sim/skill'
import { hud } from '../state/hud'
import { flow } from '../flow'
import { profile } from '../state/profile'
import { botHook } from '../bot/hook'
import { fightHook, type FightSink } from './hook'
import type { FightRow } from './fightRow'
import { SAMPLE_S, type FightSample } from './fightSample'
import { keepFight, sendFights } from './fightFile'

declare const APP_VERSION: string

/**
 * DEV ONLY: how each boss fight is played, one row a fight, sent to the dev
 * server (`tools/fights/plugin.mjs`), which appends it to
 * `tests/boss-fights.csv` for `/fight-analysis`.
 *
 * A fight runs from the moment the boss can be hurt (its entrance over) till
 * it falls. Its clock is the world's own: menus, freeze-frames and the time
 * Flux lies knocked out do not count. A knock-out does not end it while the
 * boss keeps the damage done; a boss whole again is a new fight.
 *
 * With it go samples of the boss itself (`fightSample.ts`): every few seconds
 * what its numbers are just then, for that player.
 */

/** What the log reads of a mission. */
export interface FightWorld {
  setup: { sector: string; enemyLevel: number; tutorial?: boolean }
  boss: Enemy | null
  enemies: Enemy[]
  combat: { hp: number; maxHp: number; dead: boolean; iframes: number }
  stats: PlayerStats
  input: { device: string }
  finale: { state: string; parts: Array<{ hp: number; max: number }> } | null
  player?: { x: number; z: number }
  foresight?: Pick<Foresight, 'skill' | 'knows'>
}

/** After its strike an attack may still land (a wave, a shot in the air) for this long (s). */
export const ATTACK_TAIL = 1.5
/** From the giant's release to the last of it. */
const GIANT_TAIL = 2.5

type Outcome = 'dodged' | 'block' | 'parry' | 'hit'
const RANK: Record<Outcome, number> = { dodged: 0, parry: 1, block: 2, hit: 3 }

interface Fight {
  row: FightRow
  foes: Enemy[]
  giant: FightWorld['finale']
  hp: number
  max: number
  ally: number
  flux: number
  was: string[]
  open: { t: number; ends: number; out: Outcome } | null
  dead: boolean
  samples: FightSample[]
  /** When the next one is due (s of play). */
  due: number
  /** Its attacks so far, and its running numbers at the last sample. */
  launched: number
  had: { launched: number; hits: number; dealt: number; taken: number }
  /** Its distance to Flux, summed over the steps since. */
  far: { sum: number; n: number }
  /** The pause it took last, its latest attack and wind-up. */
  cd: number
  pause: number | ''
  attack: string
  warning: number | ''
}

/** Its cooldown was set anew (s more than a step ago): a pause begins. */
const PAUSE_SET = 0.05

const alive = (e: Enemy): boolean => e.state !== 'dead'
const fights = (e: Enemy): boolean => alive(e) && e.awake && !e.offstage && e.state !== 'idle' && e.state !== 'alert'
/** Below half health: a mini-boss keeps that in its own memory. */
const second = (e: Enemy): boolean => e.phase2 || !!(e.challenge?.mem as { phase2?: boolean } | null | undefined)?.phase2
const round = (n: number, d = 1): number => Math.round(n * 10 ** d) / 10 ** d

/** Local time with its offset: 2026-12-27T16:05:12+01:00. */
export const localIso = (d: Date): string => {
  const p = (n: number): string => String(Math.abs(n)).padStart(2, '0')
  const off = -d.getTimezoneOffset()
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}${off < 0 ? '-' : '+'}${p(Math.trunc(off / 60))}:${p(off % 60)}`
}

export class FightLog implements FightSink {
  private f: Fight | null = null
  private of: FightWorld | null = null

  constructor(private readonly save: (row: FightRow, samples: FightSample[]) => void, private readonly now: () => Date = () => new Date()) {}

  /** The fight that is on in `m`, if any: whom, and under what name. */
  private find(m: FightWorld): Pick<Fight, 'foes' | 'giant'> & { id: string; kind: FightRow['kind'] } | null {
    if (m.finale?.state === 'fight') return { id: 'grandMaster', kind: 'boss', foes: [], giant: m.finale }
    if (m.boss && fights(m.boss)) return { id: m.boss.bossId ?? 'boss', kind: 'boss', foes: [m.boss], giant: null }
    const twin = m.enemies.find(e => e.kind === 'echo' && fights(e))
    if (twin) return { id: 'twinMasters', kind: 'mini-boss', foes: m.enemies.filter(e => e.kind === 'echo' && e.room === twin.room && alive(e)), giant: null }
    // (The tutorial's Steel Hound is the Crimson's fight, a show.)
    const mini = m.setup.tutorial ? undefined : m.enemies.find(e => e.challenge && fights(e))
    if (mini) return { id: mini.gate ? `${mini.challenge!.spec.id} (gate)` : mini.challenge!.spec.id, kind: 'mini-boss', foes: [mini], giant: null }
    return null
  }

  private hpOf(f: Pick<Fight, 'foes' | 'giant'>): number {
    return f.giant ? f.giant.parts.reduce((s, p) => s + Math.max(0, p.hp), 0) : f.foes.reduce((s, e) => s + (alive(e) ? Math.max(0, e.hp) : 0), 0)
  }

  private begin(m: FightWorld): void {
    const who = this.find(m)
    if (!who) return
    const hp = this.hpOf(who)
    const max = who.giant ? who.giant.parts.reduce((s, p) => s + p.max, 0) : who.foes.reduce((s, e) => s + e.maxHp, 0)
    if (hp <= 0 || max <= 0) return
    this.of = m
    this.f = {
      foes: who.foes, giant: who.giant, hp, max, ally: 0, flux: m.combat.hp, was: who.foes.map(e => e.state), open: null, dead: false,
      samples: [], due: SAMPLE_S, launched: 0, had: { launched: 0, hits: 0, dealt: 0, taken: 0 }, far: { sum: 0, n: 0 }, cd: who.foes[0]?.cd ?? 0, pause: '', attack: '', warning: '',
      row: {
        started_at: localIso(this.now()), boss: who.id, kind: who.kind, sector: m.setup.sector, level: m.setup.enemyLevel, result: 'left', duration_s: 0,
        dodges: 0, blocks: 0, parries: 0, dps: 0, perfect_shots: 0, charged_shots: 0, quick_shots: 0, specials: 0, slides: 0, hits_taken: 0,
        damage_dealt: 0, damage_taken: 0, attacks_blocked: 0, attacks_parried: 0, attacks_hit: 0, downs: 0, gels: 0,
        boss_max_hp: Math.round(max), boss_hp_start: round(hp / max, 3), boss_hp_end: 0, player_level: profile.level, player_max_hp: m.combat.maxHp,
        possible_dps: round(possibleDps(m.stats)), device: m.input.device, cheats: 'no', version: APP_VERSION
      }
    }
    this.sample('start')
  }

  /** The boss as it is now, for this player. */
  private sample(at: FightSample['at']): void {
    const f = this.f!
    const m = this.of!
    const r = f.row
    const e = f.foes.find(alive) ?? f.foes[0]
    const fs = m.foresight
    const knows = fs ? fs.knows(e?.boss ?? true) : { leads: false, learns: false }
    const n = (v: number | undefined, d = 2): number | '' => (v === undefined || !Number.isFinite(v) ? '' : round(v, d))
    const pace = e?.pace
    const band = e ? closer(e) : 1
    // (A mini-boss walks by distances of its own code: only the share is known here.)
    const keeps = e && !e.challenge ? e.def.range : undefined
    f.samples.push({
      started_at: r.started_at, boss: r.boss, t_s: round(r.duration_s), at, boss_hp: Math.round(f.hp), boss_max_hp: Math.round(f.max),
      phase: (e ? f.foes.some(second) : f.hp < f.max / 2) ? 2 : 1, state: e?.state ?? f.giant?.state ?? '', attack: f.attack,
      skill: n(fs?.skill, 0), pause_base_s: n(e && (pace?.cooldown ?? e.def.cooldown), 3), pause_mul: e ? n(pace?.pause ?? 1) : n(fs && pauseMul(fs.skill)), pause_s: n(e?.def.cooldown),
      speed_base: n(e && (pace?.speed ?? e.def.speed)), speed_mul: n(e && (pace?.speed ? e.def.speed / pace.speed : 1)), speed: n(e?.def.speed),
      last_pause_s: f.pause, warning_s: f.warning, keeps_from: n(keeps && keeps[0] * band, 1), keeps_to: n(keeps && keeps[1] * band, 1), distance_mul: n(e && band),
      distance: f.far.n ? round(f.far.sum / f.far.n) : n(this.distance(f, m)), damage: Math.round(e?.dmg ?? m.boss?.dmg ?? 0), takes: n(e?.def.armor),
      leads: knows.leads ? 'yes' : 'no', learns: knows.learns ? 'yes' : 'no',
      helpers: m.enemies.filter(o => !f.foes.includes(o) && o !== m.boss && fights(o) && !o.harmless && !o.prey && (!e || o.room === e.room)).length,
      player_hp: Math.round(Math.max(0, m.combat.hp)), player_max_hp: Math.round(m.combat.maxHp),
      attacks: f.launched - f.had.launched, hits_taken: r.hits_taken - f.had.hits, damage_dealt: Math.round(r.damage_dealt - f.had.dealt), damage_taken: Math.round(r.damage_taken - f.had.taken)
    })
    f.had = { launched: f.launched, hits: r.hits_taken, dealt: r.damage_dealt, taken: r.damage_taken }
    f.far = { sum: 0, n: 0 }
  }

  /** From Flux to the nearest of them (m). */
  private distance(f: Fight, m: FightWorld): number | undefined {
    const p = m.player
    const l = p ? f.foes.filter(alive).map(e => Math.hypot(e.x - p.x, e.z - p.z)) : []
    return l.length ? Math.min(...l) : undefined
  }

  /** Its numbers from step to step, and a sample when one is due. */
  private look(f: Fight, m: FightWorld, playing: boolean): void {
    const e = f.foes.find(alive)
    if (e) {
      if (e.cd > f.cd + PAUSE_SET && e.cd < 60) f.pause = round(e.cd, 2)
      f.cd = e.cd
      if (e.state === 'tele') { f.attack = e.attack; f.warning = round(e.teleDur, 2) }
    }
    if (!playing) return
    const d = this.distance(f, m)
    if (d !== undefined) { f.far.sum += d; f.far.n++ }
    if (f.row.duration_s >= f.due) {
      f.due += SAMPLE_S
      // (Hard on the half-health one's heels it would say nothing new)
      if (f.row.duration_s - f.samples[f.samples.length - 1]!.t_s >= 1) this.sample('beat')
    } else if (e && f.samples[f.samples.length - 1]!.phase === 1 && f.foes.some(second)) this.sample('half')
  }

  step(mission: unknown, dt: number): void {
    const m = mission as FightWorld
    if (botHook.driver) { this.f = null; return }
    if (this.f && this.of !== m) this.close('left')
    if (!this.f) {
      if (hud.phase === 'play') this.begin(m)
      return
    }
    const f = this.f
    const r = f.row
    // What it lost since the last step
    const raw = f.giant ? this.hpOf(f) : f.foes.reduce((s, e) => s + (alive(e) ? e.hp : Math.min(0, e.hp)), 0)
    const hp = this.hpOf(f)
    // Whole again (the Grand Master, after a knock-out): that fight was lost.
    if (hp >= f.max * 0.999 && f.hp < f.max * 0.95) { this.close('lost'); return }
    // Only a cheat takes several health bars at one blow, or hours of i-frames
    if (f.hp - raw > f.max * 2 || m.combat.iframes > 60) r.cheats = 'yes'
    r.damage_dealt += Math.max(0, f.hp - hp - f.ally)
    f.ally = 0
    f.hp = hp
    r.damage_taken += Math.max(0, f.flux - Math.max(0, m.combat.hp))
    f.flux = Math.max(0, m.combat.hp)
    if (m.combat.dead && !f.dead) r.downs++
    f.dead = m.combat.dead
    const playing = hud.phase === 'play' && !flow.modal && !m.combat.dead
    if (playing) r.duration_s += dt
    this.watch(f, dt)
    this.look(f, m, playing)
    const won = f.giant ? f.giant.state !== 'fight' : f.foes.every(e => !alive(e))
    if (won) this.close('won')
  }

  /** Its attacks: one opens as its wind-up turns into the strike. */
  private watch(f: Fight, dt: number): void {
    const o = f.open
    f.foes.forEach((e, i) => {
      if (e.state === 'act' && f.was[i] === 'tele' && !HARMLESS.has(e.attack)) this.openAttack(Infinity)
      // The strike is over: its tail
      else if (f.open && e.state !== 'act' && f.was[i] === 'act' && f.open.ends === Infinity) f.open.ends = f.open.t + ATTACK_TAIL
      f.was[i] = e.state
    })
    if (o && f.open === o) {
      o.t += dt
      if (o.t >= o.ends) this.shutAttack()
    }
  }

  private openAttack(ends: number): void {
    if (!this.f) return
    this.shutAttack()
    this.f.launched++
    this.f.open = { t: 0, ends, out: 'dodged' }
  }

  private shutAttack(): void {
    const f = this.f
    if (!f?.open) return
    const o = f.open.out
    if (o === 'hit') f.row.attacks_hit++
    else if (o === 'block') f.row.attacks_blocked++
    else if (o === 'parry') f.row.attacks_parried++
    else f.row.dodges++
    f.open = null
  }

  attack(): void {
    if (this.f?.giant) this.openAttack(GIANT_TAIL)
  }

  hit(result: 'hit' | 'block' | 'parry' | 'miss', by: unknown): void {
    const f = this.f
    if (!f || result === 'miss') return
    if (result === 'hit') f.row.hits_taken++
    else if (result === 'block') f.row.blocks++
    else f.row.parries++
    // The boss's own, or what it left burning (no machine behind it)
    if (f.open && (!by || f.giant || f.foes.includes(by as Enemy)) && RANK[result] > RANK[f.open.out]) f.open.out = result
  }

  shot(kind: 'quick' | 'charged' | 'perfect' | 'special'): void {
    const r = this.f?.row
    if (!r) return
    if (kind === 'quick') r.quick_shots++
    else if (kind === 'charged') r.charged_shots++
    else if (kind === 'perfect') r.perfect_shots++
    else r.specials++
  }

  slide(): void { if (this.f) this.f.row.slides++ }
  gel(): void { if (this.f) this.f.row.gels++ }
  ally(foe: unknown, hp: number): void { if (this.f?.foes.includes(foe as Enemy)) this.f.ally += hp }

  end(mission: unknown): void {
    if (this.f && this.of && this.of === mission) this.close(this.of.combat.dead ? 'lost' : 'left')
  }

  /** The page goes: whatever is on is written down. */
  leave(): void { if (this.of) this.end(this.of) }

  private close(result: FightRow['result']): void {
    const f = this.f!
    // An attack cut short by the fall itself touched nobody and dodged nothing.
    if (f.open && f.open.out !== 'dodged') this.shutAttack()
    this.sample('end')
    this.f = null
    this.of = null
    const r = f.row
    r.result = result
    r.dps = round(r.duration_s > 0 ? r.damage_dealt / r.duration_s : 0)
    r.duration_s = round(r.duration_s)
    r.damage_dealt = Math.round(r.damage_dealt)
    r.damage_taken = Math.round(r.damage_taken)
    r.boss_hp_end = result === 'won' ? 0 : round(f.hp / f.max, 3)
    // Walked in and out: no fight.
    if (r.duration_s < 1) return
    this.save(r, f.samples)
  }
}

/** Only fights played by hand: no test browser, no bot. */
export const playedByHand = (): boolean =>
  localStorage.getItem('dev:fightTest') === '1' || !(navigator.webdriver || /Headless/.test(navigator.userAgent))

export const installFightLog = (): void => {
  if (fightHook.log || !playedByHand()) return
  const log = new FightLog((row, samples) => { keepFight(row, samples); void sendFights() })
  fightHook.log = log
  addEventListener('pagehide', () => log.leave())
  void sendFights()
}
