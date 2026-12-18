import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { navyBf } from '../lib/body'
import type { Paces } from '../lib/paces'
import Icon from '../components/Icon'
import { Card, Scale, Stat } from '../components/ui'
import { LogSheet, PlanSheet, SessionCard } from '../components/Session'
import Proposals from '../components/Proposals'
import { FoodCard } from '../components/Food'
import { callFn, myId, getActs, getEvents, getLastRun, getPending, getPhases, getPlanned, getSets, getSettings, getWellness, useLoad } from '../lib/data'
import { addDays, daysBetween, dmy, num, stamp, today, weekday } from '../lib/format'
import { PMC_DAYS, pmc, readiness } from '../lib/load'
import { supabase } from '../lib/supabase'
import type { Activity, Planned, Slot, Wellness } from '../lib/types'
import { bodyFrom } from '../lib/calories'
import { useAuth } from '../context/AuthContext'

// eslint-disable-next-line react-refresh/only-export-components
export function useSynced(reload: () => unknown) {
  useEffect(() => { const f = () => void reload(); window.addEventListener('tr-synced', f); return () => window.removeEventListener('tr-synced', f) }, [reload])
}

/** the SAST calendar date of a timestamp */
const sastDate = (ts: string) => new Date(Date.parse(ts) + 2 * 3600e3).toISOString().slice(0, 10)

