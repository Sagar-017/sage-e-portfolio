import { useEffect, useRef, type CSSProperties, type MouseEvent } from 'react';
import { ArrowLeft, ArrowRight, Bot, Brain, ClipboardCheck, Cpu, Download, ExternalLink, FileText, Github, Linkedin, Mail, MapPin, Wrench } from 'lucide-react';
import { SageBot, type SageBotHandle } from '../bot/SageBot';
import {
  achievements, education, experience, githubProject, presentLines, profile, projects, sections, skills,
  type SectionId,
} from '../content';

interface Props {
  id: SectionId;
  /** Where the page unfolds from (px, relative to the page container). */
  origin: { x: number; y: number };
  closing: boolean;
  reducedMotion: boolean;
  onBack: () => void;
  onNavigate: (id: SectionId, e: MouseEvent) => void;
}

/** A full "file" page that unfolds out of wherever it was opened from. */
export default function SectionPage({ id, origin, closing, reducedMotion, onBack, onNavigate }: Props) {
  const bot = useRef<SageBotHandle>(null);
  const index = sections.findIndex((s) => s.id === id);
  const section = sections[index];
  const prev = sections[(index - 1 + sections.length) % sections.length];
  const next = sections[(index + 1) % sections.length];

  // SAGE-E hands the file over as the page lands.
  useEffect(() => {
    const t = window.setTimeout(() => {
      bot.current?.play(id === 'contact' ? 'celebrate' : 'present');
      bot.current?.say(presentLines[id], 3000);
    }, reducedMotion ? 0 : 450);
    return () => window.clearTimeout(t);
  }, [id, reducedMotion]);

  return (
    <div
      className={`page ${closing ? 'is-closing' : ''}`}
      style={{ '--ox': `${origin.x}px`, '--oy': `${origin.y}px` } as CSSProperties}
      role="region"
      aria-label={`${section.label} file`}
    >
      <div className="page-scroll">
        <header className="page-head">
          <div className="page-head-text">
            <button className="back-btn" onClick={onBack}><ArrowLeft size={15} /> Back to SAGE-E</button>
            <div className="page-kicker">FILE {String(index + 1).padStart(2, '0')} · {section.label.toUpperCase()}</div>
            <h1>{section.title}</h1>
            <p className="page-lead">{section.lead}</p>
          </div>
          <div className="page-bot">
            <SageBot ref={bot} compact mood={id === 'contact' ? 'happy' : 'idle'} reducedMotion={reducedMotion} />
          </div>
        </header>

        <div className="page-body reveal">
          <Body id={id} />
        </div>

        <nav className="pager" aria-label="Other files">
          <button onClick={(e) => onNavigate(prev.id, e)}><ArrowLeft size={15} /><span><small>PREVIOUS FILE</small>{prev.label}</span></button>
          <button onClick={(e) => onNavigate(next.id, e)}><span><small>NEXT FILE</small>{next.label}</span><ArrowRight size={15} /></button>
        </nav>
      </div>
    </div>
  );
}

const SKILL_ICONS = [Wrench, Brain, ClipboardCheck, Cpu];

const i = (n: number) => ({ '--i': n }) as CSSProperties;

