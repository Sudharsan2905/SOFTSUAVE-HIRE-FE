import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import styles from "./ComposeMailModal.module.css";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { IconClose, IconMail } from "@/assets/icons";
import { api } from "@/utils/api";
import { API_ENDPOINTS } from "@/constants/api";

const TRACKS = [
  { value: "java", label: "Java" },
  { value: "python", label: "Python" },
] as const;

type Track = (typeof TRACKS)[number]["value"];

const MAX_RECIPIENTS = 100;

interface SentInvite {
  id: string;
  track: string;
  subject: string;
  from_email: string;
  to: string[];
  bcc: string[];
  sent_by_name: string;
  sent_at: string;
}

function formatSent(iso: string): string {
  const d = new Date(iso.endsWith("Z") || iso.includes("+") ? iso : `${iso}Z`);
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function SentList({ items }: Readonly<{ items: SentInvite[] }>) {
  const [openId, setOpenId] = useState<string | null>(null);
  if (items.length === 0) return null;
  return (
    <div className={styles.sent}>
      <h4 className={styles.sentTitle}>Sent emails</h4>
      {items.map((m) => {
        const count = m.to.length + m.bcc.length;
        const open = openId === m.id;
        return (
          <div key={m.id} className={styles.sentItem}>
            <button
              type="button"
              className={styles.sentHead}
              aria-expanded={open}
              onClick={() => setOpenId(open ? null : m.id)}
            >
              <span className={styles.sentTag}>{m.track === "java" ? "Java" : "Python"}</span>
              <span className={styles.sentMeta}>
                {count} recipient{count === 1 ? "" : "s"} · {formatSent(m.sent_at)}
                {m.sent_by_name ? ` · ${m.sent_by_name}` : ""}
              </span>
            </button>
            {open && (
              <div className={styles.sentBody}>
                {m.to.length > 0 && (
                  <>
                    <span className={styles.sentGroup}>To ({m.to.length})</span>
                    <div className={styles.emailGrid}>
                      {m.to.map((e) => (
                        <span key={`to-${e}`}>{e}</span>
                      ))}
                    </div>
                  </>
                )}
                {m.bcc.length > 0 && (
                  <>
                    <span className={styles.sentGroup}>Bcc ({m.bcc.length})</span>
                    <div className={styles.emailGrid}>
                      {m.bcc.map((e) => (
                        <span key={`bcc-${e}`}>{e}</span>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface Props {
  isOpen: boolean;
  onClose: () => void;
  workspaceId: string;
  assessmentId: string;
  link: string;
}

const EMAIL_FIND_RE = /[A-Za-z0-9._%+'-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;

/**
 * Pull every email address out of pasted text. Works for a column copied from Excel
 * (tabs / new lines), "Name <mail@x.com>" cells, quoted values and comma lists.
 */
function extractEmails(raw: string): string[] {
  return (raw.match(EMAIL_FIND_RE) ?? []).map((e) => e.toLowerCase());
}

/** Split pasted/typed text on commas, semicolons, spaces and new lines. */
function tokenize(raw: string): string[] {
  return raw
    .split(/[\s,;]+/)
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
}

interface RecipientFieldProps {
  id: string;
  label: string;
  values: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  /** Taller box for pasting long lists. */
  large?: boolean;
}

function RecipientField({
  id,
  label,
  values,
  onChange,
  placeholder,
  large = false,
}: Readonly<RecipientFieldProps>) {
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData("text");
    // Single token without separators: let the normal typing path handle it.
    if (!/[\s,;<>"]/.test(text.trim())) return;
    e.preventDefault();
    const found = extractEmails(text);
    const fresh = found.filter((v, i) => found.indexOf(v) === i && !values.includes(v));
    if (found.length === 0) {
      toast.error("No email addresses found in the pasted text.");
      return;
    }
    onChange([...values, ...fresh]);
    const dupes = found.length - fresh.length;
    toast.success(
      `Added ${fresh.length} email${fresh.length === 1 ? "" : "s"}` +
        (dupes > 0 ? `, skipped ${dupes} duplicate${dupes === 1 ? "" : "s"}` : "")
    );
  };

  const commit = (text: string) => {
    const tokens = tokenize(text);
    if (tokens.length === 0) return;
    const merged = [...values];
    for (const t of tokens) if (!merged.includes(t)) merged.push(t);
    onChange(merged);
    setDraft("");
  };

  return (
    <div className={styles.row}>
      <div className={styles.labelCol}>
        <label className={styles.label} htmlFor={id}>
          {label}
        </label>
        {values.length > 0 && (
          <>
            <span className={styles.labelCount}>{values.length}</span>
            <button type="button" className={styles.clearBtn} onClick={() => onChange([])}>
              Clear
            </button>
          </>
        )}
      </div>
      {/* The wrapper only forwards clicks to the real input inside it. */}
      <div
        className={`${styles.field} ${large ? styles.fieldLarge : ""}`}
        onClick={() => inputRef.current?.focus()}
      >
        {values.map((v) => (
          <span key={v} className={`${styles.chip} ${EMAIL_RE.test(v) ? "" : styles.chipInvalid}`}>
            <span className={styles.chipText}>{v}</span>
            <button
              type="button"
              className={styles.chipRemove}
              aria-label={`Remove ${v}`}
              onClick={() => onChange(values.filter((x) => x !== v))}
            >
              <IconClose size={11} />
            </button>
          </span>
        ))}
        <input
          id={id}
          ref={inputRef}
          className={styles.input}
          value={draft}
          placeholder={values.length === 0 ? placeholder : ""}
          onChange={(e) => {
            const text = e.target.value;
            // A separator typed or pasted turns what came before it into chips.
            if (/[\s,;]/.test(text)) commit(text);
            else setDraft(text);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit(draft);
            } else if (e.key === "Backspace" && draft === "" && values.length > 0) {
              onChange(values.slice(0, -1));
            }
          }}
          onPaste={handlePaste}
          onBlur={() => commit(draft)}
        />
      </div>
    </div>
  );
}

export function ComposeMailModal({
  isOpen,
  onClose,
  workspaceId,
  assessmentId,
  link,
}: Readonly<Props>) {
  const [from, setFrom] = useState("");
  const [fromLoaded, setFromLoaded] = useState(false);
  const [track, setTrack] = useState<Track>("python");
  const [to, setTo] = useState<string[]>([]);
  const [bcc, setBcc] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<SentInvite[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    api
      .get(API_ENDPOINTS.ASSESSMENTS.MAIL_SENDER(workspaceId, assessmentId))
      .then(({ data }) => {
        if (!cancelled) setFrom((prev) => prev || data.data?.from || "");
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setFromLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, workspaceId, assessmentId]);

  const loadSent = useCallback(async () => {
    try {
      const { data } = await api.get(
        API_ENDPOINTS.ASSESSMENTS.SENT_INVITES(workspaceId, assessmentId)
      );
      setSent(data.data ?? []);
    } catch {
      // history is informational only
    }
  }, [workspaceId, assessmentId]);

  useEffect(() => {
    if (isOpen) void loadSent();
  }, [isOpen, loadSent]);

  const invalidCount = useMemo(
    () => [...to, ...bcc].filter((e) => !EMAIL_RE.test(e)).length,
    [to, bcc]
  );
  const fromValue = from.trim();
  const fromInvalid = fromValue !== "" && !EMAIL_RE.test(fromValue);
  const total = to.length + bcc.length;
  const subject = `SET Level 1 ${TRACKS.find((t) => t.value === track)?.label} Assessment`;

  const handleSend = async () => {
    if (total === 0) {
      toast.error("Add at least one recipient.");
      return;
    }
    if (invalidCount > 0) {
      toast.error(`Fix or remove ${invalidCount} invalid address(es) first.`);
      return;
    }
    if (fromInvalid) {
      toast.error("Enter a valid From address.");
      return;
    }
    if (total > MAX_RECIPIENTS) {
      toast.error(`You can send to at most ${MAX_RECIPIENTS} recipients at a time.`);
      return;
    }
    setSending(true);
    try {
      await api.post(API_ENDPOINTS.ASSESSMENTS.SEND_INVITE(workspaceId, assessmentId), {
        track,
        to,
        bcc,
        link,
        ...(fromValue ? { from_email: fromValue } : {}),
      });
      toast.success(`Invitation sent to ${total} recipient(s).`);
      setTo([]);
      setBcc([]);
      await loadSent();
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg ?? "Failed to send the invitation.");
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Send invitation email"
      footer={
        <div style={{ display: "flex", alignItems: "center", gap: 8, width: "100%" }}>
          <span className={styles.count}>
            {total} recipient{total === 1 ? "" : "s"}
            {invalidCount > 0 ? `, ${invalidCount} invalid` : ""}
          </span>
          <Button variant="secondary" onClick={onClose} disabled={sending}>
            Cancel
          </Button>
          <Button
            leftIcon={<IconMail size={15} />}
            onClick={() => void handleSend()}
            isLoading={sending}
            disabled={total === 0}
          >
            Send
          </Button>
        </div>
      }
    >
      <div className={styles.form}>
        <div className={styles.row}>
          <span className={styles.label}>From</span>
          <div>
            <input
              type="email"
              className={`${styles.fromInput} ${fromInvalid ? styles.fromInvalid : ""}`}
              aria-label="From"
              value={from}
              placeholder={fromLoaded ? "Sender email address" : "Loading…"}
              onChange={(e) => setFrom(e.target.value)}
            />
            <p className={styles.fromHint}>
              Gmail only keeps a custom From address if it is a verified alias of the sending
              account; replies always go to this address.
            </p>
          </div>
        </div>
        <RecipientField
          id="mail-to"
          label="To"
          values={to}
          onChange={setTo}
          placeholder="Add recipients"
        />
        <RecipientField
          id="mail-bcc"
          label="Bcc"
          large
          values={bcc}
          onChange={setBcc}
          placeholder="Paste the email list here (from Excel or a comma-separated list)"
        />
        <div className={styles.row}>
          <span className={styles.label}>Template</span>
          <div className={styles.tags} role="radiogroup" aria-label="Template">
            {TRACKS.map((t) => (
              <button
                key={t.value}
                type="button"
                role="radio"
                aria-checked={track === t.value}
                className={`${styles.tag} ${track === t.value ? styles.tagActive : ""}`}
                onClick={() => setTrack(t.value)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <div className={styles.row}>
          <span className={styles.label}>Subject</span>
          <span className={styles.subject}>{subject}</span>
        </div>
        <SentList items={sent} />
        <p className={styles.note}>
          Bcc recipients cannot see each other. The assessment link is added to the message
          automatically.
        </p>
      </div>
    </Modal>
  );
}
