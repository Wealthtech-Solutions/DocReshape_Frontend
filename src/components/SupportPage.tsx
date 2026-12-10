import { useId, useRef, useState, type FormEvent } from "react";
import { ArrowUpRight, CheckCircle2, MessageCircle, Send } from "lucide-react";
import { Link } from "react-router-dom";
import { useAppContext } from "@/contexts/AppContext";
import { sendFeedback, type FeedbackType } from "@/services/supportService";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { LockError } from "./LockError";
import "./support.css";

const whatsappNumber = import.meta.env.VITE_SUPPORT_WHATSAPP_NUMBER?.trim() ?? "";
const whatsappUrl = /^\d+$/.test(whatsappNumber) ? `https://wa.me/${whatsappNumber}` : undefined;

const feedbackOptions = [
  { value: "complaint", title: "Report a problem" },
  { value: "suggestion", title: "Suggest an improvement" },
] as const;

export default function SupportPage() {
  const { isAuthenticated, user } = useAppContext();
  const [type, setType] = useState<FeedbackType>("complaint");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState<FeedbackType>();
  const [error, setError] = useState("");
  const submitting = useRef(false);
  const messageInput = useRef<HTMLTextAreaElement>(null);
  const field = useId();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || !message.trim()) return;
    submitting.current = true;
    setPending(true);
    setError("");
    try {
      await sendFeedback(type, message.trim());
      setMessage("");
      setSent(type);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Couldn’t send your message. Try again.",
      );
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <div className="dc-workspace dc-support">
      <header className="dc-workspace-header">
        <h1>Support</h1>
        <p>Get help with DocReshape or tell us what to improve.</p>
      </header>
      <div className="dc-support-layout">
        {whatsappUrl && (
          <section
            className="dc-support-contact"
            aria-labelledby="support-whatsapp"
          >
            <span className="dc-support-icon">
              <MessageCircle size={23} aria-hidden />
            </span>
            <div>
              <h2 id="support-whatsapp">WhatsApp support</h2>
            </div>
            <a
              className="dc-support-whatsapp"
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              Chat on WhatsApp <ArrowUpRight size={17} aria-hidden />
            </a>
          </section>
        )}
        <section
          className="dc-panel dc-support-form"
          aria-labelledby="support-feedback"
        >
          <h2 id="support-feedback">Send feedback</h2>
          {isAuthenticated && user ? (
            <>
              <p className="dc-support-identity">
                Your message goes to DocReshape admins with your account name
                and email.
              </p>
              <form
                className="dc-lock-stack"
                onSubmit={(event) => void submit(event)}
              >
                <fieldset disabled={pending} className="dc-support-fields">
                  <legend className="dc-lock-label">Feedback type</legend>
                  <div className="dc-support-options">
                    {feedbackOptions.map(({ value, title }) => (
                      <label key={value}>
                        <input
                          type="radio"
                          name="feedbackType"
                          value={value}
                          checked={type === value}
                          onChange={() => setType(value)}
                        />
                        {title}
                      </label>
                    ))}
                  </div>
                  <label className="dc-lock-label" htmlFor={field}>
                    Message
                    <textarea
                      id={field}
                      ref={messageInput}
                      className="dc-lock-input"
                      rows={6}
                      maxLength={3000}
                      aria-describedby={field + "-hint"}
                      value={message}
                      onChange={(event) => setMessage(event.target.value)}
                      required
                    />
                  </label>
                  <p id={field + "-hint"} className="dc-lock-hint">
                    Keep passwords, recovery keys, and document contents out of
                    your message.
                  </p>
                </fieldset>
                <LockError message={error} />
                <div className="dc-lock-actions">
                  <button
                    className="dc-button"
                    type="submit"
                    disabled={pending || !message.trim()}
                  >
                    <Send size={16} aria-hidden />
                    {pending ? "Sending…" : "Send message"}
                  </button>
                </div>
              </form>
            </>
          ) : (
            <>
              <p className="dc-support-identity">
                Sign in to send a complaint or suggest an improvement.
              </p>
              <Link className="dc-button" to="/signin?next=support">
                Sign in to send feedback
              </Link>
            </>
          )}
        </section>
      </div>
      <Dialog open={Boolean(sent) && isAuthenticated} onOpenChange={(open) => { if (!open) setSent(undefined); }}>
        <DialogContent className="w-[calc(100%_-_2rem)] max-w-sm justify-items-center rounded-2xl border-slate-200 bg-white p-6 text-center shadow-2xl"
          onCloseAutoFocus={(event) => {
            if (messageInput.current) {
              event.preventDefault();
              messageInput.current.focus({ preventScroll: true });
            }
          }}>
          <span className="grid size-14 place-items-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2 size={30} aria-hidden />
          </span>
          <DialogTitle className="text-xl font-bold">
            {sent === "complaint" ? "Report sent successfully" : "Suggestion sent successfully"}
          </DialogTitle>
          <DialogDescription>Thank you for helping us improve DocReshape.</DialogDescription>
          <DialogClose asChild><button type="button" className="dc-button min-w-28">Done</button></DialogClose>
        </DialogContent>
      </Dialog>
    </div>
  );
}
