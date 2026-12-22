import { route } from "@/lib/api";
import { getClinicInfo } from "@/lib/services/clinic";

// Public: name, address, hours, doctors, fees. (Agent tool: get_clinic_info)
export const GET = route(async () => getClinicInfo());
