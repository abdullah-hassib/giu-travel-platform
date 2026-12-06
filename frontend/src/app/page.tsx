import Link from "next/link";
import { LinkButton } from "@/components/ui/button";
import { TravelScene } from "@/components/layout/travel-scene";

export default function HomePage() {
  return <div className="container">
    <section className="hero expedition-hero">
      <div className="hero-copy"><p className="eyebrow"><span className="flag-mini" aria-hidden="true" /> German roots. Global routes.</p>
        <h1>LESS ROUTINE.<br />MORE <span className="serif-accent">world.</span></h1>
        <p className="lead">Chase a different skyline. Take the scenic route. Bring every part of your next adventure together.</p>
        <div className="actions"><LinkButton href="/login">Your journey starts here <span aria-hidden="true">↗</span></LinkButton><a href="#explore" className="text-link">Explore the possibilities <span aria-hidden="true">↓</span></a></div>
        <div className="hero-bottom"><span className="compass-mark" aria-hidden="true">✳</span><p>For the places you haven’t been.<br /><strong>And the person you’ll become.</strong></p></div>
      </div>
      <div className="travel-collage" aria-hidden="true">
        <div className="postcard postcard-alps"><TravelScene /><div className="postcard-caption"><span>TAKE THE SCENIC ROUTE</span><strong>The Bavarian Alps</strong><small>47° N / 11° E</small></div></div>
        <div className="postcard postcard-berlin"><TravelScene city /><div className="postcard-caption"><span>A DIFFERENT PERSPECTIVE</span><strong>Hallo, Berlin.</strong></div></div>
        <div className="passport-stamp">GIU TRAVEL<span>GO SOMEWHERE NEW</span><b>✳</b></div>
        <span className="collage-label">COLLECT MOMENTS, NOT THINGS.</span>
        <div className="boarding-strip"><span className="ticket-plane">↗</span><div><small>YOUR NEXT DESTINATION</small><strong>Somewhere unforgettable.</strong></div><span className="ticket-bars" /></div>
      </div>
    </section>
    <div className="journey-ribbon" aria-hidden="true"><span>BLACK. RED. GOLD.</span><b>✳</b><span>ONE WORLD. ENDLESS POSSIBILITIES.</span><b>✳</b><span>DEPART FROM THE ORDINARY.</span></div>
    <section id="explore" className="explore-section" aria-labelledby="explore-title">
      <div className="section-heading"><div><p className="eyebrow">Pack a little curiosity</p><h2 id="explore-title">Every great trip has <em>a story.</em></h2></div><p className="muted">Flights, places to stay, and everything in between. Your next chapter starts with a little inspiration.</p></div>
      <div className="explore-grid">{[
        { number: "01", title: "Find your horizon", category: "Flights", text: "Window seat energy. A new city waiting on the other side.", icon: "↗", style: "flights" },
        { number: "02", title: "Stay somewhere special", category: "Stays", text: "A city hideaway. A mountain morning. A place that feels like you.", icon: "⌂", style: "stays" },
        { number: "03", title: "Make it your journey", category: "Itineraries", text: "Big adventures, little detours. Leave room for both.", icon: "⌁", style: "plans" },
      ].map((item) => <article className={`explore-card explore-card--${item.style}`} key={item.number}><div className="card-top"><span>{item.number} / {item.category.toUpperCase()}</span><span className="card-icon" aria-hidden="true">{item.icon}</span></div><div className="card-landscape" aria-hidden="true"><span /><span /><span /></div><h3>{item.title}</h3><p>{item.text}</p><span className="coming-soon">Coming soon</span></article>)}</div>
    </section>
    <section className="closing-note"><div><p className="eyebrow">Ready when you are</p><h2>The world is a big place.<br /><em>Make yourself at home.</em></h2></div><Link href="/login" className="button button--primary">Let’s go somewhere <span aria-hidden="true">↗</span></Link></section>
  </div>;
}
