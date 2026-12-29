// Seeds tr_phases, tr_events and the day-by-day tr_planned for Herman's Comrades 2027 plan.
// v2 (29 Nov 2026) applied the "Comrades 2027 plan review" research (gradual long-run ladder, three long runs in Apr–May,
// downhill every 10–14 days and one damaging session a week, one heavy leg session from April, 70–80 g/h on runs over 3 h).
// v3 (18 Dec 2026) reworks it after the glute spasm / lower-back setback: no running since 5 Dec, fitness down to ~36.
//   - Rehab and bike base to 3 Jan: rides hold fitness, run/walk return from Thu 24 Dec (only if the rehab allows),
//     the physio programme daily (Today → Every day), no heavy legs until the physio clears it.
//   - Long-run ladder restarts at 8 km (2 Jan) and climbs ~2 km a week; heavy legs back from February.
//   - The Jan/Feb/Mar races go: qualifier = Lesedi Easter Marathon (Easter Monday 29 Mar; moved from 5 Apr on 29 Dec) run controlled under 5 h;
//     backup = Loskop 50 km (24 Apr, limit 6:09:59); Comrades qualifying closes 3 May 2027. No Wally Hayward: too close to Loskop.
//   - Goal sub-9:30; sub-9 only if Loskop at Comrades effort and the February time trial say so (decided 26 Apr).
//   node scripts/seed-plan.mjs                      → dry run: prints a week-by-week summary
//   node scripts/seed-plan.mjs --apply              → replaces the phases, the future events and every SEED session from tomorrow on
//   node scripts/seed-plan.mjs --apply --replace-all → also replaces coach/manual sessions from tomorrow on (a full rework)
//   (rows are updated in place so the Garmin calendar events stay linked)
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const here = dirname(fileURLToPath(import.meta.url));
for (const line of readFileSync(join(here, '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/); if (m) process.env[m[1]] ??= m[2];
}
const APPLY = process.argv.includes('--apply');
const REPLACE_ALL = process.argv.includes('--replace-all');

const ymd = d => d.toISOString().slice(0, 10);
const add = (s, n) => ymd(new Date(Date.parse(s) + n * 864e5));
const dow = s => (new Date(s).getUTCDay() + 6) % 7;            // 0 = Monday
const TODAY = new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10);   // SAST
const FROM = add(TODAY, 1);                                      // never rewrite today or the past
const IF = { rest: 0, recovery: 0.6, easy: 0.7, moderate: 0.8, hard: 0.88, race: 0.92 };
const load = (min, intensity, sport) => Math.round((min / 60) * 100 * IF[intensity] ** 2 * (sport === 'gym_upper' ? 0.3 : sport === 'gym_legs' ? 0.7 : sport === 'mobility' ? 0.1 : 1));
const EASY_PACE = 6.4, Q_PACE = 6.0;                         // min/km planning estimates until the time trial

// ---------------- phases ----------------
const PHASES = [
  { name: 'Ride Joburg race week', start_date: '2026-11-16', end_date: '2026-11-22', focus: 'Taper and race — cycling first', run_km_from: 0, run_km_to: 0, long_run_from: null, long_run_to: null, leg_sessions: '0', key_sessions: 'Race-week openers; Ride Joburg Sun 22 Nov', strength_emphasis: 'No leg gym in race week' },
  { name: 'Rebuild', start_date: '2026-11-23', end_date: '2026-12-17', focus: 'Recovery from Ride Joburg, then run frequency — interrupted by the back from 7 Dec', run_km_from: 15, run_km_to: 20, long_run_from: 6, long_run_to: 10, leg_sessions: '1–2', key_sessions: 'Easy runs to 5 Dec; back sore from 7 Dec; physio 18 Dec', strength_emphasis: 'Technique loads' },
  { name: 'Rehab and bike base', start_date: '2026-12-18', end_date: '2027-01-03', focus: 'Glute/back rehab; hold fitness on the bike; run/walk return from 24 Dec', run_km_from: 0, run_km_to: 19, long_run_from: 5, long_run_to: 8, leg_sessions: '0 (rehab work only)', key_sessions: 'Physio programme daily; endurance rides 2 h on Sundays, tempo ride Wednesdays; first run/walk Thu 24 Dec only if the rehab allows', strength_emphasis: 'No heavy legs until the physio clears it; glute/back extras once she is happy' },
  { name: 'Run rebuild', start_date: '2027-01-04', end_date: '2027-02-21', focus: 'Run frequency and the long-run ladder back; bike keeps the engine', run_km_from: 25, run_km_to: 50, long_run_from: 10, long_run_to: 23, leg_sessions: '2 (back-safe in January)', key_sessions: 'Long runs 10 → 23 km (~2 km a week); strides then hills; tempo from February; 10 km time trial Wed 10 Feb; tempo ride Wednesdays', strength_emphasis: 'January back-safe (leg press, light hinge); heavy from February' },
  { name: 'Cancún', start_date: '2027-02-22', end_date: '2027-02-28', focus: 'Recovery', run_km_from: 30, run_km_to: 34, long_run_from: null, long_run_to: null, leg_sessions: '0', key_sessions: 'Easy running only', strength_emphasis: 'Bodyweight only' },
  { name: 'Strength-endurance', start_date: '2027-03-01', end_date: '2027-04-11', focus: 'Volume, downhill, the qualifier', run_km_from: 48, run_km_to: 62, long_run_from: 24, long_run_to: 42, leg_sessions: '1 heavy + 1 light', key_sessions: 'Long runs 24 → 30 km; downhill repeats 9 Mar; marathon-pace runs; easy week from 22 Mar; Lesedi Easter Marathon Mon 29 Mar = Comrades qualifier, controlled under 5 h; then a recovery week', strength_emphasis: 'One heavy session with slow eccentrics + one short plyometric and calf/tibialis session' },
  { name: 'Ultra-specific', start_date: '2027-04-12', end_date: '2027-05-16', focus: 'Comrades-specific', run_km_from: 55, run_km_to: 85, long_run_from: 28, long_run_to: 50, leg_sessions: '1', key_sessions: 'Downhill repeats 13 Apr; Loskop 50 km at Comrades effort (24 Apr, also the backup qualifier); choose the pace chart 26 Apr; last long run 40 km Sat 8 May on a downhill route', strength_emphasis: 'One heavy session a week, 2–3 × 3–5; none in race weeks' },
  { name: 'Taper', start_date: '2027-05-17', end_date: '2027-06-13', focus: 'Freshness', run_km_from: 60, run_km_to: 45, long_run_from: 22, long_run_to: 14, leg_sessions: '1 light, last Thu 3 Jun', key_sessions: 'Goal-pace work each week; 5–10 min controlled descents in one easy run a week; travel Fri 11 Jun', strength_emphasis: 'Light; last session Thu 3 Jun' },
];
const EVENTS = [
  { date: '2026-11-22', name: '947 Ride Joburg', kind: 'race', distance_km: 97, purpose: 'Cycling goal race', target: '2:55 (PB 3:04:57)', entry_status: 'Entered, Batch B' },
  { date: '2027-02-10', name: '10 km time trial', kind: 'test', distance_km: 10, purpose: 'Sets training paces after the rebuild', target: 'Even effort, solo, flat', on_track: '≤ 47 min', borderline: '47–50 min', rethink: '> 50 min' },
  { date: '2027-02-22', name: 'Cancún', kind: 'travel', purpose: 'Recovery week (22–28 Feb)', target: 'Easy running only' },
  { date: '2027-03-29', name: 'Lesedi Easter Marathon, Heidelberg', kind: 'race', distance_km: 42.2, purpose: 'Comrades qualifier (must be under 5 h, by 3 May) — not a race', target: '4:15–4:30, controlled, walk 1 min every 5 km', on_track: 'Under 4:40 and legs fine next day', borderline: '4:40–5:00', rethink: 'Over 5:00 → Loskop becomes the qualifier', entry_status: 'Entry not confirmed. Heidelberg Aerodrome, 06:00, R350, entries on OnReg; listed as a Comrades qualifier (runningcalendar.co.za, date confirmed by the organiser)' },
  { date: '2027-04-24', name: 'Loskop, Middelburg to Loskop Dam', kind: 'race', distance_km: 50, purpose: 'Comrades rehearsal at Comrades effort — and the backup qualifier', target: 'Comrades effort 6:00–6:10/km (≈ 5:00–5:10), finish strong; full race-day fuel', on_track: 'Under 5:10, strong last 10 km', borderline: 'Faded in the last 10 km', rethink: 'Struggled, or slower than 5:30', entry_status: 'Open — OnReg/PeakTiming, R540 (half deposit OK, balance by 9 Mar); 3,500 cap; date still provisional' },
  { date: '2027-04-26', name: 'Choose the Comrades pace chart', kind: 'checkpoint', purpose: 'Sub-9:30 (default) or sub-9, from the February time trial and Loskop', on_track: 'Strong Loskop at 6:00/km and TT ≤ 46 min → consider sub-9', borderline: 'Loskop solid → sub-9:30', rethink: 'Loskop a struggle → sub-10 chart' },
  { date: '2027-05-15', name: 'Body-weight checkpoint', kind: 'checkpoint', purpose: 'Mid-May weight', on_track: '≤ 91 kg', borderline: '91–93 kg', rethink: '> 93 kg' },
  { date: '2027-06-13', name: 'Comrades Down Run (centenary)', kind: 'race', distance_km: 91, purpose: 'Goal race', target: 'Sub-9:30 (≈ 6:16/km); sub-9 only if the 26 Apr check says so', entry_status: 'Entered, paid in full. Qualifier must be on the entry profile by 3 May 2027, 16:30' },
];
const RACE_WEEKS = ['2027-03-29', '2027-04-24', '2027-06-13'];   // no leg gym in the race week
const RECOVERY_WEEKS = ['2027-04-26', '2027-05-10'];          // Monday dates
// [run km ceiling, long run km] per week. Race weeks: km besides the race, long 0.
const WEEK = {
  '2027-01-04': [25, 10], '2027-01-11': [30, 12], '2027-01-18': [34, 14], '2027-01-25': [38, 16],
  '2027-02-01': [42, 18], '2027-02-08': [46, 20], '2027-02-15': [50, 23],
  '2027-03-01': [48, 24], '2027-03-08': [56, 27], '2027-03-15': [62, 30], '2027-03-22': [34, 0], '2027-03-29': [20, 0],
  '2027-04-05': [52, 24], '2027-04-12': [62, 28], '2027-04-19': [28, 0], '2027-04-26': [55, 20],
  '2027-05-03': [85, 40], '2027-05-10': [65, 25], '2027-05-17': [60, 22], '2027-05-24': [52, 18], '2027-05-31': [45, 14],
};
const DOWNHILL_REPS = ['2027-03-08', '2027-04-12'];               // weeks with Tuesday downhill repeats; Lesedi, Loskop and 8 May are the later damaging sessions
const DOWNHILL_LONG = { '2027-05-08': 'last' };                  // long runs that are the week's damaging session
const BACK_TO_BACK = {};
const CONTROLLED_DESCENTS = ['2027-05-10', '2027-05-17', '2027-05-24', '2027-05-31'];   // 5–10 min inside the Wednesday easy run
const LAST_LEGS = '2027-06-03';
const BACK_SAFE_UNTIL = '2027-02-01';                             // January leg sessions are back-safe

// ---------------- session builders ----------------
const S = (sport, title, description, duration_min, intensity, extra = {}) => ({ sport, title, description, duration_min, intensity, distance_km: extra.distance_km ?? null, targets: { hr_max: null, pace: null, watts: null, exercises: null, ...(extra.targets ?? {}) }, planned_load: load(duration_min ?? 0, intensity, sport) });
const REST = () => S('rest', 'Rest', 'Rest. Walk, stretch, sleep. Do the physio routine (Today → Every day).', 0, 'rest');
const easyRun = (km, note = '') => S('run', `Easy run ${km} km`, `Conversational pace, HR under the easy cap the whole way. Flat or rolling route.${note}`, Math.round(km * EASY_PACE), 'easy', { distance_km: km, targets: { hr_max: 140 } });
const easyRide = (min, note = '') => S('ride', `Easy ride ${min} min`, `Easy spin, 190–215 W, HR under 135. Indoors or out. Aerobic volume without the impact.${note}`, min, 'easy', { targets: { watts: '190–215 W', hr_max: 135 } });
const enduranceRide = (min = 120, note = '') => S('ride', `Endurance ride ${min >= 120 ? `${min / 60} h` : `${min} min`}`, `Steady endurance, 200–220 W, HR under 135, seated. Holds the Ride Joburg base while running rebuilds.${note}`, min, 'easy', { targets: { watts: '200–220 W', hr_max: 135 } });
const tempoRide = (note = '') => S('ride', 'Tempo ride 75 min', `20 min easy, 2 × 15 min at 245–265 W (tempo) with 5 min easy between, rest easy. Keeps the cycling engine ticking without hurting the legs for running. Lap button on.${note}`, 75, 'moderate', { targets: { watts: '245–265 W', hr_max: 155 } });
const runWalk = (km, note = '') => S('run', `Run/walk ${km} km`, `Return to running: 4 min easy run, 1 min walk, repeat. Flat route, HR under 140. ONLY if the glute and back have settled (no pain at rest, no tingling down the leg); otherwise ride 45 min easy instead. Any pull in the glute or tingling: stop and walk home.${note}`, Math.round(km * 7), 'easy', { distance_km: km, targets: { hr_max: 140 } });
const extras = () => S('mobility', 'Glute and back extras', 'The optional glute/back strength and mobility workout (Workouts → Glute and back extras) — only once the physio is happy with it. 15 min, gentle, nothing that brings back sharp pain or tingling.', 15, 'recovery', { targets: { workout_id: 'glute-back-extras' } });
const upper = () => S('gym_upper', 'Upper body (recovery)', 'Moderate loads, 2–3 sets of 10–12, stop 3 reps short of failure. Machines and supported positions while the back recovers (no bent-over rows or heavy overhead pressing standing). Must not leave you tired.', 40, 'recovery', { targets: { workout_id: 'upper-body-machines-all-round-r2qi' } });
function legs(phase, variant, light = false, backSafe = false) {
  const scheme = light ? [3, 8] : phase === 'Run rebuild' ? [4, 5] : phase === 'Strength-endurance' ? [3, 5] : [3, 4];
  const [sets, reps] = backSafe ? [3, 10] : scheme;
  const ecc = phase === 'Strength-endurance' || phase === 'Ultra-specific' ? ' Lower every rep for 3 seconds.' : '';
  const A = [{ name: 'Farmers carry', sets: 1, reps: 200, kg: null }, { name: 'Back squat (warm-up)', sets: 2, reps: 8, kg: null }, { name: backSafe ? 'Leg press' : 'Back squat', sets, reps, kg: null }, { name: backSafe ? 'Dumbbell Romanian deadlift' : 'Romanian deadlift', sets, reps, kg: null }, { name: 'Calf raise, straight knee', sets: 3, reps: 10, kg: null }, { name: 'Calf raise, bent knee', sets: 3, reps: 12, kg: null }];
  const B = [{ name: 'Bulgarian split squat', sets, reps, kg: null }, { name: 'Eccentric step-down', sets: 3, reps: 8, kg: null }, { name: backSafe ? 'Leg press' : 'Trap-bar deadlift', sets, reps, kg: null }, { name: 'Calf raise, straight knee', sets: 3, reps: 10, kg: null }];
  const title = backSafe ? `Legs ${variant} (back-safe)` : light ? `Legs ${variant} (technique)` : `Legs ${variant} (heavy)`;
  const desc = (backSafe ? 'Back-safe while the glute/back settles: swap the barbell squat for the leg press and keep the hinge light (Swap button in the session). Moderate loads, 2–3 reps in the tank; skip anything that pulls in the glute or tingles down the leg.'
    : light ? 'Technique and moderate loads only — nothing that leaves you sore for the next run.' : `Heavy and low-rep: pick a load you could lift 2 more times than prescribed.${ecc}`) + ' At least 6 hours after the morning run, never within 48 h of a downhill session or long run. Log the kg so the strength trend works.';
  return S('gym_legs', title, desc, backSafe ? 45 : 55, light || backSafe ? 'easy' : 'moderate', { targets: { workout_id: variant === 'A' ? 'legs-a' : 'legs-b', exercises: variant === 'A' ? A : B } });
}
const legsLight = (note = '') => S('gym_legs', 'Plyos and calves (light)', `Short and light: pogo hops (start low and small — ankle first), then calves and tibialis. 25–30 min. Stop the hops if the ankle goes above 3/10 or the glute complains.${note}`, 30, 'easy', { targets: { workout_id: 'legs-plyo-calves', exercises: [
  { name: 'Pogo hops', sets: 3, reps: 10, kg: null }, { name: 'Calf raise, straight knee', sets: 3, reps: 12, kg: null }, { name: 'Calf raise, bent knee', sets: 3, reps: 12, kg: null }, { name: 'Tibialis raise', sets: 3, reps: 15, kg: null }] } });
function quality(phase, kind, km) {
  const min = Math.round(km * Q_PACE);
  const T = {
    strides: ['Easy + strides', `${km} km easy, then 6 × 20 s relaxed strides with full walk-back recovery.`, 'easy'],
    hills: ['Hill repeats', `Warm up 15 min easy. 6–10 × 75 s uphill at hard-but-controlled effort; jog the descents briskly with quick, light, short steps (early downhill exposure for the quads). Cool down 10 min. Stop if form breaks, the ankle complains or the glute pulls. Press the lap button for each rep.`, 'hard'],
    tempo: ['Tempo run', `Warm up 15 min. 20–30 min at comfortably hard (HR roughly 150–160 until the time trial sets paces). Cool down 10 min. Stopping rule: if HR passes 165 before halfway, finish at easy pace. Lap button on.`, 'hard'],
    downhill: ['Downhill repeats', 'Warm up 15 min. 6–10 × 2–3 min on a steady downhill at goal pace or a little faster: quick light feet, stride about 10% shorter than feels natural, jog back up. Cool down 10 min. This is the week\'s damaging session — no heavy legs within 48 h either side. Lap button on.', 'hard'],
    mp: ['Marathon-pace run', `Warm up 2 km. ${Math.max(8, Math.round(km * 0.6))} km at 5:45–5:55/km on a flat or rolling route. Cool down 2 km. Stopping rule: if pace needs HR over 160 in the first half, drop to easy. Lap button on.`, 'hard'],
    goal: ['Goal-pace run', `Warm up 2 km. ${Math.max(6, Math.round(km * 0.5))} km at 6:05–6:15/km (Comrades pace), rest easy.`, 'moderate'],
  }[kind];
  return S('run', `${T[0]} ${km} km`, T[1], min, T[2], { distance_km: km, targets: { pace: kind === 'mp' ? '5:45–5:55/km' : kind === 'goal' ? '6:05–6:15/km' : null } });
}
function longRun(phase, km, date) {
  const hours = (km * EASY_PACE) / 60;
  const fuel = hours >= 3 && date >= '2027-03-01' ? ' Fuel 70–80 g carbs per hour (glucose + fructose) from the first 30 min — gut training.'
    : km >= 20 ? ' Practise race fuelling: 60 g carbs per hour from the first 30 min.' : '';
  if (DOWNHILL_LONG[date] === 'last') return S('run', `Long run ${km} km (last long run)`, `Last long run, 5 weeks out: a downhill route, last 10 km at 6:05–6:15/km on tired legs, short quick strides on the descents. Full race-day rehearsal — kit, shoes, breakfast and the products you will race with.${fuel}`, Math.round(km * EASY_PACE), 'moderate', { distance_km: km });
  const route = phase === 'Run rebuild' ? ' Flat or gently rolling route while the glute settles; one or two easy descents from February.'
    : ' Rolling route. Last 5 km at 6:05–6:15/km if it feels good.';
  return S('run', `Long run ${km} km`, `Easy and steady, HR under the easy cap for the first two-thirds.${route}${fuel}`, Math.round(km * EASY_PACE), km >= 30 ? 'moderate' : 'easy', { distance_km: km });
}
const raceDay = (name, km, target, note = '') => S('race', name, `Race. ${target}. Pacing discipline over the first third; fuel from the start.${note}`, Math.round(km * 6.1), 'race', { distance_km: km });

// ---------------- build the days ----------------
const plan = [];
const put = (date, slot, s) => plan.push({ date, slot, ...s, source: 'seed', status: 'planned' });
const phaseOf = d => PHASES.find(p => d >= p.start_date && d <= p.end_date);
const lerp = (a, b, t) => a + (b - a) * t;
const r1 = x => Math.round(x);

// Rehab and bike base (19 Dec – 3 Jan): day by day
const REHAB = {
  '2026-12-19': [easyRide(90, ' In place of the long run — no running until about Wednesday.'), REST()],
  '2026-12-20': [enduranceRide(120), REST()],
  '2026-12-21': [REST(), upper()],
  '2026-12-22': [easyRide(60, ' No hard efforts while the glute settles.'), REST()],
  '2026-12-23': [REST(), tempoRide(' Keep it easy instead if the glute complains on the bike.')],
  '2026-12-24': [runWalk(5, ' First run back.'), REST()],
  '2026-12-25': [easyRide(60, ' Christmas spin.'), REST()],
  '2026-12-26': [runWalk(5), REST()],
  '2026-12-27': [enduranceRide(120), REST()],
  '2026-12-28': [REST(), upper()],
  '2026-12-29': [easyRun(5, ' Continuous if the run/walks felt fine; otherwise run/walk again.'), extras()],
  '2026-12-30': [REST(), tempoRide()],
  '2026-12-31': [easyRun(6), extras()],
  '2027-01-01': [easyRide(60), REST()],
  '2027-01-02': [longRun('Run rebuild', 8, '2027-01-02'), REST()],
  '2027-01-03': [enduranceRide(120), REST()],
};
for (const [d, [am, pm]] of Object.entries(REHAB)) { put(d, 'am', am); put(d, 'pm', pm); }

// From Mon 4 Jan: the weekly template
for (let wk = '2027-01-04'; wk <= '2027-06-07'; wk = add(wk, 7)) {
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
  const early = name === 'Run rebuild';                       // January–February: rides replace runs, tempo ride on Wednesdays
  const backSafe = wk < BACK_SAFE_UNTIL;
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
      [raceDay('Comrades Down Run', 91, 'Run the chart chosen on 26 Apr (sub-9:30 ≈ 6:16/km average). Cap the first 30 km by HR and feel, not pace; no more than 3–4 min ahead of the chart at Drummond; walk the steep early climbs. 70–80 g carbs per hour from the start, drink to thirst'), REST()]];
    days.forEach((d, i) => { put(d, 'am', RW[i][0]); put(d, 'pm', RW[i][1]); });
    continue;
  }

  if (RACE_WEEKS.includes(add(wk, 7))) {                  // the race is next Monday: an easy week, no legs, no long run
    const PRE = [[REST(), upper()], [easyRun(8, ' Include 4 × 1 min at 6:00–6:20/km, just to stay sharp.'), REST()], [easyRun(6), REST()], [easyRun(8), REST()], [REST(), REST()],
      [easyRun(8, ' In place of the long run: the marathon is on Monday.'), REST()], [easyRun(4, ' Shake-out with 3 strides. Kit laid out, normal carbs through the day.'), REST()]];
    days.forEach((d, i) => { if (d >= FROM) { put(d, 'am', PRE[i][0]); put(d, 'pm', PRE[i][1]); } });
    continue;
  }

  // weekly structure: Mon rest+upper · Tue quality (+legs) · Wed easy (+tempo ride Jan–Feb) · Thu quality/easy (+legs) · Fri easy run or ride · Sat long · Sun easy run or endurance ride
  long = r1(long);
  const rest = Math.max(0, km - long - b2b);
  const share = early ? { tue: .34, wed: .3, thu: .36, fri: 0, sun: 0 }
    : km >= 60 ? { tue: .26, wed: .2, thu: .26, fri: .12, sun: .16 } : km >= 45 ? { tue: .3, wed: .22, thu: .3, fri: 0, sun: .18 } : { tue: .34, wed: .3, thu: .36, fri: 0, sun: 0 };
  const kmFor = k => Math.max(5, r1(rest * share[k]));
  let qTue, qThu;
  if (early) { qTue = wk < '2027-01-18' ? 'strides' : 'hills'; qThu = wk < '2027-02-01' ? 'strides' : 'tempo'; }
  else if (name === 'Taper') { qTue = 'goal'; qThu = 'goal'; }
  else if (recovery) { qTue = 'strides'; qThu = null; }
  else { qTue = dReps ? 'downhill' : wk === '2027-04-05' ? 'strides' : 'mp'; qThu = dReps && long < 40 ? 'mp' : null; }
  // leg gym: January back-safe ×2; February heavy ×2; March one heavy + one light; from April one heavy; none in race weeks or near a damaging session
  const legsTue = raceIn || dReps || (recovery && !early) ? null
    : name === 'Taper' ? (wk < '2027-05-31' ? legs(name, 'A', true) : null) : legs(name, 'A', false, backSafe);
  const legsThu = raceIn || recovery || dLong ? null
    : early ? legs(name, 'B', false, backSafe)
    : name === 'Strength-endurance' || dReps ? legsLight()
    : days.includes(LAST_LEGS) ? legsLight(' Last leg session before Comrades — keep it easy.') : null;

  for (const d of days) {
    if (d < FROM) continue;
    const i = dow(d);
    const isRaceDay = EVENTS.find(e => e.date === d && e.kind !== 'travel' && e.kind !== 'checkpoint');
    if (isRaceDay) {
      if (isRaceDay.kind === 'test') {
        put(d, 'am', S('run', '10 km time trial', 'Warm up 15 min with 4 strides. 10 km solo on a flat route, even effort (first km no faster than the average). Cool down 10 min. This result resets your training paces — log it.', 70, 'race', { distance_km: 10 }));
        put(d, 'pm', REST()); continue;
      }
      if (isRaceDay.name.startsWith('Lesedi')) put(d, 'am', raceDay(isRaceDay.name, isRaceDay.distance_km, isRaceDay.target, ' Qualifier only — under 5 h is all that counts. Walk 1 min every 5 km from the start, 60–70 g carbs per hour. Fresh legs the next day matter more than the time.'));
      else if (isRaceDay.name.startsWith('Loskop')) put(d, 'am', raceDay(isRaceDay.name, isRaceDay.distance_km, isRaceDay.target, ' Not a race: Comrades pace and effort, Comrades kit, breakfast and products, 70–80 g carbs per hour.'));
      else put(d, 'am', raceDay(isRaceDay.name, isRaceDay.distance_km, isRaceDay.target));
      put(d, 'pm', REST()); continue;
    }
    if (raceIn && d === add(raceIn, -1)) { put(d, 'am', easyRun(4, ' Shake-out with 3 strides.')); put(d, 'pm', REST()); continue; }
    if (raceIn && d > raceIn) {                             // the days after a marathon or ultra: rides first, then easy runs
      const since = (Date.parse(d) - Date.parse(raceIn)) / 864e5;
      put(d, 'am', since === 1 ? REST() : since === 2 || since === 4 ? easyRide(45, ' Recovery spin after the race.') : easyRun(since >= 5 ? 10 : 6, since >= 5 ? ' Easy; longest run of the week.' : ''));
      put(d, 'pm', REST()); continue;
    }
    const descents = CONTROLLED_DESCENTS.includes(wk) ? ' Include 5–10 min of controlled downhill running: short quick strides, relaxed.' : '';
    switch (i) {
      case 0: put(d, 'am', REST()); put(d, 'pm', upper()); break;
      case 1: put(d, 'am', raceIn ? easyRun(kmFor('tue'), ' Race week: 4 × 1 min at race pace.') : quality(name, qTue, kmFor('tue'))); put(d, 'pm', legsTue ?? REST()); break;
      case 2: put(d, 'am', easyRun(kmFor('wed'), descents)); put(d, 'pm', early ? tempoRide() : REST()); break;
      case 3: put(d, 'am', raceIn ? easyRun(kmFor('thu')) : qThu ? quality(name, qThu, kmFor('thu')) : easyRun(kmFor('thu'))); put(d, 'pm', legsThu ?? REST()); break;
      case 4: put(d, 'am', share.fri ? easyRun(kmFor('fri')) : early ? easyRide(60) : REST()); put(d, 'pm', share.fri || early ? REST() : upper()); break;
      case 5:
        if (raceIn && raceIn > d) { put(d, 'am', easyRun(6)); put(d, 'pm', REST()); break; }
        put(d, 'am', longRun(name, long, d)); put(d, 'pm', REST()); break;
      case 6:
        if (raceIn && raceIn === add(d, 1)) { put(d, 'am', easyRun(4, ' Shake-out with 3 strides.')); put(d, 'pm', REST()); break; }
        put(d, 'am', share.sun ? easyRun(kmFor('sun')) : name === 'Taper' ? easyRide(45) : early ? enduranceRide(120) : easyRide(75)); put(d, 'pm', share.sun && name !== 'Taper' && !early ? easyRide(45, ' Optional.') : REST()); break;
    }
  }
}