function Body({ id }: { id: SectionId }) {
  switch (id) {
    case 'about':
      return (
        <>
          <div className="facts" style={i(0)}>
            {profile.facts.map((f) => <div key={f.label} className="fact"><strong>{f.value}</strong><span>{f.label}</span></div>)}
          </div>
          <div className="tiles">
            {profile.focus.map((f, n) => (
              <article key={f.title} className="tile" style={i(n + 1)}>
                <span className="tile-num">0{n + 1}</span>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </article>
            ))}
          </div>
          <div className="open-to" style={i(4)}>
            <span>OPEN TO</span>
            {profile.openTo.map((r) => <b key={r}>{r}</b>)}
          </div>
        </>
      );

    case 'experience':
      return (
        <ol className="timeline">
          {experience.map((job, n) => (
            <li key={job.company} className="job" style={i(n)}>
              <div className="job-dot" />
              <div className="job-head">
                <h2>{job.company}</h2>
                <span className="job-period">{job.period}</span>
              </div>
              <div className="job-role">{job.role}</div>
              <div className="ladder" aria-label="Role progression">
                {job.ladder.map((step, k) => (
                  <span key={step} className="ladder-step">{step}{k < job.ladder.length - 1 && <ArrowRight size={11} />}</span>
                ))}
              </div>
              {job.groups.map((g) => (
                <div key={g.title} className="job-group">
                  <h3>{g.title}</h3>
                  <ul>{g.items.map((it) => <li key={it}>{it}</li>)}</ul>
                </div>
              ))}
            </li>
          ))}
        </ol>
      );

    case 'projects':
      return (
        <>
          <div className="cards">
            {projects.map((p, n) => (
              <article key={p.name} className={`project ${p.highlights ? 'is-wide' : ''}`} style={i(n)}>
                <span className="blueprint-no" aria-hidden="true">BLUEPRINT #{String(n + 1).padStart(2, '0')}</span>
                <div className="project-tags">{p.tags.map((t) => <span key={t}>{t}</span>)}</div>
                <h3>{p.name}</h3>
                {p.short && <p className="project-short">{p.short}</p>}
                {p.problem && (
                  <dl>
                    <dt>Problem</dt><dd>{p.problem}</dd>
                    <dt>Built</dt><dd>{p.built}</dd>
                    <dt>Result</dt><dd className="project-result">{p.result}</dd>
                  </dl>
                )}
                {p.highlights && (
                  <ul className="project-highlights">{p.highlights.map((h) => <li key={h}>{h}</li>)}</ul>
                )}
                {p.description && (
                  <details className="project-more">
                    <summary>Read the full build log</summary>
                    <p>{p.description}</p>
                  </details>
                )}
                {p.link && (
                  <a className="project-link" href={p.link.url} target="_blank" rel="noreferrer">{p.link.label} <ExternalLink size={12} /></a>
                )}
              </article>
            ))}
          </div>
          <a className="link-card" style={i(projects.length + 1)} href={githubProject.url} target="_blank" rel="noreferrer">
            <Github size={17} /> {githubProject.label} <ExternalLink size={14} />
          </a>
        </>
      );

    case 'achievements':
      return (
        <div className="stats">
          {achievements.map((a, n) => (
            <article key={a.label} className="stat" style={i(n)}>
              <strong>{a.value}</strong>
              <span className="stat-label">{a.label}</span>
              <p>{a.detail}</p>
            </article>
          ))}
        </div>
      );

    case 'skills': {
      const total = skills.reduce((n, g) => n + g.items.length, 0);
      return (
        <div className="diag">
          <div className="diag-head" style={i(0)}>
            <Bot size={18} />
            <span><b>SAGE-E DIAGNOSTICS</b> · scanning Sagar’s toolbox…</span>
            <span className="diag-ok">{skills.length} modules · {total} parts · all systems nominal</span>
          </div>
          <div className="diag-core" style={i(1)}>
            <span className="diag-core-label">CORE PROCESSORS</span>
            <div className="diag-core-chips">
              {['Python', 'Playwright', 'AI testing'].map((c) => <span key={c} className="core-chip"><Cpu size={15} />{c}</span>)}
            </div>
          </div>
          <div className="modules">
            {skills.map((g, n) => {
              const Icon = SKILL_ICONS[n % SKILL_ICONS.length];
              return (
                <section key={g.title} className="module" style={i(n + 2)}>
                  <div className="module-head">
                    <span className="module-id">MOD-0{n + 1}</span>
                    <Icon size={16} />
                    <h3>{g.title}</h3>
                  </div>
                  <ul className="parts">
                    {g.items.map(([name, level]) => (
                      <li key={name} className={`part ${level ? 'is-learning' : 'is-core'}`}>
                        <i className="led" aria-hidden="true" />
                        <span className="part-name">{name}</span>
                        {level && <em>{level}</em>}
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
          <p className="diag-legend" style={i(skills.length + 2)}>
            <span><i className="led" /> daily driver</span>
            <span className="is-learning"><i className="led" /> level as noted</span>
          </p>
        </div>
      );
    }

    case 'education':
      return (
        <article className="diploma" style={i(0)}>
          <div className="diploma-seal">B.E.</div>
          <div className="diploma-kicker">BACHELOR OF ENGINEERING</div>
          <h2>{education.degree}</h2>
          <p>{education.school}</p>
          <span className="diploma-years">{education.years}</span>
        </article>
      );

    case 'resume':
      return (
        <>
          <div className="resume-actions" style={i(0)}>
            <a className="btn-primary" href={profile.resume} download="Sagar_Bhasate_Resume.pdf"><Download size={16} /> Download PDF</a>
            <a className="btn-ghost" href={profile.resume} target="_blank" rel="noreferrer"><ExternalLink size={15} /> Open in new tab</a>
          </div>
          {/* Phones can't show a PDF inside a page, so they get a file-folder card instead. */}
          <a className="resume-folder" style={i(1)} href={profile.resume} target="_blank" rel="noreferrer">
            <span className="folder-tab">RESUME · 1 PAGE</span>
            <FileText size={34} />
            <span className="folder-text"><b>Sagar_Bhasate_Resume.pdf</b><small>Tap to open it in your PDF viewer</small></span>
            <ExternalLink size={16} />
          </a>
          <div className="resume-frame" style={i(1)}>
            <iframe src={`${profile.resume}#view=FitH&toolbar=0`} title="Sagar Bhasate resume" />
          </div>
        </>
      );

    case 'contact':
      return (
        <div className="contact-grid">
          <a className="contact-card" style={i(0)} href={profile.linkedin} target="_blank" rel="noreferrer">
            <Linkedin size={22} /><span><small>LINKEDIN</small>{profile.linkedinLabel}</span><ExternalLink size={15} />
          </a>
          <a className="contact-card" style={i(1)} href={`mailto:${profile.email}`}>
            <Mail size={22} /><span><small>EMAIL</small>{profile.email}</span><ArrowRight size={15} />
          </a>
          <div className="contact-card is-static" style={i(2)}>
            <MapPin size={22} /><span><small>BASED IN</small>{profile.location}</span>
          </div>
        </div>
      );
  }
}
