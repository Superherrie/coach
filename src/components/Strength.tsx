import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Icon from './Icon'
import { Card, Scale } from './ui'
import { getEvents, getPhases, getPlanned, getSets, useLoad } from '../lib/data'
import { addDays, dmy, monday, today } from '../lib/format'
import { e1rm, history, modeFor, repeatLast, suggest, type Mode, type Suggestion } from '../lib/progression'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import type { GymSet } from '../lib/types'
import type { WEx, Workout } from '../pages/Workouts'

interface Row { kg: string; reps: string; rir: string; done: boolean }
/** an alternative for an exercise: anything not given is taken from the exercise it replaces */
export interface Alt { name: string; load?: string; increment_kg?: number; rep_min?: number; rep_max?: number; per_side?: boolean; unit?: string; cues?: string[] }
// unit: a carry or similar logged as distance ('m') instead of reps — fixed sets, no 1RM records, distance in the reps column
type ExS = WEx & { type?: string; rep_min?: number; rep_max?: number; increment_kg?: number; load?: string; unit?: string; alts?: Alt[] }
const dosage = (e: ExS, sets?: number) => e.unit
  ? `${e.sets ?? 1} × ${e.rep_max} ${e.unit}`
  : `${sets || e.sets} × ${e.rep_min === e.rep_max ? e.rep_max : `${e.rep_min}–${e.rep_max}`}${e.per_side ? ' each leg' : ''}`
/** the exercise as done today: the original, or alternative i laid over it */
const resolve = (e: ExS, i?: number): ExS => {
  const a = i != null && i >= 0 ? e.alts?.[i] : undefined
  return a ? { ...e, ...a, cues: a.cues ?? [], why: undefined, video_id: null, video_title: null, video_channel: null } : e
}

/** suggestions for today, aware of the training phase (build / hold / skip) */
// eslint-disable-next-line react-refresh/only-export-components
export function useSuggestions(w: Workout) {
  const { data } = useLoad(async () => {
    const t = today(), wk = monday(t)
    const [sets, phases, events, planned] = await Promise.all([getSets(addDays(t, -365)), getPhases(), getEvents(), getPlanned(addDays(wk, -7), addDays(wk, 6))])
    const load = (a: string, b: string) => planned.filter(p => p.date >= a && p.date <= b).reduce((s, p) => s + (p.planned_load ?? 0), 0)
    const mode = modeFor(t, phases, events, { thisWeek: load(wk, addDays(wk, 6)), lastWeek: load(addDays(wk, -7), addDays(wk, -1)) })
    return { sets, mode }
  }, [w.id])
  return useMemo(() => {
    const sets = data?.sets ?? []
    const per = Object.fromEntries((w.exercises as ExS[]).map(e => { const past = history(sets, e.name); return [e.key, { s: suggest(e, past, data?.mode), past }] }))
    return { per, mode: data?.mode, sets, ready: !!data }
  }, [data, w])
}

function ModeBanner({ m }: { m?: Mode }) {
  if (!m) return null
  const c = m.kind === 'skip' ? 'bg-bad/10 text-bad' : m.kind === 'hold' ? 'bg-warn/12 text-warn' : 'bg-good/10 text-good'
  return <p className={`rounded-xl px-3 py-2 text-sm ${c}`}><b>{m.label}.</b> {m.why}</p>
}

export function NextWeights({ w }: { w: Workout }) {
  const { per, mode } = useSuggestions(w)
  return (
    <Card title="This session" sub="Weights from your last session, by double progression, adjusted for where you are in the plan">
      <ModeBanner m={mode} />
      <ul className="text-sm divide-y divide-line mt-2">
        {(w.exercises as ExS[]).map(e => { const x = per[e.key]; return (
          <li key={e.key} className="py-2 flex items-center gap-2">
            <span className="flex-1 min-w-0">{e.name}<span className="block text-xs text-muted">{dosage(e, x?.s.sets)}{x?.past[0] ? ` · last ${dmy(x.past[0].date, { year: false })}` : ''}{e.alts?.length ? ` · or ${e.alts.map(a => a.name).join(', ')}` : ''}</span></span>
            {!e.unit && <Dir s={x?.s} />}
          </li>
        ) })}
      </ul>
    </Card>
  )
}

