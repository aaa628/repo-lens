import Link from "next/link";
import { DemoLinks, SiteFooter, SiteHeader } from "@/components/Site";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="stipple flex flex-1 items-center justify-center px-4 py-20">
        <div className="brackets w-full max-w-xl bg-black p-8 [--bk-s:12px]">
          <p className="hud text-muted">
            <span className="text-fg">Signal lost</span> / no route
          </p>
          <div className="font-pixel mt-4 text-[96px] leading-none">404</div>
          <h1 className="mt-4 text-2xl font-light tracking-[-0.02em]">This page doesn&apos;t exist</h1>
          <p className="mt-2 text-sm text-muted">
            Head back to the{" "}
            <Link href="/" className="text-fg underline underline-offset-4 hover:text-muted">
              home page
            </Link>{" "}
            or open one of the demos.
          </p>
          <div className="mt-8">
            <DemoLinks />
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
