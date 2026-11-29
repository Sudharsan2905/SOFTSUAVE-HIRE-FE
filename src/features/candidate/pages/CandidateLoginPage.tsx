import { lazy, Suspense, useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Link, Outlet, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { GoogleLogin } from "@react-oauth/google";
import type { CredentialResponse } from "@react-oauth/google";
import styles from "./CandidateLoginPage.module.css";
import { useAppDispatch } from "@/store";
import { candidateLogin, setAuthData } from "@/store/slices/authSlice";
import { api, extractApiErrorMessage } from "@/utils/api";
import {
  IconMail,
  IconLock,
  IconEye,
  IconEyeOff,
  IconArrowRight,
  IconLogin,
  IconSparkles,
} from "@/assets/icons";
import { Tooltip } from "@/components/ui/Tooltip";
import toast from "react-hot-toast";
import { ROUTES } from "@/constants/routes";
import { API_ENDPOINTS } from "@/constants/api";
import { candidateLoginSchema, CandidateLoginForm } from "@/features/auth/constants";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { SoftSuaveMark } from "../components/SoftSuaveBrand";

// Three.js is heavy: load it after first paint so the form is interactive immediately.
const AIExperienceScene = lazy(() => import("../components/AIExperience"));

/** Widest the real Google button may be (a Google Identity Services limit). */
const GOOGLE_BUTTON_MAX_WIDTH = 400;

/** The tilted gradient tile at the top-left of the glass card; each page passes its own icon. */
export function AuthBadge({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <span className={styles.badge} aria-hidden="true">
      {children}
    </span>
  );
}

/** Company logo and name at the top of the card, then a sub text that names the page. */
export function AuthCardHeader({ subtitle }: Readonly<{ subtitle: ReactNode }>) {
  return (
    <div className={styles.greeting}>
      <div className={styles.cardBrand}>
        <SoftSuaveMark size={46} />
        <h1 className={styles.cardBrandText}>
          <span className={styles.brandName}>SoftSuave</span>
        </h1>
      </div>
      <p className={styles.welcomeSub}>{subtitle}</p>
      <p className={styles.sparkRule} aria-hidden="true">
        <IconSparkles size={14} />
      </p>
    </div>
  );
}

function BriefcaseIcon() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
      <rect x="3" y="7.5" width="18" height="12.5" rx="3" fill="#fff" fillOpacity="0.95" />
      <path
        d="M9 7.5V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1.5"
        stroke="#fff"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path d="m12 11.2.9 1.9 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.3z" fill="#6366f1" />
    </svg>
  );
}

/** Tracks an element's width so the real Google button can be sized to its styled twin. */
function useElementWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.round(entry.contentRect.width));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#FFC107"
        d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"
      />
      <path
        fill="#FF3D00"
        d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.211 35.091 26.715 36 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l.003-.002 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"
      />
    </svg>
  );
}

