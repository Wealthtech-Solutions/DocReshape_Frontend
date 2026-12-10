import { Link } from "react-router-dom";
import { Brand } from "./Navigation";

export function Footer() {
  return (
    <footer className="dc-footer">
      <div className="dc-container dc-footer-inner">
        <Brand />
        <nav aria-label="Footer navigation">
          <Link to="/support">Support</Link>
          <Link to="/privacy">Privacy Policy</Link>
          <Link to="/terms">Terms &amp; Conditions</Link>
        </nav>
      </div>
    </footer>
  );
}
