import Link from "next/link";
import { LinkButton } from "@/components/ui/button";

export default function HomePage() {
  return <div className="container">
    <section className="hero">
      <div className="hero-copy"><p className="eyebrow"><span className="tiny-dot" /> A little further. A little freer.</p>
        <h1>Good journeys<br />start <span className="serif-accent">here.</span></h1>
        <p className="lead">Find your way to somewhere new. One home for the flights, stays and little moments that make a trip yours.</p>
        <div className="actions"><LinkButton href="/login">Sign in to your journey <span aria-hidden="true">↗</span></LinkButton><a href="#explore" className="text-link">Take a look around <span aria-hidden="true">↓</span></a></div>
        <p className="hero-caption">A place for the planner. And the spontaneous one.</p>
      </div>
      <div className="journey-art" aria-hidden="true">
        <div className="art-grid" /><div className="art-orbit orbit-one" /><div className="art-orbit orbit-two" />
        <span className="art-label art-label-top">THE WORLD IS CALLING</span>
        <svg viewBox="0 0 500 430" className="route-art" fill="none"><path d="M90 320C36 240 160 280 162 190S330 124 375 89" stroke="currentColor" strokeWidth="2" strokeDasharray="5 9" /><circle cx="90" cy="320" r="7" fill="currentColor" /><circle cx="375" cy="89" r="7" fill="currentColor" /><path d="m239 205 77-38-38 77-10-29-29-10Z" fill="var(--paper)" stroke="currentColor" strokeWidth="2" /><path d="m268 215 24-24" stroke="currentColor" strokeWidth="2" /></svg>
        <div className="journey-note"><span>YOUR NEXT CHAPTER</span><strong>Somewhere<br /><em>worth going.</em></strong><div className="note-line" /><small>Less ordinary. More you. <span>↗</span></small></div>
        <span className="art-label art-label-bottom">GO WITH A LITTLE WONDER</span>
      </div>
    </section>
    <section id="explore" className="explore-section" aria-labelledby="explore-title">
      <div className="section-heading"><div><p className="eyebrow">Every part of the adventure</p><h2 id="explore-title">A world of possibilities.</h2></div><p className="muted">Your travel essentials, coming together.</p></div>
      <div className="explore-grid">{[
        { number: "01", title: "Flights", text: "From your familiar corner to a whole new horizon.", icon: "↗" },
        { number: "02", title: "Stays", text: "Somewhere to settle in, switch off and feel at home.", icon: "⌂" },
        { number: "03", title: "Itineraries", text: "Bring the big plans and small discoveries together.", icon: "☷" },
      ].map((item) => <article className="explore-card" key={item.number}><div className="card-top"><span>{item.number}</span><span className="card-icon" aria-hidden="true">{item.icon}</span></div><h3>{item.title}</h3><p>{item.text}</p><span className="coming-soon">Coming soon</span></article>)}</div>
    </section>
    <section className="closing-note"><p>A new perspective is always a good idea.</p><Link href="/login" className="text-link">Let’s get you started <span aria-hidden="true">↗</span></Link></section>
  </div>;
}