function Dir({ s }: { s?: Suggestion }) {
  if (!s) return null
  const c = s.dir === 'up' ? 'text-good' : s.dir === 'down' ? 'text-warn' : s.dir === 'skip' ? 'text-bad' : 'text-ink'
  return <span className={`num font-semibold ${c}`}>{s.dir === 'up' ? '↑ ' : s.dir === 'down' ? '↓ ' : s.dir === 'hold' ? '= ' : ''}{s.dir === 'skip' ? 'skip' : s.kg != null ? `${s.kg} kg` : 'choose'}</span>
}

function beep() {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ctx = new ((window as any).AudioContext || (window as any).webkitAudioContext)(); const o = ctx.createOscillator(), g = ctx.createGain()
    o.frequency.value = 880; o.connect(g); g.connect(ctx.destination); g.gain.setValueAtTime(0.25, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3); o.start(); o.stop(ctx.currentTime + 0.3)
  } catch { /* no audio */ }
  try { navigator.vibrate?.([150, 80, 150]) } catch { /* no vibration */ }
}

const clock = (s: number) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}` }

/** session clock (own state, so only this ticks every second) */
function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  return <span className="display text-2xl num" title="Time since you started">{clock(Math.max(0, Math.floor((now - since) / 1000)))}</span>
}

/** rest countdown to a fixed end time (right even if the phone slept); only this ticks, so typing isn't disturbed */
function RestBar({ until, next, onAdd, onDone }: { until: number; next: string; onAdd: () => void; onDone: () => void }) {
  const [now, setNow] = useState(Date.now())
  const left = Math.max(0, Math.ceil((until - now) / 1000))
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t) }, [])
  useEffect(() => { if (left <= 0) { beep(); onDone() } }, [left, onDone])
  return (
    <div className="rounded-2xl bg-brand-deep text-white px-3 py-2 mb-2 flex items-center gap-3">
      <span className="display text-3xl num w-16">{clock(left)}</span>
      <span className="flex-1 min-w-0 text-sm"><span className="block text-white/60 text-xs">Rest · next</span><span className="truncate block">{next}</span></span>
      <button className="chip !bg-white/15 !text-white" onClick={onAdd}>+30s</button>
      <button className="chip !bg-white/15 !text-white" onClick={onDone}>Skip</button>
    </div>
  )
}

/** personal records: today's best estimated 1RM per lift against everything before today */
function prs(exs: ExS[], rows: Record<string, Row[]>, past: GymSet[]) {
  return exs.filter(e => !e.unit).flatMap(e => {
    const todayBest = Math.max(0, ...(rows[e.key] ?? []).filter(r => r.done && +r.kg > 0 && +r.reps > 0).map(r => e1rm(+r.kg, +r.reps)))
    const before = Math.max(0, ...past.filter(s => s.exercise.toLowerCase() === e.name.toLowerCase() && s.date < today() && s.kg && s.reps).map(s => e1rm(s.kg!, s.reps!)))
    return todayBest > 0 && todayBest > before ? [{ name: e.name, e1rm: Math.round(todayBest), prev: before ? Math.round(before) : null }] : []
  })
}

/** the gym session: every exercise with its sets; kg / reps pre-filled from the progression, ✓ starts the rest timer,
 *  Swap trades an exercise for one of its alternatives (with that exercise's own history and suggestion) */
export function StrengthPlayer({ w, onExit }: { w: Workout; onExit: () => void }) {
  const nav = useNavigate()
  const { logOnly } = useAuth()                       // log-only: last time's numbers, no advice
  const { mode: planMode, sets: past, ready } = useSuggestions(w)
  const mode = logOnly ? undefined : planMode
  const base = w.exercises as ExS[]
  // the session in progress (start time, sets, swaps) survives the phone killing the app between sets
  const draftKey = `tr-player:${w.id}:${today()}`
  const draft = useMemo(() => { try { return JSON.parse(localStorage.getItem(draftKey) ?? 'null') as { started: number; rows: Record<string, Row[]>; pick?: Record<string, number> } | null } catch { return null } }, [draftKey])
  const [rows, setRows] = useState<Record<string, Row[]>>(draft?.rows ?? {})
  const [pick, setPick] = useState<Record<string, number>>(draft?.pick ?? {})
  const [swapOpen, setSwapOpen] = useState<string>()
  const [rest, setRest] = useState<{ until: number; next: string } | null>(null)
  const [rpe, setRpe] = useState<number | null>(null); const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string>()
  const [done, setDone] = useState<{ minutes: number; records: ReturnType<typeof prs>; sets: number } | null>(null)
  const started = useRef(draft?.started ?? Date.now())

  const exs = useMemo(() => base.map(e => resolve(e, pick[e.key])), [base, pick])
  const per = useMemo(() => Object.fromEntries(exs.map(e => { const h = history(past, e.name); return [e.key, { s: logOnly ? repeatLast(e, h) : suggest(e, h, mode), past: h }] })), [exs, past, mode, logOnly])
  const freshRows = (e: ExS, s?: Suggestion): Row[] => {
    const n = e.unit ? (e.sets ?? 1) : s && s.sets > 0 ? s.sets : (e.sets ?? 3)
    return [...Array(n)].map(() => ({ kg: s?.kg != null ? String(s.kg) : '', reps: String(s?.reps || e.rep_max || ''), rir: '', done: false }))
  }

  useEffect(() => {
    if (!Object.keys(rows).length) return
    try { localStorage.setItem(draftKey, JSON.stringify({ started: started.current, rows, pick })) } catch { /* storage blocked */ }
  }, [rows, pick, draftKey])
  // pre-fill once the history has loaded; the phase decides how many sets
  useEffect(() => {
    if (Object.keys(rows).length || !ready) return
    setRows(Object.fromEntries(exs.map(e => [e.key, freshRows(e, per[e.key]?.s)])))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, per, exs, rows])
  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let lock: any; (navigator as any).wakeLock?.request('screen').then((l: unknown) => { lock = l }).catch(() => {})
    return () => { lock?.release?.() }
  }, [])

  function swap(orig: ExS, i: number) {
    const ne = resolve(orig, i)
    const s = logOnly ? repeatLast(ne, history(past, ne.name)) : suggest(ne, history(past, ne.name), mode)
    setPick(p => ({ ...p, [orig.key]: i }))
    setRows(r => ({ ...r, [orig.key]: freshRows(ne, s) }))
    setSwapOpen(undefined)
  }
  const set = (k: string, i: number, f: Partial<Row>) => setRows(r => ({ ...r, [k]: r[k].map((x, j) => (j === i ? { ...x, ...f } : x)) }))
  function tick(e: ExS, i: number) {
    const r = rows[e.key][i]; const nowDone = !r.done
    setRows(all => ({ ...all, [e.key]: all[e.key].map((x, j) => (j === i ? { ...x, done: nowDone } : j > i && !x.done && i === 0 ? { ...x, kg: r.kg } : x)) }))
    if (nowDone) {
      const left = rows[e.key].filter((x, j) => j !== i && !x.done).length
      const nextEx = exs[exs.indexOf(e) + 1]
      setRest({ until: Date.now() + (e.rest_s ?? 90) * 1000, next: left ? `${e.name} — set ${i + 2}` : nextEx ? nextEx.name : 'Finish' })
    }
  }
  const endRest = useMemo(() => () => setRest(null), [])
  const doneSets = Object.values(rows).flat().filter(r => r.done).length

  async function save() {
    setBusy(true); setErr(undefined)
    try {
      const minutes = Math.max(1, Math.round((Date.now() - started.current) / 60000))
      const { data: p } = await supabase.from('tr_planned').select('id,slot,sport').eq('date', today()).or(`targets->>workout_id.eq.${w.id},sport.eq.gym_legs`).limit(1)
      const id = `m-${crypto.randomUUID()}`
      const slot = p?.[0]?.slot ?? (new Date().getHours() < 12 ? 'am' : 'pm')
      const sport = p?.[0]?.sport === 'gym_upper' || /upper/i.test(w.name) ? 'gym_upper' : 'gym_legs'
      const { error } = await supabase.from('tr_activities').insert({ id, source: 'manual', date: today(), slot, sport, name: w.name, duration_s: minutes * 60, rpe, notes: notes || null, planned_id: p?.[0]?.id ?? null })
      if (error) throw new Error(error.message)
      const out = exs.flatMap(e => (rows[e.key] ?? []).filter(r => r.done).map((r, j) => ({ activity_id: id, date: today(), exercise: e.name, set_no: j + 1, reps: r.reps ? +r.reps : null, kg: r.kg !== '' ? +r.kg : null, rir: r.rir !== '' ? +r.rir : null })))
      if (out.length) { const g = await supabase.from('tr_gym_sets').insert(out); if (g.error) throw new Error(g.error.message) }
      await supabase.from('tr_workout_log').insert({ workout_id: w.id, date: today(), minutes })
      if (p?.[0]) await supabase.from('tr_planned').update({ status: 'done' }).eq('id', p[0].id)
      try { localStorage.removeItem(draftKey) } catch { /* storage blocked */ }
      setDone({ minutes, records: prs(exs, rows, past), sets: out.length })
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }

  if (done) return (
    <div className="py-10 text-center space-y-4">
      <p className="display text-4xl">Done 💪</p>
      <p className="text-muted">{w.name} · {done.sets} sets · {done.minutes} min</p>
      {done.records.length > 0 && (
        <div className="card p-4 text-left">
          <p className="label text-ember">Personal records 🏆</p>
          <ul className="text-sm mt-1 space-y-1">{done.records.map(r => <li key={r.name} className="flex justify-between"><span>{r.name}</span><span className="num font-semibold">{r.e1rm} kg est. 1RM{r.prev ? <span className="text-muted font-normal"> (was {r.prev})</span> : ' (first)'}</span></li>)}</ul>
        </div>
      )}
      <button className="btn btn-primary w-full" onClick={() => nav('/')}>Back to Today</button>
    </div>
  )

  // inputs at 16 px: iOS zooms (and the page jumps) when a smaller field gets focus
  const field = 'input !py-1.5 num !text-base'
  return (
    <div className="pb-10 space-y-4" data-busy>
      {/* pinned under the app header: clock, sets and the rest countdown stay in view while scrolling and typing */}
      <div className="sticky z-10 -mx-4 px-4 pt-2 bg-bg/95 backdrop-blur top-[calc(max(env(safe-area-inset-top),0.6rem)+2.75rem)] md:top-0">
        <div className="flex items-center gap-2 pb-2">
          <button className="text-sm text-muted flex items-center gap-1" onClick={() => { if (!doneSets || confirm('Leave without saving these sets?')) onExit() }}><Icon name="close" size={16} />End</button>
          <h1 className="display text-xl flex-1 truncate">{w.name}</h1>
          <span className="text-right leading-none"><Elapsed since={started.current} /><span className="block text-[11px] text-muted num mt-0.5">{doneSets} sets</span></span>
        </div>
        {rest && <RestBar until={rest.until} next={rest.next} onAdd={() => setRest(r => (r ? { ...r, until: r.until + 30000 } : r))} onDone={endRest} />}
      </div>
      <ModeBanner m={mode} />
      {exs.map((e, idx) => { const x = per[e.key]; const orig = base[idx]; const alts = orig.alts ?? []; const cur = pick[e.key] ?? -1; return (
        <Card key={e.key} title={e.name} sub={`${dosage(e, x?.s.sets)} · ${e.load ?? ''} · rest ${Math.round((e.rest_s ?? 90) / 60 * 10) / 10} min`}
          right={<span className="flex items-center gap-2">{alts.length > 0 && <button className="chip !py-1" onClick={() => setSwapOpen(o => (o === e.key ? undefined : e.key))}>⇄ Swap</button>}{!e.unit && !logOnly && <Dir s={x?.s} />}</span>}>
          {swapOpen === e.key && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {[-1, ...alts.map((_, i) => i)].map(i => { const n = i < 0 ? orig.name : alts[i].name; const last = history(past, n)[0]; return (
                <button key={i} className={`chip !py-1.5 !px-3 text-left ${cur === i ? '!bg-brand !text-surface' : ''}`} onClick={() => (cur === i ? setSwapOpen(undefined) : swap(orig, i))}>
                  {n}{last ? <span className="opacity-70 font-normal"> · {dmy(last.date, { year: false })}</span> : ''}
                </button>) })}
              <p className="w-full text-[11px] text-muted">Swapping resets this exercise's sets and uses its own last weights. The date is when you last did it.</p>
            </div>
          )}
          {x?.s && !e.unit && !logOnly && <p className={`text-xs mb-2 ${x.s.dir === 'up' ? 'text-good' : x.s.dir === 'down' || x.s.dir === 'hold' ? 'text-warn' : 'text-muted'}`}>{x.s.why}</p>}
          <div className="space-y-1.5">
            <div className="grid grid-cols-[2rem_1fr_1fr_3.6rem_2.6rem] gap-1.5 text-[11px] text-muted px-1"><span>Set</span><span>kg{e.load?.includes('each') ? ' (each)' : ''}</span><span>{e.unit === 'm' ? 'Metres' : e.unit ?? `Reps${e.per_side ? '/leg' : ''}`}</span><span title="Reps in reserve: how many more you could have done">In tank</span><span /></div>
            {(rows[e.key] ?? []).map((r, i) => (
              <div key={i} className={`grid grid-cols-[2rem_1fr_1fr_3.6rem_2.6rem] gap-1.5 items-center rounded-xl px-1 ${r.done ? 'bg-good/10' : ''}`}>
                <span className="num text-sm text-center">{i + 1}</span>
                <input className={field} type="text" inputMode="decimal" enterKeyHint="done" value={r.kg} placeholder="kg" onChange={ev => set(e.key, i, { kg: ev.target.value })} />
                <input className={field} type="text" inputMode="numeric" enterKeyHint="done" value={r.reps} onChange={ev => set(e.key, i, { reps: ev.target.value })} />
                <select className={`${field} !px-1`} value={r.rir} onChange={ev => set(e.key, i, { rir: ev.target.value })} aria-label="Reps in reserve">
                  <option value="">–</option><option value="0">0</option><option value="1">1</option><option value="2">2</option><option value="3">3+</option>
                </select>
                <button onClick={() => tick(e, i)} aria-label={`Set ${i + 1} done`} className={`h-9 rounded-xl grid place-items-center ${r.done ? 'bg-good text-white' : 'bg-surface-2 text-muted'}`}><Icon name="check" size={18} /></button>
              </div>
            ))}
          </div>
          <button className="text-xs text-muted underline mt-2" onClick={() => setRows(all => ({ ...all, [e.key]: [...all[e.key], { kg: all[e.key][all[e.key].length - 1]?.kg ?? '', reps: all[e.key][all[e.key].length - 1]?.reps ?? '', rir: '', done: false }] }))}>+ add a set</button>
          {(e.cues.length > 0 || e.video_id) && <details className="mt-2"><summary className="text-xs text-brand cursor-pointer">Form cues{e.video_id ? ' and demo' : ''}</summary>
            <ul className="text-sm space-y-1 mt-1">{e.cues.map(c => <li key={c} className="flex gap-2"><span className="text-muted">•</span>{c}</li>)}</ul>
            {e.video_id && <a className="text-xs text-brand underline" href={`https://www.youtube.com/watch?v=${e.video_id}`} target="_blank" rel="noreferrer">▶ {e.video_title}</a>}
          </details>}
        </Card>
      ) })}
      <p className="text-[11px] text-muted -mt-2">"In tank" = reps in reserve: how many more you could have done (0 = failure).{logOnly ? '' : " Weight only goes up when the last set wasn't to failure."}</p>

      <Card title="How did it feel?">
        <Scale value={rpe} onChange={setRpe} min={1} max={10} labels={['easy', 'max effort']} />
        <input className="input mt-2 !text-base" placeholder="Notes (sore knee, felt strong…)" value={notes} onChange={e => setNotes(e.target.value)} />
        {err && <p className="text-sm text-bad mt-2">{err}</p>}
        <button className="btn btn-primary w-full mt-3" disabled={busy || !doneSets} onClick={() => void save()}>{busy ? 'Saving…' : `Save session (${doneSets} sets)`}</button>
      </Card>
    </div>
  )
}
