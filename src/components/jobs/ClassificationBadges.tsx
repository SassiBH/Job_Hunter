import type { JobSummary } from "@/lib/jobs/query";
import { Badge } from "./JobCard";

/** Work mode, remote eligibility and visa labels for one offer. */
export function ClassificationBadges({ job }: { job: JobSummary }) {
  const badges: React.ReactNode[] = [];

  switch (job.workMode) {
    case "remote":
      badges.push(
        <Badge key="mode" tone="indigo">
          Remote{job.remoteRegions ? ` · ${job.remoteRegions}` : ""}
        </Badge>,
      );
      if (job.remoteEligible === "no") badges.push(<Badge key="elig" tone="red">Not eligible from your country</Badge>);
      if (job.remoteEligible === "unknown") badges.push(<Badge key="elig">Eligibility unclear</Badge>);
      break;
    case "local":
      badges.push(
        <Badge key="mode" tone="green">
          Local{job.arrangement === "hybrid" ? " · hybrid" : ""}
        </Badge>,
      );
      break;
    case "relocation":
      badges.push(
        <Badge key="mode" tone="amber">
          Relocation · {job.countryName}
          {job.arrangement === "hybrid" ? " · hybrid" : ""}
        </Badge>,
      );
      break;
    case "unknown":
      badges.push(<Badge key="mode">Work mode unclear</Badge>);
      break;
    default:
      // Not classified yet: fall back to the source's own flag.
      if (job.remoteHint) badges.push(<Badge key="mode" tone="indigo">Remote</Badge>);
  }

  // Visa matters for jobs abroad; for remote or local jobs only show a clear yes/no.
  const visaRelevant = job.workMode === "relocation" || job.workMode === "unknown";
  if (job.visaSponsorship === "yes") badges.push(<Badge key="visa" tone="green">Visa sponsorship</Badge>);
  else if (job.visaSponsorship === "no" && job.workMode !== "local") badges.push(<Badge key="visa" tone="red">No visa sponsorship</Badge>);
  else if (job.visaSponsorship === "unknown" && visaRelevant) badges.push(<Badge key="visa">Visa: unknown</Badge>);

  return <>{badges}</>;
}
