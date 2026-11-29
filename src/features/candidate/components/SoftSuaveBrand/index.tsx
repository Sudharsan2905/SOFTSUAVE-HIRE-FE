import logoUrl from "@/assets/favicon.svg";
import styles from "./SoftSuaveBrand.module.css";

/** The company logo mark. */
export function SoftSuaveMark({ size = 48 }: Readonly<{ size?: number }>) {
  return (
    <img
      src={logoUrl}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={styles.mark}
    />
  );
}

/** Logo and wordmark shown at the top left of the portal. */
export default function SoftSuaveBrand() {
  return (
    <div className={styles.brand}>
      <SoftSuaveMark size={52} />
      <div className={styles.text}>
        <span className={styles.name}>SoftSuave</span>
      </div>
    </div>
  );
}
