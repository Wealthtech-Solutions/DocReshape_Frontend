import { ArrowDownRight, ArrowLeftRight, ArrowRight, Clock3, LockKeyhole, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { useAppContext } from "@/contexts/AppContext";

const tools = [
  { to: "/convert", icon: ArrowLeftRight, title: "Convert", description: "Change a PDF, Word document, spreadsheet or text file into the format you need." },
  { to: "/lock", icon: LockKeyhole, title: "Lock", description: "Add a password to a PDF or protect another file in a ZIP." },
  { to: "/history", icon: Clock3, title: "History", description: "Find, download or delete past conversions." },
];

export function HomePage() {
  const { isAuthenticated } = useAppContext();

  return (
    <div className="dc-home dc-container">
      <section className="dc-hero" aria-labelledby="hero-title">
        <div className="dc-hero-content">
          <h1 id="hero-title">Convert files.<br /><span>Lock documents.</span></h1>
          <p>Convert and lock documents on your device. Keep saved results in encrypted History.</p>
          <div className="dc-hero-actions">
            <Link to="/convert" className="dc-button">Convert a file <ArrowRight size={18} aria-hidden /></Link>
            <Link to="/lock" className="dc-text-button dc-hero-secondary">Lock a file <ArrowDownRight size={16} aria-hidden /></Link>
          </div>
          <p className="dc-hero-formats">PDF · Word · Excel · CSV · Text</p>
        </div>
        <div className="dc-hero-visual">
          <img src="/document-desk.webp" alt="" width={1536} height={1024} fetchPriority="high" />
        </div>
      </section>
      <section className="dc-privacy-callout" aria-labelledby="home-privacy-title">
        <span className="dc-tool-icon"><ShieldCheck size={22} strokeWidth={1.75} aria-hidden /></span>
        <div>
          <h2 id="home-privacy-title">Keep your originals on your device</h2>
          <p>Conversion and locking run in your browser. Only encrypted copies of saved conversions sync to History.</p>
        </div>
        <Link to="/privacy" className="dc-text-button">Read our Privacy Policy <ArrowRight size={16} aria-hidden /></Link>
      </section>
      <section className="dc-tool-directory" aria-labelledby="tool-title">
        <h2 id="tool-title">Document tools</h2>
        <ul className="dc-tool-list">
          {tools.map(({ to, icon: Icon, title, description }) => (
            <li key={to}>
              <Link to={to === "/history" && !isAuthenticated ? "/signin?next=history" : to}>
                <span className="dc-tool-icon"><Icon size={22} strokeWidth={1.75} aria-hidden /></span>
                <span className="dc-tool-copy"><strong>{title}</strong><span>{description}</span></span>
                <ArrowRight className="dc-tool-arrow" size={19} strokeWidth={1.7} aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