// ---------------- report / apply ----------------
const byWeek = new Map();
for (const p of plan) {
  if (p.date < FROM) continue;
  const mon = add(p.date, -dow(p.date));
  const w = byWeek.get(mon) ?? { km: 0, load: 0, legs: 0, long: 0, rideH: 0, q: [] }; byWeek.set(mon, w);
  if (p.sport === 'run' || (p.sport === 'race' && p.distance_km)) { w.km += p.distance_km ?? 0; w.long = Math.max(w.long, p.distance_km ?? 0); }
  if (p.sport === 'gym_legs') w.legs++;
  if (p.sport === 'ride') w.rideH += (p.duration_min ?? 0) / 60;
  if (['hard'].includes(p.intensity) || p.sport === 'race' || p.title.startsWith('Long run')) w.q.push(p.title.replace(/ \d+(\.\d)? km.*$/, '').replace('Long run', 'LR'));
  w.load += p.planned_load ?? 0;
}
for (const [w, v] of byWeek) console.log(w, (phaseOf(w) ?? phaseOf(add(w, 6)))?.name.padEnd(20), `run ${String(Math.round(v.km)).padStart(3)} km  long ${String(v.long).padStart(4)}  legs ${v.legs}  ride ${v.rideH.toFixed(1)} h  load ${String(v.load).padStart(3)}  ${v.q.join(', ')}`);
console.log(`${plan.filter(p => p.date >= FROM).length} sessions from ${FROM}${REPLACE_ALL ? ' (replacing coach/manual sessions too)' : ''}`);

