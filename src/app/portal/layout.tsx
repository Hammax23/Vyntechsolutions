import type { Metadata } from "next";
import "./portal.css";

export const metadata: Metadata = {
  title: {
    absolute: "Client portal | VynTech Solutions",
  },
  robots: { index: false, follow: false },
};

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return children;
}
