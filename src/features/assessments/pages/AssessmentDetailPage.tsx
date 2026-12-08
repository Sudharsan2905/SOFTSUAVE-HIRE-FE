import React, { useState, useEffect, useCallback } from "react";
import { AccessRequestsPanel } from "@/features/accessRequests/components/AccessRequestsPanel";
import { createPortal } from "react-dom";
import writeXlsxFile from "write-excel-file/browser";
import { useParams, useNavigate } from "react-router-dom";
import styles from "./AssessmentDetailPage.module.css";
import { Header } from "@/components/layout/Header";
import { FilterBar } from "@/components/shared/FilterBar";
import { Button } from "@/components/ui/Button";
import { useAppSelector } from "@/store";
import { UserRole } from "@/constants/enums";
import { Pagination } from "@/components/ui/Pagination";
import { Spinner } from "@/components/ui/Spinner";
import { ResultBadge, StatusBadge } from "@/components/ui/Badge";
import { Select } from "@/components/ui/Select";
import {
  IconDownload,
  IconChevronLeft,
  IconShare,
  IconEye,
  IconDotsVertical,
  IconBullseye,
  IconTriangleExclamation,
  IconHourglass,
  IconCircleCheck,
  IconPeopleGroup,
  IconRefresh,
  IconPlay,
  IconPower,
  IconDelete,
  IconAlertTriangle,
  IconPlus,
  IconEdit,
  IconUserCheck,
} from "@/assets/icons";
import { Modal } from "@/components/ui/Modal";
import { AssignInterviewersModal } from "../components/AssignInterviewersModal";
import { Input } from "@/components/ui/Input";
import { Tooltip } from "@/components/ui/Tooltip";
import type { DateRange } from "@/components/datetime/DateRangePicker";
import { api } from "@/utils/api";
import { useDebounce } from "@/hooks/useDebounce";
import { usePagination } from "@/hooks/usePagination";
import { Assessment, Batch, Submission, PaginationMeta, SortOrder, RoundData } from "@/types";
import { SUBMISSION_RESULT_OPTIONS, SUBMISSION_STATUS_OPTIONS } from "@/constants/app";
import { API_ENDPOINTS } from "@/constants/api";
import { ROUTES } from "@/constants/routes";
import { ASSESSMENT_ERRORS } from "@/features/assessments/constants";
import { CreateAssessmentWizard } from "@/features/assessments/components/CreateWizard/WizardContainer";
import { ShareWizardModal } from "@/features/assessments/components/ShareWizard/ShareWizardModal";
import { formatDateTime, getAvatarColor, getInitials, getFullName } from "@/utils/helpers";
import { saveAssessmentAccessibility } from "@/utils/assessmentSession";
import toast from "react-hot-toast";

const SORT_OPTIONS = [
  { value: "started_at", label: "Started Time" },
  { value: "first_name", label: "Name" },
  { value: "email", label: "Email" },
];

const REACCESS_CATEGORY_OPTIONS = [
  {
    value: "poor_network",
    label: "Poor Network",
    description: "Candidate experienced connectivity issues during the assessment.",
  },
  {
    value: "candidate_request",
    label: "Candidate Request",
    description: "Candidate made a personal request for re-access.",
  },
  {
    value: "technical_issue",
    label: "Technical Issue",
    description: "A technical problem on our end disrupted the candidate's session.",
  },
  { value: "other", label: "Other", description: "" },
];

interface SubmissionWithCandidate extends Omit<Submission, "candidate"> {
  candidate?: { first_name?: string; last_name?: string; email?: string; id?: string };
  score_percentage?: number;
}

/** Select value for "no batch filter" (the Select cannot hold an empty option value). */
const ALL_BATCHES = "__all__";

interface SubmissionStats {
  total: number;
  completed: number;
  on_hold: number;
  malpractice: number;
  avg_percentage: number;
  pass_percentage?: number;
  passed?: number;
  failed?: number;
}

type ExportRound = { round_number: number; percentage: number };

type ExportRow = {
  name: string;
  email: string;
  phone: string;
  percentage: number;
  result?: string | null;
  rounds: ExportRound[];
  completed_at: string | null;
};

