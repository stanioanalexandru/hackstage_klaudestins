import { useEffect, useState } from 'react'
import { getCampaigns, type Campaign } from './api'

// A8: „Varianta B e cea mai bună cu 87%”. Procentul = P(varianta e cea mai bună), din Thompson sampling (feed/bandit.ts).

const pct = (x: number) => `${Math.round(x * 100)}%`
const ora = (iso: string) => (iso ? new Date(iso).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' }) : '')

export function verdict(c: Campaign): { title: string; sub: string } {
  const l = c.leader
  const v = l.variant ?? '?'
  const views = c.arms.reduce((s, a) => s + a.views, 0)
  if (views === 0) return { title: 'Testul abia începe', sub: 'Nicio afișare încă: fiecare variantă are aceeași șansă.' }
  if (l.p_best >= 0.95) return { title: `Varianta ${v} câștigă`, sub: `${pct(l.p_best)} sigur că ${l.label || 'acest început'} ține cel mai bine publicul.` }
  if (l.p_best >= 0.5) return { title: `Varianta ${v} e cea mai bună cu ${pct(l.p_best)}`, sub: 'Mai multe voturi fac procentul mai sigur.' }
  return { title: `Încă nu e clar: ${v} conduce cu ${pct(l.p_best)}`, sub: 'Variantele sunt apropiate. Feed-ul le arată pe toate și învață din fiecare vizionare.' }
}

export function useCampaigns(refreshMs: number) {
  const [data, setData] = useState<Campaign[] | null>(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    let stop = false
    async function tick() {
      if (document.visibilityState !== 'visible') return
      try {
        const c = await getCampaigns()
        if (!stop) {
          setData(c)
          setError(false)
        }
      } catch {
        if (!stop) setError(true)
      }
    }
    void tick()
    const t = setInterval(tick, refreshMs)
    return () => {
      stop = true
      clearInterval(t)
    }
  }, [refreshMs])
  return { data, error }
}

export function CampaignPicker({ campaigns, value, onChange }: { campaigns: Campaign[]; value: string; onChange: (id: string) => void }) {
  if (campaigns.length < 2) return null
  return (
    <div className="ab-picker" role="tablist" aria-label="Setul de reclame">
      {campaigns.map((c, i) => (
        <button key={c.job_id} role="tab" aria-selected={c.job_id === value} className={c.job_id === value ? 'is-on' : ''} onClick={() => onChange(c.job_id)}>
          {i === 0 ? 'Ultimul' : ora(c.created_at) || `Setul ${campaigns.length - i}`}
        </button>
      ))}
    </div>
  )
}

export default function AbTest({ campaign, big = false }: { campaign: Campaign; big?: boolean }) {
  const v = verdict(campaign)
  return (
    <section className={`ab ${big ? 'ab-big' : ''}`} aria-live="polite">
      <span className="pl-eyebrow">
        Test A/B/C live{campaign.created_at ? ` · reclamele de la ${ora(campaign.created_at)}` : ''}
        {campaign.is_test && <span className="pl-test">date de test</span>}
      </span>
      <h2 className="ab-title">{v.title}</h2>
      <p className="ab-sub">{v.sub}</p>
      <ol className="ab-arms">
        {campaign.arms.map((a) => {
          const votes = a.votes_festival + a.votes_home
          return (
            <li key={a.id} className={`ab-arm ${a.id === campaign.leader.id && a.p_best >= 0.5 ? 'is-lead' : ''}`}>
              <span className="ab-letter">{a.variant ?? '?'}</span>
              <span className="ab-mid">
                <span className="ab-label">{a.label}</span>
                <span className="ab-track"><span style={{ width: `${Math.max(2, a.p_best * 100)}%` }} /></span>
                <span className="ab-meta">
                  {a.views} {a.views === 1 ? 'afișare' : 'afișări'}{a.views > 0 ? ` · ține ${pct(a.rata)}` : ''} · {votes} {votes === 1 ? 'vot' : 'voturi'}
                </span>
              </span>
              <span className="ab-p">{pct(a.p_best)}</span>
            </li>
          )
        })}
      </ol>
      {!big && (
        <p className="ab-how">
          Thompson sampling: o afișare privită cel puțin 3 s e un succes, un vot de festival contează 1,5, unul de acasă 1.
          Procentul spune cât de des iese varianta prima în 20.000 de simulări. Feed-ul pune mai sus varianta care pare cea mai bună,
          dar le arată pe toate.
        </p>
      )}
    </section>
  )
}