export default function CandidateLoginPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [showPass, setShowPass] = useState(false);
  const ids = { email: useId(), password: useId(), error: useId() };
  const [googleWrapRef, googleWidth] = useElementWidth<HTMLDivElement>();
  const shareLink = searchParams.get("share");

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    setError,
  } = useForm<CandidateLoginForm>({
    resolver: zodResolver(candidateLoginSchema),
  });

  const registerPath = shareLink
    ? `${ROUTES.CANDIDATE.REGISTER}?share=${shareLink}`
    : ROUTES.CANDIDATE.REGISTER;

  const goNext = () => {
    if (shareLink) navigate(ROUTES.ASSESSMENT.instructions(shareLink));
    else navigate(ROUTES.CANDIDATE.DASHBOARD);
  };

  const onSubmit = async (values: CandidateLoginForm) => {
    try {
      await dispatch(
        candidateLogin({ ...values, ...(shareLink ? { share_link: shareLink } : {}) })
      ).unwrap();
      goNext();
    } catch (e: unknown) {
      setError("root", { message: typeof e === "string" ? e : "Invalid credentials" });
    }
  };

  const handleGoogleLogin = async (credentialResponse: CredentialResponse) => {
    if (!credentialResponse.credential) return;
    try {
      const { data } = await api.post(API_ENDPOINTS.AUTH.GOOGLE, {
        credential: credentialResponse.credential,
      });
      const result = data.data;
      if (result?.needs_registration) {
        navigate(registerPath, { state: { googleData: result.google_data } });
        return;
      }
      dispatch(setAuthData(result));
      goNext();
    } catch (err: unknown) {
      toast.error(extractApiErrorMessage(err, "Google login failed"));
    }
  };

  return (
    <AuthCard
      badge={
        <AuthBadge>
          <BriefcaseIcon />
        </AuthBadge>
      }
    >
      <AuthCardHeader
        subtitle={
          <>
            Welcome to the <strong>Interview Portal</strong>. Step into your next opportunity with
            SoftSuave.
          </>
        }
      />

      <form onSubmit={handleSubmit(onSubmit)} className={styles.form} noValidate>
        <div className={styles.formGroup}>
          <label htmlFor={ids.email} className={styles.srOnly}>
            Email address
          </label>
          <div className={styles.inputWrapper}>
            <span className={styles.inputIcon}>
              <IconMail size={18} />
            </span>
            <input
              id={ids.email}
              className={styles.input}
              type="email"
              placeholder="Enter your email address"
              autoComplete="email"
              aria-invalid={!!errors.email}
              aria-describedby={errors.email ? `${ids.email}-err` : undefined}
              {...register("email")}
            />
          </div>
          {errors.email && (
            <p id={`${ids.email}-err`} className={styles.error} role="alert">
              {errors.email.message}
            </p>
          )}
        </div>

        <div className={styles.formGroup}>
          <label htmlFor={ids.password} className={styles.srOnly}>
            Password
          </label>
          <div className={styles.inputWrapper}>
            <span className={styles.inputIcon}>
              <IconLock size={18} />
            </span>
            <input
              id={ids.password}
              className={`${styles.input} ${styles.inputPassword}`}
              type={showPass ? "text" : "password"}
              placeholder="Enter your password"
              autoComplete="current-password"
              aria-invalid={!!errors.password}
              aria-describedby={errors.password ? `${ids.password}-err` : undefined}
              {...register("password")}
            />
            <Tooltip content={showPass ? "Hide password" : "Show password"}>
              <button
                type="button"
                className={styles.togglePassword}
                onClick={() => setShowPass((p) => !p)}
                aria-label={showPass ? "Hide password" : "Show password"}
              >
                {showPass ? <IconEyeOff size={18} /> : <IconEye size={18} />}
              </button>
            </Tooltip>
          </div>
          {errors.password && (
            <p id={`${ids.password}-err`} className={styles.error} role="alert">
              {errors.password.message}
            </p>
          )}
        </div>

        {errors.root && (
          <p id={ids.error} className={styles.error} role="alert">
            {errors.root.message}
          </p>
        )}

        <button type="submit" className={styles.loginBtn} disabled={isSubmitting}>
          {isSubmitting ? (
            <>
              <span className={styles.spinner} aria-hidden="true" /> Signing in...
            </>
          ) : (
            <>
              <IconLogin size={18} /> Login Now{" "}
              <IconArrowRight size={16} className={styles.arrow} />
            </>
          )}
        </button>
      </form>

      <div className={styles.alt}>
        <p className={styles.divider}>
          <span>OR</span>
        </p>

        <div className={styles.socialWrap} ref={googleWrapRef}>
          <button type="button" className={styles.socialBtn} tabIndex={-1} aria-hidden="true">
            <GoogleIcon />
            <span>Continue with Google</span>
          </button>
          <div className={styles.googleOverlay}>
            <GoogleLogin
              onSuccess={handleGoogleLogin}
              onError={() => undefined}
              width={String(Math.min(googleWidth || 320, GOOGLE_BUTTON_MAX_WIDTH))}
              text="continue_with"
              shape="rectangular"
            />
          </div>
        </div>
      </div>

      <p className={styles.footer}>
        Don't have an account?{" "}
        <Link to={registerPath} className={styles.link}>
          Register here <IconArrowRight size={13} />
        </Link>
      </p>
    </AuthCard>
  );
}

/** The frosted glass card shared by the candidate Login and Register pages. */
export function AuthCard({
  children,
  badge,
}: Readonly<{ children: ReactNode; badge?: ReactNode }>) {
  return (
    <div className={styles.card}>
      {badge}
      {children}
    </div>
  );
}

/**
 * Shared shell for the candidate Login and Register pages: the branded backdrop, the Three.js AI
 * scene and the headline stay mounted while only the glass card (the routed page)
 * changes.
 */
export function AuthHeroLayout() {
  const { pathname } = useLocation();
  const wide = pathname === ROUTES.CANDIDATE.REGISTER;
  const compact = useMediaQuery("(max-width: 768px)");

  return (
    <div className={styles.page}>
      <div className={styles.backdrop} aria-hidden="true" />

      {/* right column: headline on top, scene below it, so the two can never overlap */}
      <div className={styles.rightCol}>
        <section className={styles.infoCol}>
          <h2 className={styles.headline}>
            Your Next <br />
            <span className={styles.headlineAccent}>Opportunity</span> <br />
            Starts Here
          </h2>
          <p className={styles.pitch}>
            Showcase your skills, complete your assessments, and take the next step in your career
            with <strong>SoftSuave</strong>.
          </p>
        </section>
        {!compact && (
          <div className={styles.sceneLayer}>
            <Suspense fallback={null}>
              <AIExperienceScene variant="full" />
            </Suspense>
          </div>
        )}
      </div>

      <main className={`${styles.content} ${wide ? styles.contentWide : ""}`}>
        <section className={styles.cardCol}>
          {/* phones: only the robot's head, peeking over the top-right edge of the card */}
          {compact && (
            <div className={styles.peek}>
              <Suspense fallback={null}>
                <AIExperienceScene variant="head" />
              </Suspense>
            </div>
          )}
          <Outlet />
        </section>
      </main>
    </div>
  );
}
