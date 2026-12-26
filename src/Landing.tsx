import type { CSSProperties, ReactNode } from 'react';
import { MotionToggle, useMotion } from './Backdrop.tsx';
import './landing.css';
import ScrollStack, { ScrollStackItem } from './react-bits/ScrollStack.tsx';
import SplitFlapText from './react-bits/SplitFlapText.tsx';
import { Wordmark } from './SignIn.tsx';

const BOARD = [
  { company: 'NORTHWIND', role: 'FULL-STACK', states: ['APPLIED', 'INTERVIEW', 'OFFER'], pause: 3600 },
  { company: 'LITWARE', role: 'FRONTEND', states: ['APPLIED', 'FOLLOW UP', 'INTERVIEW'], pause: 4700 },
  { company: 'WINGTIP', role: 'REACT DEV', states: ['INTERVIEW', 'OFFER', 'APPLIED'], pause: 5900 },
  { company: 'CONTOSO', role: 'ANALYST', states: ['SAVED', 'APPLIED', 'FOLLOW UP'], pause: 5200 },
];

function Flap({ words, width, pause, className, color = '#f4f0fb' }: {
  words: string[]; width: number; pause: number; className: string; color?: string;
}) {
  const moving = useMotion();
  return (
    <SplitFlapText
      className={className}
      words={moving ? words : words.slice(0, 1)}
      padTo={width}
      cycleDelay={pause}
      flipsPerChar={5}
      flipDuration={0.09}
      stagger={0.05}
      fontSize="var(--flap)"
      gap="0.14em"
      tileRadius="0.14em"
      tileColor="#2a1b45"
      textColor={color}
      depth={0.5}
    />
  );
}

function Board() {
  return (
    <figure className="board" aria-label="Example board: four job applications, each with a company, a role and a status that changes">
      <div className="board-face" aria-hidden="true">
        {BOARD.map((row) => (
          <div className="board-row" key={row.company}>
            <Flap className="flap-company" words={[row.company]} width={9} pause={9000} />
            <Flap className="flap-role" words={[row.role]} width={10} pause={9000} />
            <Flap className="flap-status" words={row.states} width={9} pause={row.pause} color="#ffc24b" />
          </div>
        ))}
      </div>
      <figcaption>Example applications</figcaption>
    </figure>
  );
}

function Feature({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <ScrollStackItem itemClassName="feature">
      <div>
        <h2>{title}</h2>
        <p>{text}</p>
      </div>
      <div className="feature-picture" aria-hidden="true">{children}</div>
    </ScrollStackItem>
  );
}

const bar = (stage: string, left: number, width: number) => (
  <i className={`segment ${stage}`} style={{ left: `${left}%`, width: `${width}%` } as CSSProperties} />
);

export function Landing() {
  return (
    <div className="landing">
      <header className="landing-nav">
        <Wordmark />
        <a className="button" href="#/sign-in">Sign in</a>
      </header>

      <main>
        <section className="hero">
          <h1>Know where every job application stands</h1>
          <p>Track what you’ve applied for, get an email when it’s time to follow up, and see how your CV fits before you send it.</p>
          <div className="actions">
            <a className="button primary big" href="#/sign-up">Start tracking for free</a>
            <a className="button big" href="#/sign-in">I have an account</a>
          </div>
          <Board />
        </section>

        <section className="features" aria-label="What it does">
          <ScrollStack
            useWindowScroll smoothScroll={false} stackPosition="14%" itemDistance={120} itemStackDistance={22}
            itemScale={0.035} dimAmount={0.35} tiltAmount={5} holdDistance={80}
          >
            <Feature title="See every wait at a glance" text="Each job gets a bar that grows from the day you applied, coloured by stage. The long silences are the ones to chase.">
              <div className="mini-timeline">
                <div>{bar('applied', 6, 34)}{bar('interview', 40, 30)}{bar('offer', 70, 12)}</div>
                <div>{bar('applied', 22, 60)}</div>
                <div>{bar('applied', 38, 26)}{bar('interview', 64, 18)}</div>
                <div>{bar('saved', 70, 12)}</div>
              </div>
            </Feature>
            <Feature title="Get told when to follow up" text="One email in the morning, in your own time zone, listing what’s due. If nothing’s due, you won’t hear from us.">
              <div className="mini-mail">
                <strong>2 follow-ups are due</strong>
                <p><b>Follow up</b> (due today)<br />Frontend developer at Litware</p>
                <p><b>Send a thank-you note</b> (due today)<br />Full-stack developer at Northwind</p>
              </div>
            </Feature>
            <Feature title="Check your CV before you send it" text="Paste the job description. You’ll see which skills it asks for, and which ones your CV doesn’t mention.">
              <div className="mini-match">
                <p>Your CV shows 7 of the 9 skills</p>
                <div className="meter"><i style={{ width: '81%' }} /></div>
                <ul className="skills found">
                  {['React', 'TypeScript', 'Node.js', 'SQL', 'AWS'].map((s) => <li key={s}><strong>{s}</strong></li>)}
                </ul>
                <ul className="skills lacking">{['Docker', 'GraphQL'].map((s) => <li key={s}><strong>{s}</strong></li>)}</ul>
              </div>
            </Feature>
            <Feature title="Your data stays yours" text="Other users can’t see your applications or CV. There are no ads or trackers, and your CV isn’t sent to an AI service.">
              <ul className="mini-choices">
                <li>Download everything</li>
                <li>Turn off emails</li>
                <li>Delete your account</li>
              </ul>
            </Feature>
          </ScrollStack>
        </section>

        <section className="closing">
          <h2>Start with the last job you applied for</h2>
          <p>Add the company, the role and the date. It takes about a minute.</p>
          <a className="button primary big" href="#/sign-up">Create your account</a>
        </section>
      </main>

      <footer className="legal-links">
        <a href="/privacy.html">Privacy policy</a>
        <a href="/terms.html">Terms</a>
        <a href="https://github.com/Dhaksin-Kaarthick/application-tracker" rel="noreferrer">Source code</a>
        <MotionToggle />
      </footer>
    </div>
  );
}
