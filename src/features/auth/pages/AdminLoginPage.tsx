import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import toast from "react-hot-toast";
import styles from "./AdminLoginPage.module.css";
import { useAppDispatch, useAppSelector } from "@/store";
import { adminLogin } from "@/store/slices/authSlice";
import { Tooltip } from "@/components/ui/Tooltip";
import {
  IconMail,
  IconLock,
  IconEye,
  IconEyeOff,
  IconCalendar,
  IconUsers,
  IconBuilding,
  IconLogin,
} from "@/assets/icons";
import logoUrl from "@/assets/favicon.svg";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import OrgExperience from "../components/OrgExperience";
import AIExperienceScene from "@/features/candidate/components/AIExperience";
import { UserRole } from "@/constants/enums";
import { ROUTES } from "@/constants/routes";
import { adminLoginSchema, AdminLoginForm } from "@/features/auth/constants";

const FEATURES = [
  {
    title: "Schedule Interviews",
    text: "Create and manage interview sessions.",
    tone: styles.toneBlue,
    icon: <IconCalendar size={26} />,
  },
  {
    title: "Conduct Interviews",
    text: "Run online interviews with screen and recording support.",
    tone: styles.toneGreen,
    icon: <IconUsers size={26} />,
  },
  {
    title: "Evaluate Candidates",
    text: "Assess submissions and add interview feedback.",
    tone: styles.toneAmber,
    icon: (
      <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <rect x="4" y="11" width="4" height="9" rx="1" />
        <rect x="10" y="4" width="4" height="16" rx="1" />
        <rect x="16" y="8" width="4" height="12" rx="1" />
      </svg>
    ),
  },
  {
    title: "Manage Pipeline",
    text: "Track candidates across interview stages.",
    tone: styles.tonePurple,
    icon: (
      <svg
        width="26"
        height="26"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 3 3 8l9 5 9-5-9-5z" />
        <path d="m3 13 9 5 9-5" />
        <path d="m3 17.5 9 5 9-5" opacity="0.5" />
      </svg>
    ),
  },
];

/** Frappe mark: a dark rounded square with a white "f". */
function FrappeIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <rect width="24" height="24" rx="6" fill="#1f272e" />
      <path
        d="M14.5 17.5v-8a2.8 2.8 0 0 1 2.8-2.8h.6M10 11h6.6"
        fill="none"
        stroke="#fff"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Optional single sign-on entry point; set VITE_ERP_LOGIN_URL to the ERP login address. */
const ERP_LOGIN_URL = import.meta.env.VITE_ERP_LOGIN_URL as string | undefined;

