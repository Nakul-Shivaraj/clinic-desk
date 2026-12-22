import { route } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { listOpenCallbacks } from "@/lib/services/callbacks";

// Patients create call-backs in Step 2; staff read them here.
export const GET = route(async () => listOpenCallbacks(await requireUser()));
