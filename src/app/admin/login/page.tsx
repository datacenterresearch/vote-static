import AdminLoginClient from "@/components/AdminLoginClient";
import { getTurnstileConfig } from "@/lib/turnstile";

export const dynamic = "force-dynamic";

export default function AdminLoginPage() {
  const turnstileConfig = getTurnstileConfig();
  const turnstileSiteKey =
    turnstileConfig.status === "enabled" ? turnstileConfig.siteKey : null;

  return <AdminLoginClient turnstileSiteKey={turnstileSiteKey} />;
}
