import { useId, useRef, useState, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { FiChevronDown, FiChevronRight, FiFacebook, FiGlobe, FiLinkedin, FiMail, FiPhone, FiShare2, FiUsers } from "react-icons/fi";
import ThemeToggle from "../components/ThemeToggle";
import SoftAurora from "../components/SoftAurora/SoftAurora";
import { connectShareData, shareDigitalCard } from "./shareDigitalCard.js";
import "./Connect.css";

const { url: cardUrl, title: name } = connectShareData;
const publicPhone = ""; // Set only after explicit approval to publish the number.

const systemColorQuery = "(prefers-color-scheme: dark)";
function subscribeToSystemTheme(callback) {
  const media = window.matchMedia(systemColorQuery);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}
const systemThemeIsDark = () => window.matchMedia(systemColorQuery).matches;

function ConnectAurora({ themeMode }) {
  const systemDark = useSyncExternalStore(subscribeToSystemTheme, systemThemeIsDark, () => false);
  const light = themeMode === "light" || (themeMode === "system" && !systemDark);
  return (
    <div className="connect-aurora" aria-hidden="true">
      <SoftAurora lightMode={light} spectrum={0} intro={false} clickPulse={false}
        speed={0.36} scale={1.65} noiseFrequency={2.1} noiseAmplitude={light ? 1.38 : 0.78}
        bandHeight={light ? 0.69 : 0.49} bandSpread={light ? 1.42 : 1.08}
        layerOffset={light ? 2.8 : 1.8} tilt={-16}
        brightness={light ? 1.28 : 1.08} opacity={light ? 0.53 : 0.55}
        color1={light ? "#827f7c" : "#deddda"} color2={light ? "#bcb8b3" : "#a09fa1"}
        mouseInfluence={0.045} />
    </div>
  );
}

function ActionLabel({ icon, children }) {
  return (
    <>
      {icon}
      <span>{children}</span>
      <FiChevronRight className="connect-chevron" aria-hidden="true" />
    </>
  );
}

function ContactOptions() {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  return (
    <div className="connect-disclosure" data-open={open}>
      <button className="connect-action connect-disclosure-toggle" type="button" aria-expanded={open}
        aria-controls={panelId} onClick={() => setOpen((current) => !current)}>
        <FiUsers aria-hidden="true" />
        <span>Contacts</span>
        <FiChevronDown className="connect-chevron" aria-hidden="true" />
      </button>
      <div id={panelId} className="connect-disclosure-panel" aria-hidden={!open} inert={!open}>
        <div className="connect-disclosure-clip">
          <ul className="connect-channels">
            <li><a href="https://www.facebook.com/khenjosh740/" target="_blank" rel="noopener noreferrer">
              <FiFacebook aria-hidden="true" /><span>Facebook</span>
            </a></li>
            <li>{publicPhone ? (
              <a href={`tel:${publicPhone}`}><FiPhone aria-hidden="true" /><span>Phone</span></a>
            ) : (
              <span className="connect-unavailable" aria-disabled="true">
                <FiPhone aria-hidden="true" /><span>Phone <small>Not public</small></span>
              </span>
            )}</li>
            <li><a href="https://www.linkedin.com/in/khen-joshua-verson-271a57323/" target="_blank" rel="noopener noreferrer">
              <FiLinkedin aria-hidden="true" /><span>LinkedIn</span>
            </a></li>
          </ul>
        </div>
      </div>
    </div>
  );
}

function CardActions({ shareCard, feedback, showManualCopy }) {
  return (
    <div>
      <div className="connect-actions">
        <ContactOptions />
        <a className="connect-action" href="mailto:versonkhenjoshua@gmail.com">
          <ActionLabel icon={<FiMail aria-hidden="true" />}>Send Email</ActionLabel>
        </a>
        <button className="connect-action" type="button" onClick={shareCard}>
          <ActionLabel icon={<FiShare2 aria-hidden="true" />}>Share Contact</ActionLabel>
        </button>
        <Link className="connect-action" to="/" aria-label="Visit Website: khenjoshua.dev">
          <ActionLabel icon={<FiGlobe aria-hidden="true" />}>Visit Website</ActionLabel>
        </Link>
      </div>
      <p className="connect-feedback" role="status">{feedback}</p>
      {showManualCopy && (
        <input
          className="connect-copy-url"
          aria-label="Card link"
          value={cardUrl}
          readOnly
          onFocus={(event) => event.currentTarget.select()}
        />
      )}
    </div>
  );
}

export default function DigitalCard({ themeMode, onThemeChange, brandLogos }) {
  const [feedback, setFeedback] = useState("");
  const [showManualCopy, setShowManualCopy] = useState(false);
  const sharing = useRef(false);

  async function shareCard() {
    if (sharing.current) return;
    sharing.current = true;
    setFeedback("");
    setShowManualCopy(false);

    try {
      const result = await shareDigitalCard(navigator);
      if (result === "copied") setFeedback("Card link copied.");
      if (result === "manual") {
        setShowManualCopy(true);
        setFeedback("Could not copy automatically. Copy the link below.");
      }
    } finally {
      sharing.current = false;
    }
  }

  return (
    <main className="connect-page" aria-labelledby="connect-name">
      <link rel="canonical" href={cardUrl} />
      <ConnectAurora themeMode={themeMode} />
      <header className="connect-topbar">
        <div className="connect-mark" aria-hidden="true">
          <img src={brandLogos.light} className="connect-mark-light" width="42" height="42" alt="" />
          <img src={brandLogos.dark} className="connect-mark-dark" width="42" height="42" alt="" />
        </div>
        <div className="connect-tools">
          <ThemeToggle themeMode={themeMode} onThemeChange={onThemeChange} />
        </div>
      </header>
      <div className="connect-inner">
        <section className="connect-profile" aria-labelledby="connect-name">
          <div className="connect-portrait">
            <img src="/profile.png" width="144" height="144" alt="" decoding="async" />
          </div>
          <h1 id="connect-name">{name}</h1>
          <p className="connect-role">Programmer</p>
        </section>

        <CardActions shareCard={shareCard} feedback={feedback} showManualCopy={showManualCopy} />
      </div>
      <footer className="connect-credit">
        <a href="https://www.taptaptap.shop/" target="_blank" rel="noopener noreferrer">
          Powered by <strong>TapTapTap</strong>
        </a>
      </footer>
    </main>
  );
}
