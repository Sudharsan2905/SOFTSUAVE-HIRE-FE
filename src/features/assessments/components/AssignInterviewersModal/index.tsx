import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import styles from "./AssignInterviewersModal.module.css";
import { api } from "@/utils/api";
import { API_ENDPOINTS } from "@/constants/api";

interface InterviewerOption {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  role: string;
  assigned: boolean;
}

interface Props {
  workspaceId: string;
  assessmentId: string;
  assessmentName: string;
  onClose: () => void;
  onSaved?: (interviewerIds: string[]) => void;
}

export function AssignInterviewersModal({
  workspaceId,
  assessmentId,
  assessmentName,
  onClose,
  onSaved,
}: Readonly<Props>) {
  const [options, setOptions] = useState<InterviewerOption[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data } = await api.get(
          API_ENDPOINTS.ASSESSMENTS.INTERVIEWERS(workspaceId, assessmentId)
        );
        if (cancelled) return;
        const list: InterviewerOption[] = data.data ?? [];
        setOptions(list);
        setSelected(new Set(list.filter((o) => o.assigned).map((o) => o.id)));
      } catch {
        if (!cancelled) toast.error("Failed to load interviewers");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [workspaceId, assessmentId]);

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const handleSave = async () => {
    setSaving(true);
    try {
      const ids = [...selected];
      await api.put(API_ENDPOINTS.ASSESSMENTS.INTERVIEWERS(workspaceId, assessmentId), {
        interviewer_ids: ids,
      });
      toast.success("Interviewers updated");
      onSaved?.(ids);
      onClose();
    } catch {
      toast.error("Failed to assign interviewers");
    } finally {
      setSaving(false);
    }
  };

  const q = query.trim().toLowerCase();
  const visible = options.filter(
    (o) => !q || `${o.first_name} ${o.last_name} ${o.email}`.toLowerCase().includes(q)
  );

  const initials = (o: InterviewerOption) =>
    `${o.first_name[0] ?? ""}${o.last_name[0] ?? ""}`.toUpperCase() || "?";

  let body;
  if (loading) {
    body = (
      <div className={styles.center}>
        <Spinner size="md" />
      </div>
    );
  } else if (options.length === 0) {
    body = (
      <p className={styles.empty}>
        No interviewers in this workspace yet. Ask a super admin to create a user with the
        Interviewer role.
      </p>
    );
  } else {
    body = (
      <div>
        <input
          type="search"
          className={styles.search}
          placeholder="Search interviewers"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <p className={styles.meta}>
          {selected.size} of {options.length} selected
        </p>
        <div className={styles.list}>
          {visible.length === 0 && (
            <p className={styles.empty}>No interviewers match your search.</p>
          )}
          {visible.map((o) => (
            <label
              key={o.id}
              className={`${styles.row} ${selected.has(o.id) ? styles.rowSelected : ""}`}
            >
              <input
                type="checkbox"
                className={styles.checkbox}
                checked={selected.has(o.id)}
                onChange={() => toggle(o.id)}
              />
              <span className={styles.avatar} aria-hidden="true">
                {initials(o)}
              </span>
              <span className={styles.info}>
                <span className={styles.nameLine}>
                  <span className={styles.name}>{`${o.first_name} ${o.last_name}`.trim()}</span>
                  <span className={styles.roleBadge}>Interviewer</span>
                </span>
                <span className={styles.email}>{o.email}</span>
              </span>
            </label>
          ))}
        </div>
      </div>
    );
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`Assign interviewers: ${assessmentName}`}
      footer={
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            onClick={handleSave}
            isLoading={saving}
            disabled={loading || options.length === 0}
          >
            Save
          </Button>
        </div>
      }
    >
      {body}
    </Modal>
  );
}
