import Image from "next/image";

export default function PortalAuthFrame({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: string;
  children: React.ReactNode;
}) {
  return (
    <main className="portal-root portal-auth">
      <section className="portal-auth-brand">
        <div className="portal-brand" style={{ padding: 0 }}>
          <Image src="/logo.png" alt="VynTech" width={28} height={28} className="portal-brand-mark" />
          <span className="portal-brand-word">vyntech</span>
        </div>
        <div>
          <h1>Your projects, invoices and search results in one place.</h1>
          <p style={{ marginTop: 16, color: "#a9b4c4", fontSize: 13 }}>Client portal by Vyntech Solutions, Mississauga</p>
        </div>
        <div className="portal-auth-orb" />
        <svg className="portal-auth-v" viewBox="0 0 200 200" aria-hidden="true">
          <path d="M20 10 L100 190 L180 10 L145 10 L100 130 L55 10 Z" fill="#d9e2f2" />
        </svg>
      </section>
      <section className="portal-auth-form">
        <div className="portal-auth-card">
          <h2>{title}</h2>
          {intro ? <p className="portal-muted" style={{ marginTop: 8 }}>{intro}</p> : null}
          <div style={{ marginTop: 24 }}>{children}</div>
        </div>
      </section>
    </main>
  );
}
