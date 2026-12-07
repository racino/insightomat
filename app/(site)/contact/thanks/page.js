import Link from "next/link";
import { Icon } from "@/components/icons";
import { CardGrid, Hero, Section } from "@/components/site/sections";
import { buttonClass } from "@/lib/styles";

export const metadata = { title: "Thank you" };

const NEXT = [
  { icon: "pencil", title: "Try it now", text: "Create a free account and build your first survey while you wait.", href: "/register" },
  { icon: "github", title: "Read the code", text: "Look around the open-source repository and the setup guide.", href: "/open-source" },
  { icon: "code", title: "Explore the API", text: "See every REST endpoint and the MCP server.", href: "/docs" },
];

export default function ThanksPage() {
  return (
    <>
      <Hero
        eyebrow="Message sent"
        title="Thank you. We will be in touch soon."
        text="Your message is with our team. We will reply to the email address you gave us."
      >
        <Link className={buttonClass("primary", "px-4 py-2.5")} href="/register">
          <Icon name="arrow-right" />
          Start free
        </Link>
        <Link className={buttonClass("secondary", "px-4 py-2.5")} href="/">
          <Icon name="home" />
          Back to home
        </Link>
      </Hero>
      <Section eyebrow="Meanwhile" title="While you wait">
        <CardGrid items={NEXT} />
      </Section>
    </>
  );
}
