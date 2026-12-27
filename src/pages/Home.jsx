import React from "react";
import { Link } from "react-router-dom";
import { trackEvent } from "../analytics.js";
import { selectedWorkProjects } from "../data/selectedWork.js";

const actions = [
  { label: "View work", to: "/work", id: "view_work" },
  { label: "Contact", to: "/contact", id: "contact" },
  { label: "Resume", href: "/resume.pdf", id: "resume", external: true },
];

const portfolioStats = [
  { value: "06+", label: "Projects Built" },
  { value: "₱50K+", label: "Commission Earned" },
  { value: "03", label: "UI/UX Projects" },
  { value: "01", label: "Industry Experience" },
];

export default function Home() {
  const trackCta = (label) => {
    trackEvent("select_content", {
      content_type: "home_cta",
      item_id: label,
    });
  };

  return (
    <>
    <section id="home" className="hero section-large">
      <span className="halftone-field hero-halftone" aria-hidden="true" />
      <div className="site-container hero-grid">
        <div className="reading-width reveal-on-load">
          <div className="hero-kicker-row">
            <span className="identity-label">Khen Joshua Verson</span>
            <span className="availability"><span className="status-dot" />Available for work</span>
          </div>

          <p className="hero-role">web developer /<br />ui & product designer</p>

          <h1 className="hero-title">
            I build useful digital products<span className="cursor-mark">_</span>
          </h1>

          <p className="hero-copy">
            Web apps, internal systems, and interfaces.
          </p>

          <div className="hero-actions" aria-label="Primary actions">
            {actions.map((action) => (
              action.to ? (
                <Link
                  key={action.id}
                  to={action.to}
                  className="text-link"
                  onClick={() => trackCta(action.id)}
                >
                  {action.label} -&gt;
                </Link>
              ) : (
                <a
                  key={action.id}
                  href={action.href}
                  className="text-link"
                  target={action.external ? "_blank" : undefined}
                  rel={action.external ? "noopener noreferrer" : undefined}
                  onClick={() => trackCta(action.id)}
                >
                  {action.label} -&gt;
                </a>
              )
            ))}
          </div>
        </div>

        <aside className="portrait-wrap reveal-on-load" style={{ animationDelay: "80ms" }} aria-label="Portrait metadata">
          <div className="portrait-frame">
            <img src="/profile.png" alt="Khen Joshua Verson" loading="eager" decoding="async" />
            <span className="halftone-field portrait-halftone" aria-hidden="true" />
          </div>
          <div className="portrait-meta">
            <span>Khen Joshua Verson</span>
            <span>Web / Product</span>
          </div>
        </aside>
      </div>
      <div className="site-container hero-stats reveal-on-load" aria-label="Portfolio statistics">
        {portfolioStats.map((stat) => (
          <article className="hero-stat" key={stat.label}>
            <strong className="hero-stat-value">{stat.value}</strong>
            <span className="hero-stat-label">{stat.label}</span>
          </article>
        ))}
      </div>
    </section>
    <section className="selected-work section" aria-labelledby="selected-work-title">
      <div className="site-container">
        <header className="selected-work-header reveal-on-load">
          <span className="section-kicker">01 / SELECTED</span>
          <div>
            <h2 id="selected-work-title" className="section-title">selected work_</h2>
            <p className="section-copy">A focused selection of shipped digital products.</p>
          </div>
        </header>

        <div className="selected-work-list">
          {selectedWorkProjects.map((project, index) => (
            <article className="selected-work-entry reveal-on-load" key={project.shortTitle}>
              <div className="selected-work-copy">
                <span className="project-meta">
                  {String(index + 1).padStart(2, "0")} / {project.category}
                </span>
                <h3 className="selected-work-title">{project.shortTitle}</h3>
                <p className="project-role">{project.role}</p>
                <p className="selected-work-description">{project.description}</p>
                <div className="tech-list" aria-label={`${project.shortTitle} technologies`}>
                  {project.tech.slice(0, 4).map((tech) => (
                    <span key={tech} className="tech-pill">{tech}</span>
                  ))}
                </div>
                <a
                  href={project.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-link"
                  onClick={() => trackCta(`selected_${index + 1}`)}
                >
                  {project.linkText} -&gt;
                </a>
              </div>

              <a
                href={project.link}
                target="_blank"
                rel="noopener noreferrer"
                className="selected-work-media"
                aria-label={`${project.linkText}: ${project.shortTitle}`}
                onClick={() => trackCta(`selected_media_${index + 1}`)}
              >
                <img src={project.screenshot} alt={project.screenshotAlt} loading="lazy" decoding="async" />
              </a>
            </article>
          ))}
        </div>
      </div>
    </section>
    </>
  );
}
