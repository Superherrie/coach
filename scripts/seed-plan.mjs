// Seeds tr_phases, tr_events and the day-by-day tr_planned for Herman's Comrades 2027 plan.
// v2 (29 Nov 2026) applies the "Comrades 2027 plan review" research: a gradual long-run ladder (no single run much more than
// 10–15% past the longest of the last 30 days), three long runs in Apr–May (45 km, Loskop at Comrades effort, 42 km five weeks out),
// the 7 Mar marathon as the sub-9 fitness test, downhill repeats every 10–14 days and one damaging session a week,
// one heavy leg session a week from April, 2–3 easy rides a week through February, 70–80 g/h on runs over 3 h.
//   node scripts/seed-plan.mjs          → dry run: prints a week-by-week summary
//   node scripts/seed-plan.mjs --apply  → replaces the phases, the future events and every SEED session from tomorrow on
//                                          (sessions the coach or Herman changed are kept; rows are updated in place so
//                                          the Garmin calendar events stay linked)
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const here = dirname(fileURLToPath(import.meta.url));
for (const line of readFileSync(join(here, '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/); if (m) process.env[m[1]] ??= m[2];
}
const APPLY = process.argv.includes('--apply');

const ymd = d => d.toISOString().slice(0, 10);
const add = (s, n) => ymd(new Date(Date.parse(s) + n * 864e5));
const dow = s => (new Date(s).getUTCDay() + 6) % 7;            // 0 = Monday
const TODAY = new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10);   // SAST
const FROM = add(TODAY, 1);                                      // never rewrite today or the past
const IF = { rest: 0, recovery: 0.6, easy: 0.7, moderate: 0.8, hard: 0.88, race: 0.92 };
const load = (min, intensity, sport) => Math.round((min / 60) * 100 * IF[intensity] ** 2 * (sport === 'gym_upper' ? 0.3 : sport === 'gym_legs' ? 0.7 : 1));
const EASY_PACE = 6.4, Q_PACE = 6.0;                         // min/km planning estimates until the 10 km TT

// ---------------- phases ----------------
const PHASES = [
  { name: 'Ride Joburg race week', start_date: '2026-11-16', end_date: '2026-11-22', focus: 'Taper and race — cycling first', run_km_from: 0, run_km_to: 0, long_run_from: null, long_run_to: null, leg_sessions: '0', key_sessions: 'Race-week openers; Ride Joburg Sun 22 Nov', strength_emphasis: 'No leg gym in race week' },
  { name: 'Rebuild', start_date: '2026-11-23', end_date: '2027-01-03', focus: 'Recovery from Ride Joburg, then run frequency and tendon load', run_km_from: 30, run_km_to: 44, long_run_from: 10, long_run_to: 18, leg_sessions: '2', key_sessions: '4 runs; 2–3 easy rides in place of runs; 10 km time trial 13 Dec; long runs 13 → 16 → 18 km', strength_emphasis: 'Build to heavy while running volume is low' },
  { name: 'Base and qualifier', start_date: '2027-01-04', end_date: '2027-02-21', focus: 'Aerobic volume, hills, long-run ladder', run_km_from: 50, run_km_to: 62, long_run_from: 21, long_run_to: 29, leg_sessions: '2', key_sessions: 'Weekly hills (jog the descents briskly) and tempo; long runs 21 → 24 → 29 km; Johnson Crane 21 km (24 Jan, ≤ 1:42); Joburg North City 42 km qualifier (7 Feb) controlled with walk breaks', strength_emphasis: 'Heavy maximum strength (3–5 × 3–6); skip race weeks' },
  { name: 'Cancún', start_date: '2027-02-22', end_date: '2027-02-28', focus: 'Recovery', run_km_from: 30, run_km_to: 40, long_run_from: null, long_run_to: null, leg_sessions: '0–1', key_sessions: 'Easy running only', strength_emphasis: 'Bodyweight only' },
  { name: 'Strength-endurance', start_date: '2027-03-01', end_date: '2027-04-04', focus: 'Sub-9 fitness test, marathon pace, downhill', run_km_from: 55, run_km_to: 100, long_run_from: 22, long_run_to: 45, leg_sessions: '1 heavy + 1 light', key_sessions: 'Vaal/Edenvale marathon 7 Mar = sub-9 fitness test (≤ 3:42 stay on sub-9); downhill repeats every 10–14 days; one damaging session a week; first ultra 45 km Sat 3 Apr', strength_emphasis: 'One heavy session with slow eccentrics + one short plyometric and calf/tibialis session' },
  { name: 'Ultra-specific', start_date: '2027-04-05', end_date: '2027-05-16', focus: 'Comrades-specific', run_km_from: 70, run_km_to: 100, long_run_from: 26, long_run_to: 50, leg_sessions: '1', key_sessions: 'One back-to-back weekend (10–11 Apr); Loskop 50 km at Comrades effort (24 Apr); choose the pace chart 26 Apr; last long run 42 km Sat 8 May on a downhill route', strength_emphasis: 'One heavy session a week, 2–3 × 3–5; none in race weeks' },
  { name: 'Taper', start_date: '2027-05-17', end_date: '2027-06-13', focus: 'Freshness', run_km_from: 70, run_km_to: 50, long_run_from: 25, long_run_to: 16, leg_sessions: '1 light, last Thu 3 Jun', key_sessions: 'Goal-pace work each week; 5–10 min controlled descents in one easy run a week; travel Fri 11 Jun', strength_emphasis: 'Light; last session Thu 3 Jun' },
];
const EVENTS = [
  { date: '2026-11-22', name: '947 Ride Joburg', kind: 'race', distance_km: 97, purpose: 'Cycling goal race', target: '2:55 (PB 3:04:57)', entry_status: 'Entered, Batch B' },
  { date: '2026-12-13', name: '10 km time trial', kind: 'test', distance_km: 10, purpose: 'Sets training paces', target: 'Even effort, solo', on_track: 'Sets training paces' },
  { date: '2027-01-24', name: 'Johnson Crane, Benoni', kind: 'race', distance_km: 21.1, purpose: 'Fitness benchmark (sub-9 needs about a 1:40 half)', target: 'Race effort; 2–3 km warm-up and cool-down', on_track: '≤ 1:42', borderline: '1:42–1:47', rethink: '> 1:47', entry_status: 'Not open' },
  { date: '2027-02-07', name: 'Joburg North City, Emmarentia', kind: 'race', distance_km: 42.2, purpose: 'Comrades qualifier — not a fitness test', target: '4:05–4:15, controlled with walk breaks', on_track: 'Finished, legs fine next day', borderline: 'Legs sore 3+ days', rethink: 'Did not finish or picked up an injury', entry_status: 'Open' },
  { date: '2027-02-22', name: 'Cancún', kind: 'travel', purpose: 'Recovery week (22–28 Feb)', target: 'Easy running only' },
  { date: '2027-03-07', name: 'Edenvale Marathon', kind: 'race', distance_km: 42.2, purpose: 'Sub-9 fitness test', target: '3:35–3:45, even effort', on_track: '≤ 3:42 → stay on the sub-9 chart', borderline: '3:42–3:50 → decide after Loskop', rethink: '> 3:50 → race the sub-9:30 chart', entry_status: 'Not open' },
  { date: '2027-04-24', name: 'Loskop, Middelburg to Loskop Dam', kind: 'race', distance_km: 50, purpose: 'Second ultra and Comrades rehearsal — not a race', target: 'Comrades effort 5:50–6:00/km (≈ 4:55–5:00), finish strong; full race-day fuel', on_track: '4:55–5:00, strong last 10 km', borderline: 'Faded in the last 10 km', rethink: 'Struggled, or slower than 5:15', entry_status: 'Not open' },
  { date: '2027-04-26', name: 'Choose the Comrades pace chart', kind: 'checkpoint', purpose: 'Sub-9 or sub-9:30, from the 7 Mar marathon and Loskop', on_track: 'Marathon ≤ 3:42 and a strong Loskop → sub-9', borderline: 'Marathon 3:42–3:50 → judge on Loskop', rethink: 'Marathon > 3:50 → sub-9:30 chart' },
  { date: '2027-05-15', name: 'Body-weight checkpoint', kind: 'checkpoint', purpose: 'Mid-May weight', on_track: '≤ 91 kg', borderline: '91–93 kg', rethink: '> 93 kg' },
  { date: '2027-06-13', name: 'Comrades Down Run (centenary)', kind: 'race', distance_km: 91, purpose: 'Goal race — Bill Rowan', target: 'Sub-9 (~5:56/km) if the chart chosen on 26 Apr says so, else sub-9:30', entry_status: 'Entered' },
];
const RACE_WEEKS = ['2027-01-24', '2027-02-07', '2027-03-07', '2027-04-24', '2027-06-13'];   // no leg gym in the week before
const RECOVERY_WEEKS = ['2027-02-08', '2027-03-08', '2027-04-26', '2027-05-10'];          // Monday dates
// [run km ceiling, long run km] per week. Race weeks: km besides the race, long 0.
const WEEK = {
  '2026-12-07': [30, 10],'2026-12-14': [36, 13], '2026-12-21': [42, 16], '2026-12-28': [44, 18],
  '2027-01-04': [50, 21], '2027-01-11': [55, 24], '2027-01-18': [30, 0], '2027-01-25': [62, 29],
  '2027-02-01': [28, 0], '2027-02-08': [42, 16], '2027-02-15': [62, 28],
  '2027-03-01': [28, 0], '2027-03-08': [55, 22], '2027-03-15': [75, 30], '2027-03-22': [85, 32], '2027-03-29': [100, 45],
  '2027-04-05': [80, 26], '2027-04-12': [90, 20], '2027-04-19': [30, 0], '2027-04-26': [70, 24],
  '2027-05-03': [100, 42], '2027-05-10': [78, 28], '2027-05-17': [70, 25], '2027-05-24': [60, 21], '2027-05-31': [50, 16],
};
const DOWNHILL_REPS = ['2027-03-15', '2027-04-12'];                 // weeks with Tuesday downhill repeats (≈ every 10–14 days with the long runs below)
const DOWNHILL_LONG = { '2027-04-03': 'first', '2027-05-08': 'last' }; // long runs that are the week's damaging session
const BACK_TO_BACK = { '2027-04-12': 28 };                          // Sunday km on tired legs after a short Saturday
const CONTROLLED_DESCENTS = ['2027-05-10', '2027-05-17', '2027-05-24', '2027-05-31'];   // 5–10 min inside the Wednesday easy run
const LAST_LEGS = '2027-06-03';

// ---------------- session builders ----------------
const S = (sport, title, description, duration_min, intensity, extra = {}) => ({ sport, title, description, duration_min, intensity, distance_km: extra.distance_km ?? null, targets: { hr_max: null, pace: null, watts: null, exercises: null, ...(extra.targets ?? {}) }, planned_load: load(duration_min ?? 0, intensity, sport) });
const REST = () => S('rest', 'Rest', 'Rest. Walk, stretch, sleep.', 0, 'rest');
const easyRun = (km, note = '') => S('run', `Easy run ${km} km`, `Conversational pace, HR under the easy cap the whole way. Flat or rolling route.${note}`, Math.round(km * EASY_PACE), 'easy', { distance_km: km, targets: { hr_max: 140 } });
const easyRide = (min, note = '') => S('ride', `Easy ride ${min} min`, `Easy spin, 190–215 W, HR under 135. Indoors on the Kickr is fine. This replaces a run: aerobic volume without the impact.${note}`, min, 'easy', { targets: { watts: '190–215 W', hr_max: 135 } });
const upper = () => S('gym_upper', 'Upper body (recovery)', 'Moderate loads, 2–3 sets of 10–12, stop 3 reps short of failure. Push, pull, overhead press, rows, core. Must not leave you tired.', 40, 'recovery', { targets: { exercises: [
  { name: 'Bench or push-up', sets: 3, reps: 10, kg: null }, { name: 'Seated row', sets: 3, reps: 12, kg: null }, { name: 'Overhead press', sets: 2, reps: 10, kg: null }, { name: 'Lat pull-down', sets: 2, reps: 12, kg: null }, { name: 'Plank / dead bug', sets: 3, reps: 1, kg: null }] } });
function legs(phase, variant, light = false) {
  const scheme = light ? [3, 8] : phase === 'Rebuild' ? [3, 6] : phase === 'Base and qualifier' ? [4, 5] : phase === 'Strength-endurance' ? [3, 5] : [3, 4];
  const [sets, reps] = scheme;
  const ecc = phase === 'Strength-endurance' || phase === 'Ultra-specific' ? ' Lower every rep for 3 seconds.' : '';
  const A = [{ name: 'Farmers carry', sets: 1, reps: 200, kg: null }, { name: 'Back squat (warm-up)', sets: 2, reps: 8, kg: null }, { name: 'Back squat', sets, reps, kg: null }, { name: 'Romanian deadlift', sets, reps, kg: null }, { name: 'Calf raise, straight knee', sets: 3, reps: 10, kg: null }, { name: 'Calf raise, bent knee', sets: 3, reps: 12, kg: null }];
  const B = [{ name: 'Bulgarian split squat', sets, reps, kg: null }, { name: 'Eccentric step-down', sets: 3, reps: 8, kg: null }, { name: 'Trap-bar deadlift', sets, reps, kg: null }, { name: 'Calf raise, straight knee', sets: 3, reps: 10, kg: null }];
  const title = light ? `Legs ${variant} (technique)` : `Legs ${variant} (heavy)`;
  const desc = (light ? 'Technique and moderate loads only — nothing that leaves you sore for the next run.' : `Heavy and low-rep: pick a load you could lift 2 more times than prescribed.${ecc}`) + ' At least 6 hours after the morning run, never within 48 h of a downhill session or long run. Log the kg so the strength trend works.';
  return S('gym_legs', title, desc, 55, light ? 'easy' : 'moderate', { targets: { workout_id: variant === 'A' ? 'legs-a' : 'legs-b', exercises: variant === 'A' ? A : B } });
}
const legsLight = (note = '') => S('gym_legs', 'Plyos and calves (light)', `Short and light: pogo hops (start low and small — ankle first), then calves and tibialis. 25–30 min. Stop the hops if the ankle goes above 3/10.${note}`, 30, 'easy', { targets: { workout_id: 'legs-plyo-calves', exercises: [
  { name: 'Pogo hops', sets: 3, reps: 10, kg: null }, { name: 'Calf raise, straight knee', sets: 3, reps: 12, kg: null }, { name: 'Calf raise, bent knee', sets: 3, reps: 12, kg: null }, { name: 'Tibialis raise', sets: 3, reps: 15, kg: null }] } });
function quality(phase, kind, km) {
  const min = Math.round(km * Q_PACE);
  const T = {
    strides: ['Easy + strides', `${km} km easy, then 6 × 20 s relaxed strides with full walk-back recovery.`, 'easy'],
    hills: ['Hill repeats', `Warm up 15 min easy. ${phase === 'Rebuild' ? '6–8' : '8–12'} × 75 s uphill at hard-but-controlled effort; jog the descents briskly with quick, light, short steps (early downhill exposure for the quads). Cool down 10 min. Stop if form breaks or the ankle complains. Press the lap button for each rep.`, 'hard'],
    tempo: ['Tempo run', `Warm up 15 min. ${phase === 'Base and qualifier' ? '25–35' : '20–25'} min at comfortably hard (HR roughly 150–160 until the TT sets paces). Cool down 10 min. Stopping rule: if HR passes 165 before halfway, finish at easy pace. Lap button on.`, 'hard'],
    downhill: ['Downhill repeats', 'Warm up 15 min. 6–10 × 2–3 min on a steady downhill at goal pace or a little faster: quick light feet, stride about 10% shorter than feels natural, jog back up. Cool down 10 min. This is the week\'s damaging session — no heavy legs within 48 h either side. Lap button on.', 'hard'],
    mp: ['Marathon-pace run', `Warm up 2 km. ${Math.max(8, Math.round(km * 0.6))} km at 5:35–5:45/km on a flat or rolling route. Cool down 2 km. Stopping rule: if pace needs HR over 160 in the first half, drop to easy. Lap button on.`, 'hard'],
    goal: ['Goal-pace run', `Warm up 2 km. ${Math.max(6, Math.round(km * 0.5))} km at 5:50–6:00/km (Comrades pace), rest easy.`, 'moderate'],
  }[kind];
  return S('run', `${T[0]} ${km} km`, T[1], min, T[2], { distance_km: km, targets: { pace: kind === 'mp' ? '5:35–5:45/km' : kind === 'goal' ? '5:50–6:00/km' : null } });
}
function longRun(phase, km, date) {
  const hours = (km * EASY_PACE) / 60;
  const fuel = hours >= 3 && date >= '2027-03-01' ? ' Fuel 70–80 g carbs per hour (glucose + fructose) from the first 30 min — gut training.'
    : km >= 25 ? ' Practise race fuelling: 60 g carbs per hour from the first 30 min.' : '';
  const dl = DOWNHILL_LONG[date];
  if (dl === 'first') return S('run', `Long run ${km} km (first ultra)`, `First ultra of the build on a rolling or downhill route. Easy and steady for the first 30 km, then 5:50–6:00/km where it feels good. This is the week's damaging session.${fuel}`, Math.round(km * EASY_PACE), 'moderate', { distance_km: km });
  if (dl === 'last') return S('run', `Long run ${km} km (last long run)`, `Last long run, 5 weeks out: a downhill route, last 10 km at 5:50–6:00/km on tired legs, short quick strides on the descents. Full race-day rehearsal — kit, shoes, breakfast and the products you will race with.${fuel}`, Math.round(km * EASY_PACE), 'moderate', { distance_km: km });
  const route = phase === 'Rebuild' || phase === 'Base and qualifier' ? ' Rolling route with one or two moderate descents (light downhill exposure).'
    : ' Flat or rolling route, no long descents (this week\'s damaging session is elsewhere). Last 5 km at 5:50–6:00/km if it feels good.';
  return S('run', `Long run ${km} km`, `Easy and steady, HR under the easy cap for the first two-thirds.${route}${fuel}`, Math.round(km * EASY_PACE), km >= 30 ? 'moderate' : 'easy', { distance_km: km });
}
const raceDay = (name, km, target, note = '') => S('race', name, `Race. ${target}. Pacing discipline over the first third; fuel from the start.${note}`, Math.round(km * 5.9), 'race', { distance_km: km });

// ---------------- build the days ----------------
const plan = [];
const put = (date, slot, s) => plan.push({ date, slot, ...s, source: 'seed', status: 'planned' });
const phaseOf = d => PHASES.find(p => d >= p.start_date && d <= p.end_date);
const lerp = (a, b, t) => a + (b - a) * t;
const r1 = x => Math.round(x);

// Recovery after Ride Joburg (to 6 Dec) — the coach has already tailored most of these days; kept for unchanged slots
const REC = {
  '2026-11-30': ['rest', 'upper'], '2026-12-01': [easyRun(6), legs('Rebuild', 'A', true)], '2026-12-02': [easyRide(60), 'rest'], '2026-12-03': [quality('Rebuild', 'strides', 6), 'rest'],
  '2026-12-04': ['rest', 'upper'], '2026-12-05': [longRun('Rebuild', 10, '2026-12-05'), 'rest'], '2026-12-06': [easyRide(75), 'rest'],
};
const tok = x => x === 'rest' ? REST() : x === 'upper' ? upper() : x;
for (const [d, [am, pm]] of Object.entries(REC)) { put(d, 'am', tok(am)); put(d, 'pm', tok(pm)); }

// From Mon 7 Dec: the weekly template
for (let wk = '2026-12-07'; wk <= '2027-06-07'; wk = add(wk, 7)) {
  const ph = phaseOf(wk) ?? phaseOf(add(wk, 6));
  const pStart = Date.parse(ph.start_date), pEnd = Date.parse(ph.end_date);
  const t = Math.min(1, Math.max(0, (Date.parse(wk) - pStart) / Math.max(1, pEnd - pStart - 6 * 864e5)));
  let km = lerp(ph.run_km_from, ph.run_km_to, t);
  let long = ph.long_run_from ? lerp(ph.long_run_from, ph.long_run_to, t) : 0;
  const recovery = RECOVERY_WEEKS.includes(wk);
  if (WEEK[wk]) [km, long] = WEEK[wk];
  else if (recovery) { km *= 0.7; long *= 0.7; }
  const days = [...Array(7)].map((_, i) => add(wk, i));
  const raceIn = RACE_WEEKS.find(r => r >= wk && r <= add(wk, 6));
  const name = ph.name;
  const early = name === 'Rebuild' || name === 'Base and qualifier';                  // through February: rides replace runs
  const dReps = DOWNHILL_REPS.includes(wk);
  const dLong = days.some(d => DOWNHILL_LONG[d]);
  const b2b = BACK_TO_BACK[wk] ?? 0;

  if (name === 'Cancún') {
    for (const d of days) { const i = dow(d); put(d, 'am', [1, 3, 5].includes(i) ? easyRun(i === 5 ? 12 : 8, ' Holiday running — easy, early, hydrate.') : i === 6 ? easyRun(6) : REST()); put(d, 'pm', REST()); }
    continue;
  }
  if (name === 'Taper' && wk === '2027-06-07') {           // race week
    const RW = [[REST(), upper()], [easyRun(8, ' Include 4 × 1 min at goal pace.'), REST()], [easyRun(6), REST()], [easyRun(5, ' 3 × 2 min at goal pace.'), REST()],
      [S('rest', 'Travel to Pietermaritzburg', 'Fly Lanseria → King Shaka. Walk, normal meals (nothing new), sleep.', 0, 'rest'), REST()], [easyRun(3, ' 15 min shake-out. Number pickup. Kit laid out.'), REST()],
      [raceDay('Comrades Down Run', 91, 'Run the chart chosen on 26 Apr (sub-9: first 50 km ≈ 4:55, Rob Roy to Durban ≈ 4:05). Cap the first 30 km by HR and feel, not pace; no more than 3–4 min ahead of the chart at Drummond; nothing faster than 5:30/km on the early climbs. 70–80 g carbs per hour from the start, drink to thirst'), REST()]];
    days.forEach((d, i) => { put(d, 'am', RW[i][0]); put(d, 'pm', RW[i][1]); });
    continue;
  }

  // weekly structure: Mon rest+upper · Tue quality (+heavy legs) · Wed easy · Thu quality/easy (+legs) · Fri easy run or ride · Sat long · Sun easy run or ride
  long = r1(long);
  const rest = Math.max(0, km - long - b2b);
  const share = early ? { tue: .34, wed: .3, thu: .36, fri: 0, sun: 0 }
    : km >= 60 ? { tue: .26, wed: .2, thu: .26, fri: .12, sun: b2b ? 0 : .16 } : km >= 45 ? { tue: .3, wed: .22, thu: .3, fri: 0, sun: .18 } : { tue: .34, wed: .3, thu: .36, fri: 0, sun: 0 };
  const kmFor = k => Math.max(5, r1(rest * share[k]));
  // Tuesday / Thursday sessions. From March only ONE damaging session a week (downhill repeats or a downhill long run) plus one marathon-pace run.
  let qTue, qThu;
  if (name === 'Rebuild') { qTue = wk < '2026-12-14' ? 'strides' : 'hills'; qThu = 'strides'; }
  else if (name === 'Base and qualifier') { qTue = 'hills'; qThu = 'tempo'; }
  else if (name === 'Taper') { qTue = 'goal'; qThu = 'goal'; }
  else if (recovery) { qTue = 'strides'; qThu = null; }
  else { qTue = dReps ? 'downhill' : 'mp';qThu = dReps && long < 40 && !b2b ? 'mp' : null; }
  // leg gym: two heavy through February; March one heavy + one light; April on one heavy; none in race weeks or within 48 h of a damaging session
  const legsTue = raceIn || dReps || recovery && name !== 'Base and qualifier' && name !== 'Rebuild' ? null
    : name === 'Taper' ? (wk < '2027-05-31' ? legs(name, 'A', true) : null) : legs(name, 'A');
  const legsThu = raceIn || recovery || dLong ? null
    : early ? legs(name, 'B')
    : name === 'Strength-endurance' || dReps ? legsLight()
    : days.includes(LAST_LEGS) ? legsLight(' Last leg session before Comrades — keep it easy.') : null;

  for (const d of days) {
    if (d < FROM) continue;
    const i = dow(d);
    const isRaceDay = EVENTS.find(e => e.date === d && e.kind !== 'travel' && e.kind !== 'checkpoint');
    if (isRaceDay) {
      if (isRaceDay.kind === 'test') put(d, 'am', S('run', '10 km time trial', 'Warm up 15 min with 4 strides. 10 km solo, even effort (first km no faster than the average). Cool down 10 min. This result sets your training paces — log it.', 70, 'race', { distance_km: 10 }));
      else if (isRaceDay.name.startsWith('Johnson')) put(d, 'am', raceDay(isRaceDay.name, 26, isRaceDay.target, ' Add 2–3 km easy before and after (about 26 km in total) — it is the long run of the week.'));
      else if (isRaceDay.name.startsWith('Joburg North')) put(d, 'am', raceDay(isRaceDay.name, isRaceDay.distance_km, isRaceDay.target, ' Qualifier only: walk 1 min every 5 km from the start, 60 g carbs per hour. Finishing with fresh legs matters more than the time.'));
      else if (isRaceDay.name.startsWith('Loskop')) put(d, 'am', raceDay(isRaceDay.name, isRaceDay.distance_km, isRaceDay.target, ' Not a race: Comrades pace and effort, Comrades kit, breakfast and products, 70–80 g carbs per hour.'));
      else put(d, 'am', raceDay(isRaceDay.name, isRaceDay.distance_km, isRaceDay.target));
      put(d, 'pm', REST()); continue;
    }
    if (raceIn && d === add(raceIn, -1)) { put(d, 'am', easyRun(4, ' Shake-out with 3 strides.')); put(d, 'pm', REST()); continue; }
    if (raceIn && raceIn !== '2026-12-13' && d > raceIn) { put(d, 'am', i === 0 ? REST() : easyRun(6)); put(d, 'pm', REST()); continue; }
    const descents = CONTROLLED_DESCENTS.includes(wk) ? ' Include 5–10 min of controlled downhill running: short quick strides, relaxed.' : '';
    switch (i) {
      case 0: put(d, 'am', REST()); put(d, 'pm', upper()); break;
      case 1: put(d, 'am', raceIn && raceIn !== '2026-12-13' ? easyRun(kmFor('tue'), ' Race week: 4 × 1 min at race pace.') : quality(name, qTue, kmFor('tue'))); put(d, 'pm', legsTue ?? REST()); break;
      case 2: put(d, 'am', easyRun(kmFor('wed'), descents)); put(d, 'pm', name === 'Rebuild' ? easyRide(45) : REST()); break;
      case 3: put(d, 'am', raceIn ? easyRun(kmFor('thu')) : qThu ? quality(name, qThu, kmFor('thu')) : easyRun(kmFor('thu'))); put(d, 'pm', legsThu ?? REST()); break;
      case 4: put(d, 'am', share.fri ? easyRun(kmFor('fri')) : early ? easyRide(60) : REST()); put(d, 'pm', share.fri || early ? REST() : upper()); break;
      case 5:
        if (raceIn && raceIn > d) { put(d, 'am', easyRun(6)); put(d, 'pm', REST()); break; }
        if (b2b) { put(d, 'am', easyRun(long, ' Back-to-back Saturday: about 2 h, easy. Tomorrow is the long one.')); put(d, 'pm', REST()); break; }
        put(d, 'am', longRun(name, long, d)); put(d, 'pm', REST()); break;
      case 6:
        if (b2b) { put(d, 'am', S('run', `Long run ${b2b} km (back-to-back)`, 'Back-to-back Sunday on tired legs from Saturday: easy, flat or rolling, last 5 km at 5:50–6:00/km if it feels good. Fuel 70–80 g carbs per hour.', Math.round(b2b * EASY_PACE), 'moderate', { distance_km: b2b })); put(d, 'pm', REST()); break; }
        put(d, 'am', share.sun ? easyRun(kmFor('sun')) : easyRide(name === 'Taper' ? 45 : early ? 90 : 75)); put(d, 'pm', share.sun && name !== 'Taper' && !early ? easyRide(45, ' Optional.') : REST()); break;
    }
  }
}

// ---------------- report / apply ----------------
const byWeek = new Map();
for (const p of plan) {
  const mon = add(p.date, -dow(p.date));
  const w = byWeek.get(mon) ?? { km: 0, load: 0, legs: 0, long: 0, rideH: 0, q: [] }; byWeek.set(mon, w);
  if (p.sport === 'run' || (p.sport === 'race' && p.distance_km)) { w.km += p.distance_km ?? 0; w.long = Math.max(w.long, p.distance_km ?? 0); }
  if (p.sport === 'gym_legs') w.legs++;
  if (p.sport === 'ride') w.rideH += (p.duration_min ?? 0) / 60;
  if (['hard'].includes(p.intensity) || p.sport === 'race' || p.title.startsWith('Long run')) w.q.push(p.title.replace(/ \d+(\.\d)? km.*$/, '').replace('Long run', 'LR'));
  w.load += p.planned_load ?? 0;
}
for (const [w, v] of byWeek) console.log(w, (phaseOf(w) ?? phaseOf(add(w, 6)))?.name.padEnd(20), `run ${String(Math.round(v.km)).padStart(3)} km  long ${String(v.long).padStart(4)}  legs ${v.legs}  ride ${v.rideH.toFixed(1)} h  ${v.q.join(', ')}`);
console.log(`${plan.length} sessions from ${FROM}`);

if (APPLY) {
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const owner = (await db.rpc('tr_owner')).data;   // this plan is Herman's
  let r = await db.from('tr_phases').delete().eq('user_id', owner); if (r.error) throw r.error;
  r = await db.from('tr_phases').insert(PHASES.map(p => ({ ...p, user_id: owner }))); if (r.error) throw r.error;
  // events: past ones keep their results; future ones are replaced
  r = await db.from('tr_events').delete().eq('user_id', owner).gte('date', FROM); if (r.error) throw r.error;
  r = await db.from('tr_events').insert(EVENTS.filter(e => e.date >= FROM).map(e => ({ on_track: null, borderline: null, rethink: null, entry_status: null, ...e, user_id: owner }))); if (r.error) throw r.error;
  // sessions: update seed rows in place (keeps the Garmin event link), never touch coach/manual ones
  const { data: kept } = await db.from('tr_planned').select('date,slot').eq('user_id', owner).gte('date', FROM).neq('source', 'seed');
  const keep = new Set((kept ?? []).map(k => k.date + k.slot));
  const rows = plan.filter(p => p.date >= FROM && !keep.has(p.date + p.slot)).map(p => ({ ...p, change_note: null, locked: false, user_id: owner }));
  for (let i = 0; i < rows.length; i += 200) { r = await db.from('tr_planned').upsert(rows.slice(i, i + 200), { onConflict: 'user_id,date,slot' }); if (r.error) throw r.error; }
  console.log(`applied: ${PHASES.length} phases, ${EVENTS.filter(e => e.date >= FROM).length} future events, ${rows.length} sessions (${keep.size} coach/manual sessions kept)`);
}
