import { useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { Brand } from "./Navigation";
import "./auth.css";

export function AuthLayout({ title, description, children }: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="auth-page">
      <div className="auth-shell">
        <section className="auth-content" aria-labelledby="auth-title">
          <div className="auth-brand"><Brand /></div>
          <div className="auth-heading">
            <h1 id="auth-title">{title}</h1>
            {description && <p>{description}</p>}
          </div>
          {children}
        </section>
        <div className="auth-aside" aria-hidden="true" />
      </div>
    </div>
  );
}

type AuthFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string;
  hint?: string;
  action?: ReactNode;
};

export function AuthField({ label, error, hint, action, type = "text", ...input }: AuthFieldProps) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const password = type === "password";

  return (
    <div className="auth-field">
      <div className="auth-label">
        <label htmlFor={id}>{label}</label>
        {action}
      </div>
      <div className="auth-input-wrap">
        <input
          {...input}
          id={id}
          className={password ? "auth-input auth-input-password" : "auth-input"}
          type={password && visible ? "text" : type}
          aria-invalid={Boolean(error)}
          aria-describedby={(error || hint) ? id + "-description" : undefined}
        />
        {password && (
          <button
            type="button"
            className="auth-reveal"
            onClick={() => setVisible(!visible)}
            aria-label={(visible ? "Hide " : "Show ") + label.toLowerCase()}
          >
            {visible ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
          </button>
        )}
      </div>
      {(error || hint) && <p className={error ? "auth-field-error" : "auth-hint"} id={id + "-description"}>{error || hint}</p>}
    </div>
  );
}

export function AuthSubmit({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <button className="auth-submit" type="submit" disabled={busy}>
      {children}
      {busy ? <LoaderCircle className="auth-spinner" size={18} aria-hidden /> : <ArrowRight size={18} aria-hidden />}
    </button>
  );
}

export function AuthNotice({ children, positive = false }: { children: ReactNode; positive?: boolean }) {
  return <p className={"auth-notice" + (positive ? " auth-notice-positive" : "")} role={positive ? "status" : "alert"}>{children}</p>;
}

export function BackToSignIn() {
  return <Link to="/signin" className="auth-back"><ArrowLeft size={16} aria-hidden /> Back to sign in</Link>;
}
