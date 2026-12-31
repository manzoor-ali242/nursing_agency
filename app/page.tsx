import { CalendarCheck, Clock3, HeartHandshake, Mail, MapPin, Phone, ShieldCheck, UserRound } from "lucide-react";
import { AgencyIcon } from "@/components/agency-icon";
import { Brand } from "@/components/brand";
import { HomeActions, CareRequest } from "@/components/home-actions";
import { services } from "@/lib/agency";
import { pkr } from "@/lib/care";
import { careRates } from "@/lib/care-server";
import { equipmentListings } from "@/lib/agency-server";
import { careWhatsAppUrl } from "@/lib/whatsapp";

const phone = "+92 309 2505351";
const phoneLink = "tel:+923092505351";
const email = "healthcarestation2018@gmail.com";

const trust = [
  { icon: Clock3, title: "24/7 care available", text: "Day and night nursing shifts" },
  { icon: ShieldCheck, title: "RN & BSN nursing staff", text: "Male and female staff available" },
  { icon: MapPin, title: "Karachi-wide care", text: "Home visits arranged by area" },
  { icon: HeartHandshake, title: "Serving since 2014", text: "Home care for Karachi families" },
];

const faqs = [
  ["Can I arrange overnight or round-the-clock nursing?", "Yes. Ask for overnight or 24-hour support when you contact us. Our team will confirm staff availability and the shift plan for your location."],
  ["Can I request a male or female nurse?", "Yes. Health Care Station provides both male and female nursing staff. Tell the coordinator your preference when they call."],
  ["How much does home care cost?", "Rates depend on the service, shift length, area and equipment required. The care team will discuss pricing with you before confirming an arrangement."],
  ["Do you supply equipment for home use?", "Yes. Check the equipment list or ask our team what is available. We will confirm the price and delivery details before booking."],
];

export const dynamic = "force-dynamic";

