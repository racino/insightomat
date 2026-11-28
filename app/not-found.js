import Link from "next/link";
import { AuthFrame, linkButton } from "@/components/brand";

export default function NotFound() {
  return (
    <AuthFrame title="Nie znaleziono strony">
      <p className="text-sm text-muted">Ten adres nie prowadzi do ankiety ani panelu.</p>
      <Link className={`${linkButton()} mt-4`} href="/">Wróć do pulpitu</Link>
    </AuthFrame>
  );
}