function ScoreRing({ pct, roundsData }: Readonly<{ pct: number; roundsData?: RoundData[] }>) {
  const r = 15;
  const C = 2 * Math.PI * r;
  const filled = (pct / 100) * C;
  let ringColor = "var(--border-default)";
  if (pct >= 50) ringColor = "#7c5cff";
  else if (pct > 0) ringColor = "#16b674";
  // Theme variables, not fixed hex: the label sits on the table surface, which is dark in dark mode.
  const txtColor = pct > 0 ? "var(--text-primary)" : "var(--text-secondary)";

  const svg = (
    <svg
      width={46}
      height={46}
      viewBox="0 0 40 40"
      style={{ cursor: roundsData?.length ? "pointer" : "default" }}
    >
      <circle cx={20} cy={20} r={r} fill="none" stroke="var(--border-default)" strokeWidth={4} />
      {pct > 0 && (
        <circle
          cx={20}
          cy={20}
          r={r}
          fill="none"
          stroke={ringColor}
          strokeWidth={4}
          strokeLinecap="round"
          strokeDasharray={`${filled} ${C - filled}`}
          transform="rotate(-90 20 20)"
        />
      )}
      <text
        x={20}
        y={20}
        dy="0.36em"
        textAnchor="middle"
        fontSize={10}
        fontWeight={700}
        fill={txtColor}
        fontFamily="Inter, sans-serif"
      >
        {pct}%
      </text>
    </svg>
  );

  if (!roundsData?.length) return svg;

  const tooltipContent = (
    <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
      {roundsData.map((rd, i) => (
        <span key={rd.round_number ?? i}>
          Round {rd.round_number ?? i + 1} — {rd.percentage ?? 0}%
        </span>
      ))}
    </div>
  );

  return (
    <Tooltip content={tooltipContent} placement="top">
      {svg}
    </Tooltip>
  );
}