export default async function Home() {
  const [rates,equipment] = await Promise.all([careRates(true).catch(() => []), equipmentListings().catch(() => [])]);
  return <>
    <a className="skip" href="#main-content">Skip to content</a>
    <div className="utility"><div className="wrap utility-inner"><span><MapPin size={15} aria-hidden /> Serving families across Karachi</span><a href={phoneLink}><Phone size={14} aria-hidden /> {phone}</a></div></div>
    <header className="site-header"><div className="wrap header-inner">
      <Brand />
      <nav className="desktop-nav" aria-label="Main navigation"><a href="/" aria-current="page">Home</a><a href="#services">Services</a><a href="/equipment">Equipment</a><a href="#pricing">Pricing</a><a href="/portal/nurse">For nurses</a></nav>
      <div className="header-actions"><a href="/portal" className="button button-quiet"><UserRound size={17} aria-hidden /> Portal</a><a href="#request" className="button button-primary header-cta">Request Care</a><HomeActions /></div>
    </div></header>
    <main id="main-content">
      <section className="wrap hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <p className="eyebrow hero-eyebrow"><span /> HOME HEALTHCARE IN KARACHI</p>
          <h1 id="hero-title">Professional care.<br /><em>Right at home.</em></h1>
          <p className="hero-lede">From skilled nursing to doctor visits and medical equipment, get the support your family needs in the comfort of home.</p>
          <div className="hero-actions"><a className="button button-primary" href="#request">Request care</a><a className="button button-light" href={careWhatsAppUrl()} target="_blank" rel="noreferrer">Chat on WhatsApp</a></div>
        </div>
        <div className="hero-photo" role="img" aria-label="A male and female home nurse standing together" />
        <CareRequest />
      </section>
      <section className="wrap trust" aria-label="About Health Care Station">
        {trust.map(({ icon: Icon, title, text }) => <div className="trust-item" key={title}><span className="icon-tile"><Icon size={22} strokeWidth={1.8} aria-hidden /></span><span><strong>{title}</strong><small>{text}</small></span></div>)}
      </section>
      <section className="services-section section-space" id="services"><div className="wrap">
        <div className="section-head"><p className="eyebrow section-kicker">OUR SERVICES</p><h2>Home care for <em>everyday needs</em></h2><p>Arrange a single visit, regular support or continuous nursing with our Karachi team.</p></div>
        <div className="services-grid">{services.map(service => <article className="service-card" key={service.name}>
          <div className="icon-tile"><AgencyIcon name={service.icon} /></div>
          <h3>{service.name}</h3><p>{service.description}</p>
          <details><summary>Service details</summary><p>{service.detail}</p></details>
          <a className="text-link" href={service.name === "Medical Equipment" ? "/equipment" : `?service=${encodeURIComponent(service.name)}#request`}>{service.name === "Medical Equipment" ? "Browse equipment and prices" : "Request this service"}</a>
        </article>)}</div>
      </div></section>
      <section className="wrap section-space pricing-section" id="pricing"><div>
        <p className="eyebrow section-kicker">CARE FEES</p><h2>Know what care will cost</h2>
        <p>Fees depend on the service, shift length and care needs. Your written quote itemizes the care, any agreed extras, and the total in PKR.</p>
        <a className="button button-primary" href="#request">Request a quote</a>
      </div><dl className="pricing-list">
        {services.map(service => {
          const rate = rates.find(rate => rate.service === service.name);
          return <div key={service.name}><dt>{service.name}</dt><dd>{rate ? <><strong>From {pkr(rate.amount_minor)}</strong> / {rate.unit.toLowerCase()}{rate.note && <small>{rate.note}</small>}</> : "Request a quote"}</dd></div>;
        })}
      </dl></section>
      {equipment.length > 0 && <section className="wrap section-space" id="equipment">
        <div className="section-head"><h2>Equipment for home care</h2><p>Ask our team to confirm availability and delivery.</p></div>
        <div className="services-grid">{equipment.slice(0,3).map(item => <article className="service-card" key={item.id}>
          <span className="icon-tile"><AgencyIcon name="bed" /></span><h3>{item.name}</h3>
          {item.description && <p>{item.description}</p>}
          {item.saleAmount !== null && <p><strong>Buy {pkr(item.saleAmount)}</strong> / item</p>}
          {item.rentalAmount !== null && <p><strong>Rent {pkr(item.rentalAmount)}</strong> / {item.rentalUnit?.toLowerCase()}</p>}
          {item.saleAmount === null && item.rentalAmount === null && <p>Price on request</p>}
          <a className="text-link" href={`/request-care?service=Medical+Equipment&item=${encodeURIComponent(`stock:${item.id}`)}`}>Ask about this equipment</a>
        </article>)}</div>
        <a className="button button-light equipment-browse" href="/equipment">View full equipment catalogue</a>
      </section>}
      <section className="wrap section-space about" id="about">
        <div><p className="eyebrow section-kicker">ABOUT HEALTH CARE STATION</p><h2>Care that fits <em>life at home</em></h2><p>Health Care Station has served families in Karachi since 2014. Our coordinators help match your family with the right nursing staff, home visit or equipment for your situation.</p><a className="button button-primary" href="#request">Talk to the care team</a></div>
        <div className="process-card"><h3>How to arrange care</h3>
          <div><span className="icon-tile"><Phone size={21} aria-hidden /></span><section><h4>Tell us what you need</h4><p>Send a request or call our Karachi care team.</p></section></div>
          <div><span className="icon-tile"><CalendarCheck size={21} aria-hidden /></span><section><h4>Agree on a schedule</h4><p>We’ll discuss availability, timing and pricing with you.</p></section></div>
          <div><span className="icon-tile"><AgencyIcon name="home" /></span><section><h4>Receive care at home</h4><p>Your care team or equipment arrives at the agreed time.</p></section></div>
        </div>
      </section>
      <section className="section-space faq-section"><div className="wrap faq-layout"><div><p className="eyebrow section-kicker">FREQUENTLY ASKED QUESTIONS</p><h2>Before you <em>book</em></h2></div><div className="faq-list">{faqs.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div></div></section>
    </main>
    <footer className="site-footer" id="contact"><div className="wrap footer-inner">
      <div><Brand /><p>Home nursing and medical support for families in Karachi.</p></div>
      <div><h3>Get in touch</h3><a href={phoneLink}><Phone size={16} aria-hidden /> {phone}</a><a href="tel:+923422206645"><Phone size={16} aria-hidden /> +92 342 2206645</a><a href={`mailto:${email}`}><Mail size={16} aria-hidden /> {email}</a></div>
      <div><h3>Visit our office</h3><p><MapPin size={17} aria-hidden /> Plot R88, Sector 31C2, KDA Employees, 60 Ft Road, Korangi, Karachi</p><a href="/portal/family">Family portal</a><a href="/portal/nurse?view=profile">Apply as a nurse</a></div>
    </div><div className="wrap copyright">© {new Date().getFullYear()} Health Care Station</div></footer>
  </>;
}
