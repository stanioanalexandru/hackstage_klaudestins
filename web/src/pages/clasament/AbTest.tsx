import { useEffect, useState } from 'react'
import { getCampaigns, type Campaign } from './api'

// A8: „Varianta B e cea mai bună cu 87%”. Procentul = P(varianta e cea mai bună), din Thompson sampling (feed/bandit.ts).

const pct = (x: number) => `${Math.round(x * 100)}%`
const ora = (iso: string) => (iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '')

export function verdict(c: Campaign): { title: string; sub: string } {
  const l = c.leader
  const v = l.variant ?? '?'
  const views = c.arms.reduce((s, a) => s + a.views, 0)
  if (views === 0) return { title: 'The test is just starting', sub: 'No views yet: every variant has the same chance.' }
  if (l.p_best >= 0.95) return { title: `Variant ${v} wins`, sub: `${pct(l.p_best)} sure that ${l.label ? `the ${l.label} opening` : 'this opening'} holds the crowd best.` }
  if (l.p_best >= 0.5) return { title: `Variant ${v} is best, ${pct(l.p_best)} likely`, sub: 'More votes make the percentage surer.' }
  return { title: `Not clear yet: ${v} leads with ${pct(l.p_best)}`, sub: 'The variants are close. The feed shows all of them and learns from every view.' }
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
    <div className="ab-picker" role="group" aria-label="Ad set">
      {campaigns.map((c, i) => (
        <button
          key={c.job_id}
          type="button"
          aria-pressed={c.job_id === value}
          className={`pl-chip ${c.job_id === value ? 'is-on' : ''}`}
          onClick={() => onChange(c.job_id)}
        >
          {i === 0 ? 'Latest' : ora(c.created_at) || `Set ${campaigns.length - i}`}
        </button>
      ))}
    </div>
  )
}

export default function AbTest({ campaign, big = false }: { campaign: Campaign; big?: boolean }) {
  const v = verdict(campaign)
  return (
    <section className={`ab ${big ? 'ab-big' : 'pl-glass'}`} aria-live="polite">
      <span className="pl-eyebrow">
        Live A/B/C test{campaign.created_at ? ` · ads from ${ora(campaign.created_at)}` : ''}
        {campaign.is_test && <span className="pl-test">test data</span>}
      </span>
      {!big && <h2 className="ab-q">Which ad opening is winning?</h2>}
      <p className="ab-title">{v.title}</p>
      <p className="ab-sub">{v.sub}</p>
      <ol className="ab-arms">
        {campaign.arms.map((a) => {
          const votes = a.votes_festival + a.votes_home
          const lead = a.id === campaign.leader.id && a.p_best >= 0.5
          const emo = a.emotion ? `ab-emo-${a.emotion}` : ''
          return (
            <li key={a.id} className={`ab-arm ${emo} ${lead ? 'is-lead' : ''}`}>
              <span className="ab-name">
                <i className="ab-swatch" aria-hidden />
                <span>
                  {a.variant ?? '?'}
                  {a.label ? ` · ${a.label}` : ''}
                </span>
              </span>
              <span className="ab-p">{pct(a.p_best)}</span>
              <span
                className="ab-track"
                role="img"
                aria-label={`Variant ${a.variant ?? '?'}: ${pct(a.p_best)} chance to be best`}
              >
                <span style={{ width: `${Math.max(2, a.p_best * 100)}%` }} />
              </span>
              <span className="ab-meta">
                {a.views} {a.views === 1 ? 'view' : 'views'}
                {a.views > 0 ? ` · holds ${pct(a.rata)}` : ''} · {votes} {votes === 1 ? 'vote' : 'votes'}
                {lead && <span className="ab-lead">leading</span>}
              </span>
            </li>
          )
        })}
      </ol>
      {!big && (
        <p className="ab-how">
          Thompson sampling: a view watched for at least 3 s is a success, a festival vote counts 1.5, a home vote 1. The
          percentage is how often the variant comes out first in 20,000 simulations. The feed ranks the variant that looks best
          higher, but still shows all of them. The crowd picks the hook.
        </p>
      )}
    </section>
  )
}
