import { useEffect, useId, useRef } from "react";
import { CircleAlert } from "lucide-react";

export function LockError({ message, id }: { message: string; id?: string }) {
  const heading = useId();
  const alert = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!message || !alert.current) return;
    const node = alert.current;
    node.focus({ preventScroll: true });
    const { top, bottom } = node.getBoundingClientRect();
    const visibleTop = window.visualViewport?.offsetTop ?? 0;
    const visibleBottom = visibleTop + (window.visualViewport?.height ?? window.innerHeight);
    if (top < visibleTop || bottom > visibleBottom) node.scrollIntoView({ block: "nearest" });
  }, [message]);

  if (!message) return null;
  return (
    <div ref={alert} id={id} role="alert" tabIndex={-1} aria-labelledby={heading} className="dc-lock-error">
      <CircleAlert size={19} aria-hidden />
      <p id={heading}>{message}</p>
    </div>
  );
}
