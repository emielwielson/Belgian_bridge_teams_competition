import { ArbiterInboxSkeleton } from "@/components/arbiter/ArbiterInboxSkeleton";

/** Only the inbox area; the header/nav come from the persistent layout. */
export default function Loading() {
  return <ArbiterInboxSkeleton />;
}
