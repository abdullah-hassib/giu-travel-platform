import { LinkButton } from "@/components/ui/button";
import { TravelScene } from "@/components/layout/travel-scene";

export default function HomePage() {
  return <div className="editorial-home">
    <section className="atlas-hero" aria-labelledby="atlas-title">
      <div className="destination-stage" aria-hidden="true"><TravelScene /></div>
      <div className="atlas-shade" />
      <div className="container atlas-content"><p className="eyebrow"><span className="flag-mini" aria-hidden="true" /> German roots. Global routes.</p>
        <h1 id="atlas-title">OUT THERE.<br /><em>Find your somewhere.</em></h1>
        <p>New horizons. Unplanned detours.<br />The kind of journey that stays with you.</p>
        <LinkButton href="/login">Your journey starts here <span aria-hidden="true">↗</span></LinkButton>
      </div>
      <div className="container atlas-bottom"><span>01 / THE ALPINE STATE OF MIND</span><a href="#the-journey">SCROLL TO WANDER <span aria-hidden="true">↓</span></a><span>47° N / 11° E</span></div>
    </section>
    <section id="the-journey" className="container journey-editorial" aria-labelledby="journey-title">
      <div className="editorial-intro"><p className="eyebrow">Not just a destination</p><h2 id="journey-title">A different place.<br /><em>A different perspective.</em></h2></div>
      <div className="editorial-copy"><p>Some trips start with a plan. Others, with a feeling. Wherever yours begins, make room for the early flights, the slow mornings and the streets you didn’t mean to find.</p><p className="muted">Flights, stays and travel plans will come together here. For now, step inside your account and get ready for what’s next.</p><LinkButton href="/login" variant="secondary">Find your way in <span aria-hidden="true">↗</span></LinkButton></div>
      <div className="city-panorama" aria-hidden="true"><TravelScene city /><div><small>02 / THE CITY THAT MOVES YOU</small><strong>Hallo, Berlin.</strong></div></div>
      <div className="editorial-caption"><span>GO FOR THE VIEW.</span><b>Stay for the feeling.</b><span>GIU TRAVEL / A WORLD AHEAD</span></div>
    </section>
    <section className="departure-banner"><div className="container"><span className="departure-symbol" aria-hidden="true">↗</span><p className="eyebrow">Less ordinary. More you.</p><h2>Your next chapter<br />doesn’t write <em>itself.</em></h2><LinkButton href="/login">Let’s go somewhere <span aria-hidden="true">↗</span></LinkButton></div></section>
  </div>;
}
