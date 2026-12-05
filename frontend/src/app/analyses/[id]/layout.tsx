import { Suspense, type ReactNode } from "react";

import { AnalysisScope } from "@/components/analysis/analysis-scope";
import { CenterLoader } from "@/components/ui/spinner";

export default function AnalysisLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<CenterLoader label="Opening session…" className="min-h-[60vh]" />}>
      <AnalysisScope>
        <div className="stagger grid grid-cols-1 gap-4">{children}</div>
      </AnalysisScope>
    </Suspense>
  );
}
