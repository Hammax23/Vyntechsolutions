"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";

export default function ConditionalTawkChat() {
  const pathname = usePathname();
  const hideChat =
    pathname?.startsWith("/admin") ||
    pathname?.startsWith("/workflow") ||
    pathname?.startsWith("/vynrank") ||
    pathname?.startsWith("/quote") ||
    pathname?.startsWith("/verify") ||
    pathname?.startsWith("/portal");

  if (hideChat) return null;

  return (
    <Script
      id="tawk-to"
      strategy="lazyOnload"
      dangerouslySetInnerHTML={{
        __html: `
          var Tawk_API=Tawk_API||{}, Tawk_LoadStart=new Date();
          (function(){
            var s1=document.createElement("script"),s0=document.getElementsByTagName("script")[0];
            s1.async=true;
            s1.src='https://embed.tawk.to/6a1a0626edf0db1c3406007b/1jpqqg1vi';
            s1.charset='UTF-8';
            s1.setAttribute('crossorigin','*');
            s0.parentNode.insertBefore(s1,s0);
          })();
        `,
      }}
    />
  );
}
