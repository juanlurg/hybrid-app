import type { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <div className="flex-none px-5 pt-6 pb-2">
        <div className="mx-auto w-full max-w-md">
          <div className="text-[17px] leading-none font-extrabold tracking-[-0.01em]">
            Bloques
          </div>
          <p className="mt-1.5 text-[13px] leading-none font-medium text-mid">
            Entrenamiento híbrido
          </p>
        </div>
      </div>
      <div className="flex flex-1 flex-col justify-center px-5 py-8">
        <div className="mx-auto w-full max-w-md">{children}</div>
      </div>
    </div>
  );
}