if (APPLY) {
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const owner = (await db.rpc('tr_owner')).data;   // this plan is Herman's
  let r = await db.from('tr_phases').delete().eq('user_id', owner); if (r.error) throw r.error;
  r = await db.from('tr_phases').insert(PHASES.map(p => ({ ...p, user_id: owner }))); if (r.error) throw r.error;
  // events: past ones keep their results; future ones are replaced
  r = await db.from('tr_events').delete().eq('user_id', owner).gte('date', FROM); if (r.error) throw r.error;
  r = await db.from('tr_events').insert(EVENTS.filter(e => e.date >= FROM).map(e => ({ on_track: null, borderline: null, rethink: null, entry_status: null, ...e, user_id: owner }))); if (r.error) throw r.error;
  // sessions: update rows in place (keeps the Garmin event link); coach/manual ones are kept unless --replace-all
  const { data: kept } = REPLACE_ALL ? { data: [] } : await db.from('tr_planned').select('date,slot').eq('user_id', owner).gte('date', FROM).neq('source', 'seed');
  const keep = new Set((kept ?? []).map(k => k.date + k.slot));
  const rows = plan.filter(p => p.date >= FROM && !keep.has(p.date + p.slot)).map(p => ({ ...p, change_note: null, locked: false, user_id: owner }));
  for (let i = 0; i < rows.length; i += 200) { r = await db.from('tr_planned').upsert(rows.slice(i, i + 200), { onConflict: 'user_id,date,slot' }); if (r.error) throw r.error; }
  console.log(`applied: ${PHASES.length} phases, ${EVENTS.filter(e => e.date >= FROM).length} future events, ${rows.length} sessions (${keep.size} coach/manual sessions kept)`);
}
