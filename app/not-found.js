import Link from "next/link";
import { AuthFrame, linkButton } from "@/components/brand";
import { Icon } from "@/components/icons";

export default function NotFound() {
  return (
    <AuthFrame title="Nie znaleziono strony">
      <p className="text-sm text-muted">Ten adres nie prowadzi do ankiety ani panelu.</p>
      <Link className={`${linkButton()} mt-4`} href="/"><Icon name="arrow-left" />Wróć do pulpitu</Link>
    </AuthFrame>
  );
}