export default function AssessmentDetailPage() {
  const { workspaceId, id } = useParams<{ workspaceId: string; id: string }>();
  const navigate = useNavigate();
  // Interviewers get a read-only view: no edit, share, batch, export or per-candidate actions.
  const isInterviewer = useAppSelector((s) => s.auth.user?.role === UserRole.INTERVIEWER);
  const [submissions, setSubmissions] = useState<SubmissionWithCandidate[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  // The submissions list is the main request; the assessment record and the stat counts load
  // in the background once it has completed, so they never hold the table up.
  const [listLoadedOnce, setListLoadedOnce] = useState(false);
  const [assessmentName, setAssessmentName] = useState("");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("started_at");
  const [sortOrder, setSortOrder] = useState<SortOrder>("desc");
  const [status, setStatus] = useState("");
  const [result, setResult] = useState("");
  // "" means every batch ("All Batches"), which is the default when the page opens.
  const [batchId, setBatchId] = useState("");
  const [showEdit, setShowEdit] = useState(false);
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [batchName, setBatchName] = useState("");
  const [batchError, setBatchError] = useState("");
  const [batchSubmitting, setBatchSubmitting] = useState(false);
  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [showSchedule, setShowSchedule] = useState(false);
  const [showAssign, setShowAssign] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportType, setExportType] = useState("");
  const [dateRange, setDateRange] = useState<DateRange>({ from: "", to: "" });
  const [submissionStats, setSubmissionStats] = useState<SubmissionStats | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [menuPos, setMenuPos] = useState({ top: 0, right: 0 });
  const [actionLoading, setActionLoading] = useState<Record<string, boolean>>({});
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteSubId, setDeleteSubId] = useState("");
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);
  const [showReaccessModal, setShowReaccessModal] = useState(false);
  const [reaccessSubId, setReaccessSubId] = useState("");
  const [reaccessCategory, setReaccessCategory] = useState("poor_network");
  const [reaccessReason, setReaccessReason] = useState("");
  const [reaccessSubmitting, setReaccessSubmitting] = useState(false);
  const { page, pageSize, goToPage, reset, changePageSize } = usePagination();
  const debouncedSearch = useDebounce(search, 300);

  // Fetch full assessment (needed by share wizard and max-rounds display)
  const refreshAssessment = useCallback(() => {
    if (!workspaceId || !id) return;
    api
      .get(API_ENDPOINTS.ASSESSMENTS.BY_ID(workspaceId, id))
      .then(({ data }) => {
        const fetchedAssessment = data.data ?? null;
        setAssessment(fetchedAssessment);
        if (fetchedAssessment?.name) setAssessmentName(fetchedAssessment.name);
        if (fetchedAssessment?.accessibility) {
          saveAssessmentAccessibility(fetchedAssessment.accessibility);
        }
      })
      .catch(() => undefined);
  }, [workspaceId, id]);

  useEffect(() => {
    if (listLoadedOnce) refreshAssessment();
  }, [refreshAssessment, listLoadedOnce]);

  const closeBatchModal = () => {
    setShowBatchModal(false);
    setBatchName("");
    setBatchError("");
  };

  const handleCreateBatch = async () => {
    const name = batchName.trim();
    if (!name) {
      setBatchError(ASSESSMENT_ERRORS.BATCH_NAME_REQUIRED);
      return;
    }
    setBatchSubmitting(true);
    try {
      const { data } = await api.post(API_ENDPOINTS.ASSESSMENTS.BATCHES(workspaceId!, id!), {
        name,
      });
      const created: Batch | undefined = data.data;
      if (created) {
        setAssessment((prev) =>
          prev ? { ...prev, batch: [...(prev.batch ?? []), created] } : prev
        );
      }
      closeBatchModal();
      toast.success(data.message ?? "Batch created");
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setBatchError(msg ?? ASSESSMENT_ERRORS.BATCH_CREATE_FAILED);
    } finally {
      setBatchSubmitting(false);
    }
  };

  // Fetch aggregate stats from the dedicated BE endpoint
  useEffect(() => {
    if (!workspaceId || !id || !listLoadedOnce) return;
    api
      .get(API_ENDPOINTS.ASSESSMENTS.SUBMISSIONS_STATS(workspaceId, id))
      .then(({ data }) => setSubmissionStats(data.data ?? null))
      .catch(() => undefined);
  }, [workspaceId, id, listLoadedOnce]);

  // Close open menu on any outside click
  useEffect(() => {
    if (!openMenuId) return;
    const close = () => setOpenMenuId(null);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [openMenuId]);

  const setSubLoading = (subId: string, val: boolean) =>
    setActionLoading((prev) => ({ ...prev, [subId]: val }));

  const handleResume = async (submissionId: string) => {
    setSubLoading(submissionId, true);
    setOpenMenuId(null);
    try {
      await api.post(API_ENDPOINTS.ASSESSMENTS.SUBMISSION_RESUME(workspaceId!, id!, submissionId));
      toast.success("Candidate can continue.");
      fetchSubmissions();
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg ?? "Failed to resume");
    } finally {
      setSubLoading(submissionId, false);
    }
  };

  const handleTerminate = async (submissionId: string) => {
    setSubLoading(submissionId, true);
    setOpenMenuId(null);
    try {
      await api.post(
        API_ENDPOINTS.ASSESSMENTS.SUBMISSION_TERMINATE(workspaceId!, id!, submissionId),
        { reason: "Terminated by admin" }
      );
      toast.success("Submission terminated.");
      fetchSubmissions();
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg ?? "Failed to terminate");
    } finally {
      setSubLoading(submissionId, false);
    }
  };

  const openDeleteModal = (submissionId: string) => {
    setDeleteSubId(submissionId);
    setShowDeleteModal(true);
    setOpenMenuId(null);
  };

  const handleDeleteSubmission = async () => {
    setDeleteSubmitting(true);
    try {
      await api.delete(API_ENDPOINTS.ASSESSMENTS.SUBMISSION_DELETE(workspaceId!, id!, deleteSubId));
      toast.success("Submission deleted.");
      setShowDeleteModal(false);
      fetchSubmissions();
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg ?? "Failed to delete submission");
    } finally {
      setDeleteSubmitting(false);
    }
  };

  const openReaccessModal = (submissionId: string) => {
    setReaccessSubId(submissionId);
    setReaccessCategory("poor_network");
    setReaccessReason("");
    setShowReaccessModal(true);
    setOpenMenuId(null);
  };

  const handleReaccess = async () => {
    if (reaccessCategory === "other" && !reaccessReason.trim()) {
      toast.error("Please provide a reason for re-access.");
      return;
    }
    setReaccessSubmitting(true);
    try {
      const selectedOption = REACCESS_CATEGORY_OPTIONS.find((o) => o.value === reaccessCategory);
      const reason =
        reaccessCategory === "other" ? reaccessReason.trim() : (selectedOption?.description ?? "");
      await api.post(
        API_ENDPOINTS.ASSESSMENTS.SUBMISSION_REACCESS(workspaceId!, id!, reaccessSubId),
        { reason, reason_category: reaccessCategory }
      );
      toast.success("Re-access granted.");
      setShowReaccessModal(false);
      fetchSubmissions();
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg ?? "Failed to grant re-access");
    } finally {
      setReaccessSubmitting(false);
    }
  };

  const fetchSubmissions = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        page_size: String(pageSize),
        sort_by: sortBy,
        sort_order: sortOrder,
        ...(debouncedSearch && { search: debouncedSearch }),
        ...(status && { status }),
        ...(result && { result }),
        ...(batchId && { batch: batchId }),
        ...(dateRange.from && { from_date: dateRange.from }),
        ...(dateRange.to && { to_date: dateRange.to }),
      });
      const { data } = await api.get(
        `${API_ENDPOINTS.ASSESSMENTS.SUBMISSIONS(workspaceId!, id!)}?${params}`
      );
      setSubmissions(data.data?.submissions || []);
      setMeta(data.data?.pagination || null);
      if (data.data?.assessment_name) setAssessmentName(data.data.assessment_name);
    } catch {
      toast.error(ASSESSMENT_ERRORS.SUBMISSIONS_LOAD_FAILED);
    } finally {
      setIsLoading(false);
      setListLoadedOnce(true);
    }
  }, [
    id,
    workspaceId,
    page,
    pageSize,
    sortBy,
    sortOrder,
    debouncedSearch,
    status,
    result,
    batchId,
    dateRange,
  ]);

  useEffect(() => {
    fetchSubmissions();
  }, [fetchSubmissions]);

  useEffect(() => {
    reset();
  }, [debouncedSearch, sortBy, sortOrder, status, result, batchId, dateRange]);

  const batchOptions = [
    { value: ALL_BATCHES, label: "All Batches" },
    ...(assessment?.batch ?? []).map((b) => ({ value: b.bId, label: b.bName })),
  ];

  const EXPORT_OPTIONS = [
    { value: "all", label: "Export All" },
    { value: "filtered", label: "Export With Filters" },
  ] as const;

  const handleExportSelect = (value: string) => {
    setExportType("");
    if (value === "all") handleExport(false);
    else if (value === "filtered") handleExport(true);
  };

  const handleExport = async (withFilters = false) => {
    setExporting(true);
    try {
      const baseUrl = API_ENDPOINTS.ASSESSMENTS.SUBMISSIONS_EXPORT(workspaceId!, id!);
      const url = withFilters
        ? (() => {
            const params = new URLSearchParams({
              sort_by: sortBy,
              sort_order: sortOrder,
              ...(debouncedSearch && { search: debouncedSearch }),
              ...(status && { status }),
              ...(result && { result }),
              ...(batchId && { batch: batchId }),
              ...(dateRange.from && { from_date: dateRange.from }),
              ...(dateRange.to && { to_date: dateRange.to }),
            });
            return `${baseUrl}?${params}`;
          })()
        : baseUrl;
      const { data } = await api.get(url);
      const formatDate = (dateStr: string) => {
        if (!dateStr) return " - ";
        const date = new Date(dateStr);
        return Number.isNaN(date.getTime()) ? "Invalid Date" : formatDateTime(dateStr);
      };
      const rows: ExportRow[] = data.data ?? data;
      const maxRoundCount = Math.max(...rows.map((r) => r.rounds?.length ?? 0), 0);
      const roundColumns = Array.from({ length: maxRoundCount }, (_, i) => ({
        header: `Round ${i + 1} (%)`,
        cell: (r: ExportRow) => r.rounds?.[i]?.percentage ?? "",
      }));
      await writeXlsxFile<ExportRow>(rows, {
        columns: [
          { header: "Name", cell: (r: ExportRow) => r.name },
          { header: "Email", cell: (r: ExportRow) => r.email },
          { header: "Phone", cell: (r: ExportRow) => r.phone },
          { header: "Score (%)", cell: (r: ExportRow) => r.percentage },
          {
            header: "Result",
            cell: (r: ExportRow) => (r.result ? (r.result === "passed" ? "Passed" : "Failed") : ""),
          },
          { header: "Rounds", cell: (r: ExportRow) => r.rounds?.length ?? 0 },
          ...roundColumns,
          { header: "Completed At", cell: (r: ExportRow) => formatDate(r.completed_at ?? "") },
        ],
      }).toFile(`${assessmentName || "assessment"}_submissions.xlsx`);
    } catch {
      toast.error(ASSESSMENT_ERRORS.EXPORT_FAILED);
    } finally {
      setExporting(false);
    }
  };

  const openMenuSub = openMenuId ? submissions.find((s) => s.id === openMenuId) : undefined;
  const maxRounds = assessment?.rounds?.length ?? null;
  const totalCount = submissionStats?.total ?? meta?.total ?? 0;
  const pctOf = (n: number) =>
    totalCount > 0 ? `${((n / totalCount) * 100).toFixed(1)}% of total` : "0% of total";

  const hasActiveFilters = Boolean(
    debouncedSearch || status || result || dateRange.from || dateRange.to
  );
  const resultOptions = SUBMISSION_RESULT_OPTIONS.map((o) => {
    const count = o.value === "passed" ? submissionStats?.passed : submissionStats?.failed;
    return { value: o.value, label: count === undefined ? o.label : `${o.label} (${count})` };
  });

  let content: React.ReactNode;
  if (isLoading) {
    content = (
      <div style={{ display: "flex", justifyContent: "center", padding: 60 }}>
        <Spinner size="lg" />
      </div>
    );
  } else if (submissions.length === 0) {
    content = (
      <div className={styles.empty}>
        <p>
          {hasActiveFilters ? "No candidates match the selected filters" : "No submissions yet"}
        </p>
        <span style={{ fontSize: 12 }}>
          {hasActiveFilters
            ? "Try changing or clearing the filters"
            : "Candidates will appear here once they start the assessment"}
        </span>
      </div>
    );
  } else {
    content = (
      <>
        <div className={styles.tableWrapper}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Candidate</th>
                <th>Status</th>
                <th>Percentage</th>
                <th>Result</th>
                <th>Round</th>
                <th>Malpractice</th>
                <th>Violations</th>
                <th>Started</th>
                <th style={{ textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {submissions.map((sub) => {
                const name = sub.candidate
                  ? getFullName(sub.candidate as { first_name: string; last_name?: string })
                  : "Unknown";
                const pct = sub.percentage ?? 0;
                const candidateId = sub.candidate?.id ?? "";
                return (
                  <tr key={sub.id}>
                    <td data-label="Candidate" className={styles.cellCandidate}>
                      <div className={styles.candidateCell}>
                        <div className={styles.avatar} style={{ background: getAvatarColor(name) }}>
                          {getInitials(name)}
                        </div>
                        <div>
                          <p className={styles.candidateName}>{name}</p>
                          <p className={styles.candidateEmail}>{sub.candidate?.email}</p>
                        </div>
                      </div>
                    </td>
                    <td data-label="Status">
                      <StatusBadge status={sub.status} />
                    </td>
                    <td data-label="Percentage">
                      <ScoreRing pct={pct} roundsData={sub.rounds_data} />
                    </td>
                    <td data-label="Result">
                      <ResultBadge result={sub.result} />
                    </td>
                    <td data-label="Round" style={{ fontSize: 14, color: "var(--text-secondary)" }}>
                      {sub.current_round}
                      {maxRounds === null ? "" : ` / ${maxRounds}`}
                    </td>
                    <td
                      data-label="Malpractice"
                      style={{
                        fontSize: 14,
                        fontWeight: 600,
                        color:
                          (sub.malpractice_count ?? 0) > 0 ? "#e23b3b" : "var(--text-tertiary)",
                      }}
                    >
                      {sub.malpractice_count ?? 0} / 3
                    </td>
                    <td data-label="Violations" style={{ fontSize: 13 }}>
                      {/* Video and noise detections only (evidence-only, not counted toward the limit). */}
                      <span style={{ display: "block", color: "var(--text-secondary)" }}>
                        Video:{" "}
                        <b style={{ color: "var(--text-primary)" }}>
                          {sub.violation_summary?.video ?? 0}
                        </b>
                      </span>
                      <span style={{ display: "block", color: "var(--text-secondary)" }}>
                        Noise:{" "}
                        <b style={{ color: "var(--text-primary)" }}>
                          {sub.violation_summary?.noise ?? 0}
                        </b>
                      </span>
                    </td>
                    <td
                      data-label="Started"
                      style={{ fontSize: 13, color: "var(--text-secondary)" }}
                    >
                      {formatDateTime(sub.started_at)}
                    </td>
                    <td className={styles.cellActions}>
                      <div className={styles.actionBtnGroup}>
                        <Tooltip content="View Details" placement="top">
                          <button
                            className={styles.actionBtn}
                            onClick={() =>
                              navigate(ROUTES.ADMIN.candidateDetail(workspaceId!, id!, candidateId))
                            }
                            aria-label="View candidate details"
                          >
                            <IconEye size={14} />
                          </button>
                        </Tooltip>
                        {!isInterviewer && (
                          <button
                            className={styles.actionBtn}
                            aria-label="More options"
                            aria-haspopup="true"
                            aria-expanded={openMenuId === sub.id}
                            disabled={actionLoading[sub.id]}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (openMenuId === sub.id) {
                                setOpenMenuId(null);
                                return;
                              }
                              const rect = e.currentTarget.getBoundingClientRect();
                              setMenuPos({
                                top: rect.bottom + 4,
                                right: window.innerWidth - rect.right,
                              });
                              setOpenMenuId(sub.id);
                            }}
                          >
                            {actionLoading[sub.id] ? (
                              <Spinner size="sm" />
                            ) : (
                              <IconDotsVertical size={14} />
                            )}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {meta && (
          <Pagination
            meta={meta}
            onPageChange={goToPage}
            pageSize={pageSize}
            onPageSizeChange={changePageSize}
          />
        )}
      </>
    );
  }

  return (
    <div>
      <Header
        title={assessmentName || "Assessment"}
        subtitle={`${meta?.total ?? 0} submissions`}
        actions={
          !isInterviewer && (
            <div className={styles.headerActions}>
              <Button
                variant="secondary"
                leftIcon={<IconEdit size={14} />}
                onClick={() => setShowEdit(true)}
                disabled={!assessment}
              >
                Edit
              </Button>
              <Button
                variant="secondary"
                leftIcon={<IconUserCheck size={14} />}
                onClick={() => setShowAssign(true)}
                disabled={!assessment}
              >
                Assign
              </Button>
              <Button
                variant="secondary"
                leftIcon={<IconPlus size={14} />}
                onClick={() => setShowBatchModal(true)}
                disabled={!assessment}
              >
                Create Batch
              </Button>
              <Select
                value={exportType}
                onChange={handleExportSelect}
                options={EXPORT_OPTIONS}
                placeholder={exporting ? "Exporting…" : "Export as CSV"}
                leftIcon={exporting ? <Spinner size="sm" /> : <IconDownload size={16} />}
                fullWidth={false}
                hideArrow={true}
                disabled={exporting}
                style={{ minWidth: 145 }}
              />
              <Button
                leftIcon={<IconShare size={14} />}
                onClick={() => setShowSchedule(true)}
                disabled={!assessment}
                style={{
                  background:
                    "linear-gradient(135deg, rgb(255, 107, 44) 0%, rgb(255, 138, 74) 100%)",
                  border: "none",
                }}
              >
                Share
              </Button>
            </div>
          )
        }
      />

      <button
        onClick={() => navigate(ROUTES.ADMIN.assessments(workspaceId!))}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 4,
          color: "var(--text-secondary)",
          fontSize: 13,
          marginBottom: 16,
          cursor: "pointer",
        }}
      >
        <IconChevronLeft size={14} /> Back to Assessments
      </button>

      {/* Stats strip */}
      <div className={styles.statsStrip}>
        <div className={styles.statCard}>
          <div className={styles.statIcon} style={{ background: "#efeaff", color: "#7c5cff" }}>
            <IconPeopleGroup size={28} />
          </div>
          <div>
            <p className={styles.statLabel}>Total Candidates</p>
            <p className={styles.statValue}>{totalCount}</p>
            <p className={styles.statSub}>100% of total</p>
          </div>
        </div>

        <div className={styles.statCard}>
          <div className={styles.statIcon} style={{ background: "#e4f7ee", color: "#16b674" }}>
            <IconCircleCheck size={28} />
          </div>
          <div>
            <p className={styles.statLabel}>Completed</p>
            <p className={styles.statValue}>{submissionStats?.completed ?? "—"}</p>
            <p className={styles.statSub}>
              {submissionStats ? pctOf(submissionStats.completed) : ""}
            </p>
          </div>
        </div>

        <div className={styles.statCard}>
          <div className={styles.statIcon} style={{ background: "#fff3dc", color: "#f5a524" }}>
            <IconHourglass size={28} />
          </div>
          <div>
            <p className={styles.statLabel}>On Hold</p>
            <p className={styles.statValue}>{submissionStats?.on_hold ?? "—"}</p>
            <p className={styles.statSub}>
              {submissionStats ? pctOf(submissionStats.on_hold) : ""}
            </p>
          </div>
        </div>

        <div className={styles.statCard}>
          <div className={styles.statIcon} style={{ background: "#fde6e6", color: "#ef4444" }}>
            <IconTriangleExclamation size={28} />
          </div>
          <div>
            <p className={styles.statLabel}>Malpractice</p>
            <p className={styles.statValue}>{submissionStats?.malpractice ?? "—"}</p>
            <p className={styles.statSub}>
              {submissionStats ? pctOf(submissionStats.malpractice) : ""}
            </p>
          </div>
        </div>

        <div className={styles.statCard}>
          <div className={styles.statIcon} style={{ background: "#efeaff", color: "#7c5cff" }}>
            <IconBullseye size={28} />
          </div>
          <div>
            <p className={styles.statLabel}>Avg. Percentage</p>
            <p className={styles.statValue}>
              {submissionStats?.avg_percentage === undefined
                ? "—"
                : `${submissionStats.avg_percentage.toFixed(1)}%`}
            </p>
            <p className={styles.statSub}>
              {submissionStats?.pass_percentage === undefined
                ? "Across all"
                : `Pass mark ${submissionStats.pass_percentage}% · ${submissionStats.passed ?? 0} passed · ${submissionStats.failed ?? 0} failed`}
            </p>
          </div>
        </div>
      </div>

      {/* Pending "new assessment" requests for THIS assessment (hidden when none) */}
      <AccessRequestsPanel
        workspaceId={workspaceId!}
        assessmentId={id}
        hideWhenEmpty
        enabled={listLoadedOnce}
      />

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        sortBy={sortBy}
        onSortByChange={setSortBy}
        sortByOptions={SORT_OPTIONS}
        sortOrder={sortOrder}
        onSortOrderToggle={() => setSortOrder((o) => (o === "asc" ? "desc" : "asc"))}
        status={status}
        onStatusChange={setStatus}
        statusOptions={SUBMISSION_STATUS_OPTIONS}
        result={result}
        onResultChange={setResult}
        resultOptions={resultOptions}
        dateRange={dateRange}
        onDateRangeChange={setDateRange}
        dateRangePlaceholder="Started date"
        onRefresh={fetchSubmissions}
      >
        {(assessment?.batch?.length ?? 0) > 0 && (
          <div style={{ minWidth: 150, flex: 1 }}>
            <Select
              options={batchOptions}
              placeholder="Batch"
              value={batchId || ALL_BATCHES}
              onChange={(v) => setBatchId(v === ALL_BATCHES ? "" : v)}
              fullWidth
            />
          </div>
        )}
      </FilterBar>

      {content}

      {openMenuSub &&
        createPortal(
          <div className={styles.menu} style={{ top: menuPos.top, right: menuPos.right }}>
            {["completed", "malpractice", "terminated"].includes(openMenuSub.status) && (
              <button
                className={`${styles.menuItem} ${styles.menuItemPrimary}`}
                onClick={(e) => {
                  e.stopPropagation();
                  openReaccessModal(openMenuSub.id);
                }}
              >
                <IconRefresh size={13} /> Re-access
              </button>
            )}
            {openMenuSub.status === "on_hold" && (
              <button
                className={`${styles.menuItem} ${styles.menuItemPrimary}`}
                onClick={(e) => {
                  e.stopPropagation();
                  handleResume(openMenuSub.id);
                }}
              >
                <IconPlay size={13} /> Resume
              </button>
            )}
            {["in_progress", "pending"].includes(openMenuSub.status) && (
              <button
                className={`${styles.menuItem} ${styles.menuItemDanger}`}
                onClick={(e) => {
                  e.stopPropagation();
                  handleTerminate(openMenuSub.id);
                }}
              >
                <IconPower size={13} /> Terminate
              </button>
            )}
            <button
              className={`${styles.menuItem} ${styles.menuItemDanger}`}
              onClick={(e) => {
                e.stopPropagation();
                openDeleteModal(openMenuSub.id);
              }}
            >
              <IconDelete size={13} /> Delete
            </button>
          </div>,
          document.body
        )}

      {showAssign && assessment && (
        <AssignInterviewersModal
          workspaceId={workspaceId!}
          assessmentId={assessment.id}
          assessmentName={assessment.name}
          onClose={() => setShowAssign(false)}
        />
      )}

      {showSchedule && assessment && (
        <ShareWizardModal
          isOpen={showSchedule}
          onClose={() => setShowSchedule(false)}
          assessment={{
            id: assessment.id,
            name: assessment.name,
            share_link: assessment.share_link,
            workspace_id: workspaceId!,
          }}
        />
      )}

      {showEdit && assessment && workspaceId && (
        <CreateAssessmentWizard
          workspaceId={workspaceId}
          editMode
          assessmentId={assessment.id}
          initialData={{
            name: assessment.name,
            description: assessment.description,
            rounds: assessment.rounds.map((r) => ({
              round_number: r.round_number,
              question_count: r.question_count,
              max_duration_minutes: r.max_duration_minutes,
              question_ids: r.question_ids,
            })),
            accessibility: assessment.accessibility,
            monitoring_config: assessment.monitoring_config,
            expected_candidates: assessment.expected_candidates,
            pass_percentage: assessment.pass_percentage,
          }}
          onClose={() => setShowEdit(false)}
          onSuccess={() => {
            setShowEdit(false);
            refreshAssessment();
          }}
        />
      )}

      <Modal
        isOpen={showBatchModal}
        onClose={closeBatchModal}
        title="Create Batch"
        footer={
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Button variant="secondary" onClick={closeBatchModal} disabled={batchSubmitting}>
              Cancel
            </Button>
            <Button onClick={handleCreateBatch} isLoading={batchSubmitting}>
              Save
            </Button>
          </div>
        }
      >
        <Input
          label="Batch Name"
          placeholder="e.g. Batch-2"
          value={batchName}
          maxLength={50}
          autoFocus
          error={batchError}
          onChange={(e) => {
            setBatchName(e.target.value);
            setBatchError("");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleCreateBatch();
          }}
        />
      </Modal>

      <Modal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        title="Delete Submission"
        icon={<IconAlertTriangle size={34} />}
        footer={
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Button variant="secondary" onClick={() => setShowDeleteModal(false)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={handleDeleteSubmission} isLoading={deleteSubmitting}>
              Delete
            </Button>
          </div>
        }
      >
        <p style={{ fontSize: 14, color: "var(--text-secondary)" }}>
          Are you sure you want to delete this submission? This action cannot be undone.
        </p>
      </Modal>

      <Modal
        isOpen={showReaccessModal}
        onClose={() => setShowReaccessModal(false)}
        title="Grant Re-access"
        footer={
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Button variant="secondary" onClick={() => setShowReaccessModal(false)}>
              Cancel
            </Button>
            <Button onClick={handleReaccess} isLoading={reaccessSubmitting}>
              Grant Re-access
            </Button>
          </div>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div>
            <label
              htmlFor="reaccess-category"
              style={{
                fontSize: 13,
                fontWeight: 600,
                color: "var(--text-secondary)",
                display: "block",
                marginBottom: 6,
              }}
            >
              Reason Category
            </label>
            <Select
              id="reaccess-category"
              value={reaccessCategory}
              onChange={setReaccessCategory}
              options={REACCESS_CATEGORY_OPTIONS}
              fullWidth
            />
            {reaccessCategory !== "other" && (
              <p style={{ fontSize: 12, color: "var(--text-tertiary)", marginTop: 6 }}>
                {REACCESS_CATEGORY_OPTIONS.find((o) => o.value === reaccessCategory)?.description}
              </p>
            )}
          </div>
          {reaccessCategory === "other" && (
            <div>
              <label
                htmlFor="reaccess-reason"
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  color: "var(--text-secondary)",
                  display: "block",
                  marginBottom: 6,
                }}
              >
                Reason <span style={{ color: "var(--color-error-600)" }}>*</span>
              </label>
              <textarea
                id="reaccess-reason"
                value={reaccessReason}
                onChange={(e) => setReaccessReason(e.target.value)}
                placeholder="Describe the reason for re-access…"
                rows={3}
                style={{
                  width: "100%",
                  padding: "8px 12px",
                  borderRadius: "var(--radius-md)",
                  border: "1.5px solid var(--border-default)",
                  fontSize: 13,
                  resize: "vertical",
                  fontFamily: "inherit",
                  color: "var(--text-primary)",
                  background: "var(--bg-surface)",
                  boxSizing: "border-box",
                }}
              />
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