export default function Today() {
  const [params, setParams] = useSearchParams(); const nav = useNavigate()
  const { logOnly } = useAuth()   // log-only: sessions and meals, nothing planned or suggested
  const [day, setDay] = useState(today())
  const { data, reload } = useLoad(async () => {
    const [planned, acts, well, phases, events, pending, run, settings, sets, weekly] = await Promise.all([
      getPlanned(day, day), getActs(addDays(day, -PMC_DAYS), addDays(day, 0)), getWellness(addDays(day, -35), day), getPhases(), getEvents(), getPending(), getLastRun(), getSettings(), getSets(addDays(day, -120)), getLastRun('weekly'),
    ])
    const scans = ((await supabase.from('tr_inbody').select('date,bmr_kcal').gte('date', addDays(day, -120)).lte('date', day)).data ?? []) as { date: string; bmr_kcal: number | null }[]
    const dayIds = acts.filter(a => a.date === day).map(a => a.id)
    const { data: reps } = dayIds.length ? await supabase.from('tr_session_reports').select('activity_id,report').in('activity_id', dayIds) : { data: [] }
    const reports = Object.fromEntries((reps ?? []).map(r => [r.activity_id, r.report]))
    if (dayIds.length) {   // per-block detail only for the day shown
      const { data: bl } = await supabase.from('tr_activities').select('id,blocks,extras').in('id', dayIds)
      for (const b of bl ?? []) Object.assign(acts.find(a => a.id === b.id) ?? {}, { blocks: b.blocks, extras: b.extras })
    }
    // daily routines (e.g. the physio programme): name + whether it was done that day
    const dIds = (settings.daily_workouts ?? []) as string[]
    const [dw, dl] = dIds.length ? await Promise.all([
      supabase.from('tr_workouts').select('id,name,duration_min').in('id', dIds),
      supabase.from('tr_workout_log').select('workout_id').eq('date', day).in('workout_id', dIds),
    ]) : [{ data: [] }, { data: [] }]
    const doneIds = new Set((dl.data ?? []).map(x => (x as { workout_id: string }).workout_id))
    const daily = ((dw.data ?? []) as { id: string; name: string; duration_min: number | null }[]).map(x => ({ ...x, done: doneIds.has(x.id) }))
    return { planned, acts, well, phases, events, pending, run, settings, sets, weekly, reports, scans, daily }
  }, [day])
  useSynced(reload)
  // on opening/refreshing Today (and after each sync): pull new Garmin data, then ask for a fresh coach review —
  // the function skips Claude when nothing changed since the last review
  const [reviewing, setReviewing] = useState(false)
  useEffect(() => {
    let alive = true
    const check = async () => {
      if (logOnly) return                                // no coach review for log-only people
      setReviewing(true)
      try { const r = await callFn<{ skipped?: string }>('tr-coach', { mode: 'daily', if_changed: true }); if (alive && !r.skipped) void reload() } catch { /* keep the last review */ }
      if (alive) setReviewing(false)
    }
    const onSync = () => void check()
    window.addEventListener('tr-synced', onSync)
    void (async () => {
      let synced = false
      try { const k = 'tr-autosync'; const t = Number(sessionStorage.getItem(k) ?? 0); if (Date.now() - t > 10 * 60e3) { sessionStorage.setItem(k, String(Date.now())); await callFn('tr-sync', {}); synced = true } } catch { /* offline or sync failed */ }
      if (!alive) return
      if (synced) window.dispatchEvent(new Event('tr-synced')); else void check()
    })()
    return () => { alive = false; window.removeEventListener('tr-synced', onSync) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const [log, setLog] = useState<{ slot: Slot; planned?: Planned; act?: Activity }>()
  const [edit, setEdit] = useState<Planned>()
  useEffect(() => { if (params.get('log')) { setLog({ slot: new Date().getHours() < 12 ? 'am' : 'pm' }); setParams({}, { replace: true }) } }, [params, setParams])
  // the "Meal" shortcut in the top bar lands here: jump to today and open Add a meal
  const [mealReq, setMealReq] = useState(0)
  useEffect(() => { if (params.get('meal')) { setDay(today()); setMealReq(n => n + 1); setParams({}, { replace: true }) } }, [params, setParams])

  const stats = useMemo(() => {
    if (!data) return null
    const p = pmc(data.acts, addDays(day, -PMC_DAYS), day)
    return { form: p[p.length - 1], ...readiness(data.well, day) }
  }, [data, day])
  const lastKg = useMemo(() => {
    const m: Record<string, number> = {}; for (const s of data?.sets ?? []) if (s.kg) m[s.exercise] = s.kg; return m
  }, [data])

  if (!data || !stats) return <p className="text-muted py-10 text-center animate-pulse">Loading…</p>
  const phase = data.phases.find(p => day >= p.start_date && day <= p.end_date)
  const comrades = data.events.find(e => e.name.startsWith('Comrades'))
  const next = data.events.find(e => e.date >= day && e.kind !== 'checkpoint')
  const dayActs = data.acts.filter(a => a.date === day)
  const bySlot = (s: Slot) => {
    const p = logOnly ? undefined : data.planned.find(x => x.slot === s)
    return { p, acts: dayActs.filter(a => (p && a.planned_id === p.id) || (!a.planned_id && (a.slot ?? 'am') === s)) }
  }
  const w = stats.w
  const isToday = day === today()

  return (
    <div className="space-y-4 py-3">
      <div className="flex items-center gap-2">
        <button className="p-2 -ml-2 text-muted" onClick={() => setDay(addDays(day, -1))} aria-label="Previous day"><Icon name="left" /></button>
        <div className="flex-1 min-w-0">
          <h1 className="display text-3xl leading-none">{isToday ? 'Today' : weekday(day)}</h1>
          <p className="text-xs text-muted mt-1">{dmy(day, { weekday: true })}{!logOnly && phase ? ` · ${phase.name}` : ''}{!logOnly && comrades ? ` · ${daysBetween(day, comrades.date)} days to Comrades` : ''}</p>
        </div>
        {!isToday && <button className="chip" onClick={() => setDay(today())}>Today</button>}
        <button className="p-2 -mr-2 text-muted" onClick={() => setDay(addDays(day, 1))} aria-label="Next day"><Icon name="right" /></button>
      </div>

      {!logOnly && <div className="grid grid-cols-4 gap-2">
        <Stat label="Rest HR" value={num(w?.resting_hr)} sub={stats.rhrBase ? `avg ${Math.round(stats.rhrBase)}` : 'from Garmin'} tone={w?.resting_hr && stats.rhrBase && w.resting_hr - stats.rhrBase >= 5 ? 'bad' : undefined} />
        <Stat label="HRV" value={num(w?.hrv)} sub={stats.hrvBase ? `avg ${Math.round(stats.hrvBase)}` : 'overnight'} tone={w?.hrv && stats.hrvBase && w.hrv < stats.hrvBase * 0.85 ? 'bad' : undefined} />
        <Stat label="Sleep" value={w?.sleep_h ? `${w.sleep_h}h` : '—'} sub={w?.sleep_score ? `score ${Math.round(w.sleep_score)}` : ''} />
        <Stat label="Form" value={num(stats.form?.form)} sub={`fit ${num(stats.form?.fitness)} · fat ${num(stats.form?.fatigue)}`} tone={(stats.form?.form ?? 0) < -25 ? 'bad' : (stats.form?.form ?? 0) < -10 ? 'warn' : 'good'} />
      </div>}
      {!logOnly && stats.flags.length > 0 && (
        <div className="rounded-2xl bg-bad/10 text-bad px-4 py-3 text-sm space-y-0.5">{stats.flags.map(f => <p key={f} className="flex gap-2"><Icon name="heart" size={16} className="shrink-0 mt-0.5" />{f}</p>)}</div>
      )}

      {!logOnly && isToday && data.weekly && Date.now() - Date.parse(data.weekly.created_at) < 36 * 3600e3 && (
        <Card title={<span className="flex items-center gap-2"><Icon name="calendar" size={18} className="text-ember" />Week review</span>} sub={stamp(data.weekly.created_at)}>
          {data.weekly.today_note && <p className="font-medium text-sm mb-1">{data.weekly.today_note}</p>}
          <p className="text-sm text-muted whitespace-pre-line">{data.weekly.summary}</p>
        </Card>
      )}
      {!logOnly && isToday && data.run && (
        <Card title={<span className="flex items-center gap-2"><Icon name="spark" size={18} className="text-ember" />Coach</span>} sub={reviewing ? 'Checking for new data…' : `Review ${stamp(data.run.created_at)}`}
          right={<button className="chip" onClick={() => nav('/coach')}>Ask <Icon name="right" size={12} /></button>}>
          {(data.run.guard?.flagged?.length ?? 0) > 0 && (
            <div className="rounded-xl bg-warn/12 text-warn px-3 py-2 text-xs mb-2 space-y-0.5">
              {data.run.guard!.flagged.map((g, i) => <p key={i}>⚠ Breaks your rule “{g.rule.length > 70 ? g.rule.slice(0, 70) + '…' : g.rule}”: {g.detail}</p>)}
            </div>)}
          {(data.run.guard?.fixed?.length ?? 0) > 0 && !(data.run.guard?.flagged?.length) && <p className="text-[11px] text-muted mb-1.5">✓ Rule check corrected {data.run.guard!.fixed.length} item{data.run.guard!.fixed.length > 1 ? 's' : ''} before showing this.</p>}
          {data.run.today_note && <p className="font-medium text-sm mb-1.5">{data.run.today_note}</p>}
          <p className="text-sm text-muted whitespace-pre-line">{data.run.summary}</p>
        </Card>
      )}
      {!logOnly && <Proposals items={data.pending} onDone={() => void reload()} />}

      {logOnly && (
        <Card title="Sessions" sub={dayActs.length ? `${dayActs.length} logged` : 'Nothing logged yet'}
          right={<button className="btn btn-primary !py-1.5 text-sm" onClick={() => setLog({ slot: new Date().getHours() < 12 ? 'am' : 'pm' })}><Icon name="plus" size={15} />Session</button>}>
          <p className="text-sm text-muted">Log a run, ride, walk or gym session here, or start a guided gym session under <Link to="/workouts" className="text-brand underline">Workouts</Link>.</p>
        </Card>
      )}
      {(['am', 'pm'] as Slot[]).map(s => { const { p, acts } = bySlot(s); return logOnly && !acts.length ? null : (
        <SessionCard key={s} slot={s} p={p} acts={acts} paces={data.settings.paces as Paces | null} reports={data.reports} onLog={() => setLog({ slot: s, planned: p })} onEdit={() => p && setEdit(p)} onOpenAct={a => setLog({ slot: s, planned: p, act: a })} />
      ) })}

      {data.daily.length > 0 && (
        <Card title="Every day" sub={data.daily.every(d => d.done) ? 'Done for today ✓' : 'Your daily routine'}>
          <ul className="divide-y divide-line -my-1">
            {data.daily.map(d => (
              <li key={d.id} className="flex items-center gap-3 py-2">
                <span className={`grid place-items-center w-7 h-7 rounded-full ${d.done ? 'bg-good text-white' : 'bg-surface-2 text-muted'}`}><Icon name="check" size={15} /></span>
                <span className="flex-1 min-w-0"><span className={`text-sm font-medium ${d.done ? 'text-muted' : ''}`}>{d.name}</span>{d.duration_min ? <span className="block text-xs text-muted">{d.duration_min} min</span> : null}</span>
                {!d.done && isToday && <Link to={`/workouts/${d.id}`} className="btn btn-ember !py-1.5 text-sm">▶ Start</Link>}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <CheckIn day={day} w={w} onSaved={() => void reload()} height={data.settings.height_cm} simple={logOnly}
        last={{ waist: [...data.well].reverse().find(x => x.waist_cm)?.waist_cm ?? null, neck: [...data.well].reverse().find(x => x.neck_cm)?.neck_cm ?? null }} />

      <FoodCard day={day} acts={dayActs} openReq={mealReq} deficit={data.settings.kcal_deficit ?? 500} plain={logOnly}
        fuel={!logOnly && data.run?.fuel && sastDate(data.run.created_at) === day ? data.run.fuel : null} body={bodyFrom(data.settings, data.well, day, data.scans)} />

      {!logOnly && next && <p className="text-xs text-muted text-center">Next: <span className="font-medium text-ink">{next.name}</span> · {dmy(next.date)} · {daysBetween(day, next.date)} days</p>}

      {log && <LogSheet date={day} slot={log.slot} planned={log.planned} act={log.act} lastKg={lastKg}
        existingSets={log.act ? data.sets.filter(x => x.activity_id === log.act!.id) : undefined}
        onClose={() => setLog(undefined)} onSaved={() => { setLog(undefined); void reload() }} />}
      {edit && <PlanSheet p={edit} onClose={() => setEdit(undefined)} onSaved={() => { setEdit(undefined); void reload() }} onAskCoach={m => nav(`/coach?q=${encodeURIComponent(m)}`)} />}
    </div>
  )
}

/** morning check-in: legs, energy, ankle, weight, waist (Garmin fills resting HR / HRV / sleep on its own) */
function CheckIn({ day, w, onSaved, height, last, simple }: { day: string; w?: Wellness; onSaved: () => void; height: number | null; last: { waist: number | null; neck: number | null }; simple?: boolean }) {
  const [f, setF] = useState({ legs: w?.legs ?? null, energy: w?.energy ?? null, ankle_pain: w?.ankle_pain ?? null, weight_kg: w?.weight_kg ? String(w.weight_kg) : '', waist_cm: w?.waist_cm ? String(w.waist_cm) : '', neck_cm: w?.neck_cm ? String(w.neck_cm) : '', resting_hr: '', notes: w?.notes ?? '' })
  const [busy, setBusy] = useState(false); const [saved, setSaved] = useState(false)
  useEffect(() => { setF({ legs: w?.legs ?? null, energy: w?.energy ?? null, ankle_pain: w?.ankle_pain ?? null, weight_kg: w?.weight_kg ? String(w.weight_kg) : '', waist_cm: w?.waist_cm ? String(w.waist_cm) : '', neck_cm: w?.neck_cm ? String(w.neck_cm) : '', resting_hr: '', notes: w?.notes ?? '' }); setSaved(false) }, [w, day])
  const done = w?.legs != null || w?.energy != null || w?.ankle_pain != null || Object.keys(w?.manual ?? {}).length > 0
  const [editing, setEditing] = useState(false)
  const [err, setErr] = useState<string>()
  useEffect(() => { setEditing(false); setErr(undefined) }, [day])
  async function save() {
    setBusy(true); setErr(undefined)
    const manual = { ...(w?.manual ?? {}) } as Record<string, boolean>
    const row: Record<string, unknown> = { date: day, legs: f.legs, energy: f.energy, ankle_pain: f.ankle_pain, notes: f.notes || null, updated_at: new Date().toISOString() }
    if (f.weight_kg && +f.weight_kg !== w?.weight_kg) { row.weight_kg = +f.weight_kg; manual.weight_kg = true }
    if (f.waist_cm && +f.waist_cm !== w?.waist_cm) { row.waist_cm = +f.waist_cm; manual.waist_cm = true }
    if (f.neck_cm && +f.neck_cm !== w?.neck_cm) { row.neck_cm = +f.neck_cm; manual.neck_cm = true }
    if (f.resting_hr) { row.resting_hr = +f.resting_hr; manual.resting_hr = true }
    row.manual = manual
    row.user_id = await myId()
    const { error } = await supabase.from('tr_wellness').upsert(row, { onConflict: 'user_id,date' })
    setBusy(false)
    if (error) { setErr(`Not saved: ${error.message}`); return }
    setSaved(true); setEditing(false); onSaved()
  }
  // saved for this day: greyed, read-only summary with an Edit button
  if (done && !editing) {
    const bits = [
      w?.legs != null && `Legs ${w.legs}/5`, w?.energy != null && `Energy ${w.energy}/5`, w?.ankle_pain != null && `Ankle ${w.ankle_pain}/10`,
      w?.weight_kg && `${w.weight_kg} kg`, w?.waist_cm && `waist ${w.waist_cm}`, w?.neck_cm && `neck ${w.neck_cm}`, w?.manual?.resting_hr && w?.resting_hr && `rest HR ${w.resting_hr}`,
    ].filter(Boolean)
    return (
      <Card title={<span className="flex items-center gap-2 text-muted"><Icon name="check" size={18} className="text-good" />{simple ? 'Weight saved' : 'Check-in saved'}</span>}
        right={<button className="chip" onClick={() => setEditing(true)}>Edit</button>}>
        <div className="opacity-60">
          <p className="text-sm num">{bits.join(' · ') || 'Saved'}</p>
          {w?.notes && <p className="text-xs text-muted mt-1">{w.notes}</p>}
        </div>
      </Card>
    )
  }
  const whtr = f.waist_cm && height ? +f.waist_cm / height : null
  // tape estimate uses today's numbers, or the last ones measured (neck barely changes week to week)
  const bf = navyBf(+f.waist_cm || last.waist, +f.neck_cm || last.neck, height)
  return (
    <Card title={simple ? 'Weight and measurements' : 'Check-in'} sub={simple ? 'Optional. Weight makes the calories-out estimate right.' : done ? 'Editing today’s check-in' : '20 seconds. Garmin fills resting HR, HRV and sleep.'}
      right={done ? <button className="chip" onClick={() => setEditing(false)}>Cancel</button> : undefined}>
      <div className="space-y-3">
        {!simple && <>
        <div><p className="label mb-1">Legs</p><Scale value={f.legs} onChange={v => setF({ ...f, legs: v })} min={1} max={5} labels={['fresh', 'very sore']} /></div>
        <div><p className="label mb-1">Energy</p><Scale value={f.energy} onChange={v => setF({ ...f, energy: v })} min={1} max={5} labels={['flat', 'great']} /></div>
        <div><p className="label mb-1">Ankle pain</p><Scale value={f.ankle_pain} onChange={v => setF({ ...f, ankle_pain: v })} min={0} max={10} labels={['none', 'worst']} />
          {(f.ankle_pain ?? 0) > 3 && <p className="text-xs text-bad mt-1">Above 3/10: the plan says back off running for a week. The coach will swap runs for rides.</p>}</div>
        </>}
        <div className={`grid gap-2 ${simple ? 'grid-cols-3' : 'grid-cols-4'}`}>
          <label><span className="label">Weight kg</span><input inputMode="decimal" className="input mt-1" value={f.weight_kg} onChange={e => setF({ ...f, weight_kg: e.target.value })} /></label>
          <label><span className="label">Waist cm</span><input inputMode="decimal" className="input mt-1" value={f.waist_cm} placeholder={last.waist ? String(last.waist) : 'navel'} onChange={e => setF({ ...f, waist_cm: e.target.value })} /></label>
          <label><span className="label">Neck cm</span><input inputMode="decimal" className="input mt-1" value={f.neck_cm} placeholder={last.neck ? String(last.neck) : 'weekly'} onChange={e => setF({ ...f, neck_cm: e.target.value })} /></label>
          {!simple && <label><span className="label">Rest HR</span><input inputMode="numeric" className="input mt-1" value={f.resting_hr} placeholder={w?.resting_hr ? String(w.resting_hr) : 'Garmin'} onChange={e => setF({ ...f, resting_hr: e.target.value })} /></label>}
        </div>
        {(whtr || bf) && <p className="text-xs text-muted">
          {whtr ? `Waist-to-height ${whtr.toFixed(2)} ${whtr < 0.5 ? '(healthy, under 0.50)' : '(target under 0.50)'}` : ''}
          {whtr && bf ? ' · ' : ''}{bf ? `Body fat ≈ ${bf}% (tape, ±3–4%)` : ''}
        </p>}
        <p className="text-[11px] text-muted -mt-1">Waist at the navel and neck just below the Adam's apple, relaxed, same time of day. <Link to="/body" className="text-brand underline">Progress photos →</Link></p>
        <input className="input" placeholder="Anything else? (sick, travel, stress…)" value={f.notes} onChange={e => setF({ ...f, notes: e.target.value })} />
        {err && <p className="text-sm text-bad">{err}</p>}
        <button className="btn btn-primary w-full" disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : saved ? 'Saved ✓' : simple ? 'Save' : 'Save check-in'}</button>
      </div>
    </Card>
  )
}