export default function AdminLoginPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { isAuthenticated, isLoading, user } = useAppSelector((s) => s.auth);
  const [showPass, setShowPass] = useState(false);
  const compact = useMediaQuery("(max-width: 768px)");

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<AdminLoginForm>({
    resolver: zodResolver(adminLoginSchema),
  });

  useEffect(() => {
    const isStaff =
      user?.role === UserRole.ADMIN ||
      user?.role === UserRole.SUPER_ADMIN ||
      user?.role === UserRole.INTERVIEWER;
    // ROOT resolves to the Assessments tab of the active workspace.
    if (isAuthenticated && isStaff) navigate(ROUTES.ROOT, { replace: true });
  }, [isAuthenticated, navigate, user]);

  const handleErpLogin = () => {
    if (ERP_LOGIN_URL) window.location.assign(ERP_LOGIN_URL);
    else toast("ERP sign-in is not set up yet. Please sign in with your email and password.");
  };

  const onSubmit = (data: AdminLoginForm) => {
    dispatch(adminLogin(data));
  };

  return (
    <div className={styles.page}>
      <div className={styles.backdrop} aria-hidden="true" />

      {/* Left - hero */}
      <section className={styles.hero}>
        <div className={styles.heroTop}>
          <div className={styles.heroText}>
            <h2 className={styles.heroTitle}>
              Interview Management for <span className={styles.heroAccent}>Hiring Teams</span>
            </h2>
            <p className={styles.heroSub}>
              Conduct, evaluate, and manage candidate interviews with a unified internal platform.
            </p>
            <span className={styles.heroRule} aria-hidden="true" />
          </div>
          {!compact && (
            <div className={styles.sceneBox}>
              <OrgExperience />
            </div>
          )}
        </div>

        <div className={styles.featureGrid}>
          {FEATURES.map((f, index) => (
            <div key={f.title} className={`${styles.featureCard} ${f.tone}`}>
              <span className={styles.featureNum} aria-hidden="true">
                {String(index + 1).padStart(2, "0")}
              </span>
              <div className={styles.featureIcon}>{f.icon}</div>
              <div className={styles.featureBody}>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </div>
            </div>
          ))}
        </div>

        <p className={styles.heroFoot}>Build a Stronger Team with SoftSuave</p>
      </section>

      {/* Right - form */}
      <section className={styles.formSection}>
        <div className={styles.cardWrap}>
          {/* the assistant looks over the top-right corner of the card, behind it */}
          <div className={styles.peek}>
            <AIExperienceScene variant="head" />
          </div>
          <div className={styles.card}>
            <div className={styles.cardBrand}>
              <img
                src={logoUrl}
                width="44"
                height="44"
                alt="SoftSuave"
                className={styles.logoIcon}
              />
              <span className={styles.appName}>SoftSuave</span>
            </div>
            <span className={styles.badge}>
              <IconBuilding size={16} /> Organization Login Portal
            </span>

            <h1 className={styles.srOnly}>Sign In</h1>

            <form onSubmit={handleSubmit(onSubmit)} className={styles.form} noValidate>
              <div className={styles.formGroup}>
                <label htmlFor="admin-email" className={styles.label}>
                  Email Address
                </label>
                <div className={styles.inputWrapper}>
                  <span className={styles.inputIcon}>
                    <IconMail size={20} />
                  </span>
                  <input
                    id="admin-email"
                    className={styles.input}
                    type="email"
                    placeholder="Enter your organization email"
                    autoComplete="email"
                    aria-invalid={errors.email ? "true" : undefined}
                    {...register("email")}
                  />
                </div>
                {errors.email && (
                  <p className={styles.error} role="alert">
                    {errors.email.message}
                  </p>
                )}
              </div>

              <div className={styles.formGroup}>
                <label htmlFor="admin-password" className={styles.label}>
                  Password
                </label>
                <div className={styles.inputWrapper}>
                  <span className={styles.inputIcon}>
                    <IconLock size={20} />
                  </span>
                  <input
                    id="admin-password"
                    className={`${styles.input} ${styles.inputPassword}`}
                    type={showPass ? "text" : "password"}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    aria-invalid={errors.password ? "true" : undefined}
                    {...register("password")}
                  />
                  <Tooltip content={showPass ? "Hide password" : "Show password"}>
                    <button
                      type="button"
                      className={styles.togglePassword}
                      onClick={() => setShowPass(!showPass)}
                      aria-label={showPass ? "Hide password" : "Show password"}
                    >
                      {showPass ? <IconEyeOff size={20} /> : <IconEye size={20} />}
                    </button>
                  </Tooltip>
                </div>
                {errors.password && (
                  <p className={styles.error} role="alert">
                    {errors.password.message}
                  </p>
                )}
              </div>

              <div className={styles.options}>
                <button
                  type="button"
                  className={styles.forgot}
                  onClick={() => toast("Please contact your super admin to reset your password.")}
                >
                  Forgot password?
                </button>
              </div>

              <button
                type="submit"
                className={styles.submitBtn}
                disabled={isLoading}
                aria-busy={isLoading}
              >
                {isLoading ? (
                  <span className={styles.spinner} aria-hidden="true" />
                ) : (
                  <IconLogin size={20} />
                )}
                Sign In
              </button>

              <div className={styles.divider}>OR</div>
              <button type="button" className={styles.erpBtn} onClick={handleErpLogin}>
                <FrappeIcon />
                <span>Continue with ERP</span>
              </button>
            </form>

            <p className={styles.footer}>© SoftSuave · Internal Use Only</p>
          </div>
        </div>
      </section>
    </div>
  );
}
